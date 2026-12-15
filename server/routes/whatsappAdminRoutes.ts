import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  createServerAdminClient,
  createServerAnonClient,
  getServerSupabaseEnv,
} from '../lib/supabaseServer.ts';
import {
  buildReminderTemplatePayload,
  buildWhatsAppReminderIdempotencyKey,
  fetchMetaPhoneNumberHealth,
  getWhatsAppIntegrationConfig,
  normalizeIndonesianWhatsAppE164,
  sendWhatsAppTemplateMessage,
  type WhatsAppDeliveryStatus,
} from '../services/whatsappCloudService.ts';
import type {
  LogPengirimanRow,
  WhatsAppIntegrationStatus,
  WhatsAppSettingsConfig,
} from '../../src/types/sipondok.ts';

type VerifyTokenFn = (
  token: string,
  anonClient: NonNullable<ReturnType<typeof createServerAnonClient>>,
  env: ReturnType<typeof getServerSupabaseEnv>
) => Promise<
  | {
      ok: true;
      user: {
        id: string;
        email?: string;
        user_metadata?: Record<string, unknown>;
      };
    }
  | { ok: false; status: number; error: string; technicalDetails: string }
>;

const DEFAULT_WHATSAPP_SETTINGS: WhatsAppSettingsConfig = {
  template_name:
    (process.env.WHATSAPP_TEMPLATE_NAME ?? '').trim() ||
    'pengingat_tagihan_santri',
  template_language:
    (process.env.WHATSAPP_TEMPLATE_LANG ?? '').trim() || 'id',
  catatan_kepatuhan:
    'Pengiriman hanya ditujukan kepada Wali Santri yang telah menyetujui penerimaan informasi administrasi resmi pesantren melalui WhatsApp.',
  batch_size: 10,
  updated_at: null,
};

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function getRequestOrigin(req: Request): string {
  const forwardedProto = req.header('x-forwarded-proto')?.split(',')[0]?.trim();
  const proto = forwardedProto || req.protocol || 'https';
  const host =
    req.header('x-forwarded-host')?.split(',')[0]?.trim() ||
    req.header('host')?.trim() ||
    '';
  if (!host) return '';
  return `${proto}://${host}`;
}

function isMissingSchemaObject(err: {
  code?: string | null;
  message?: string | null;
} | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '');
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the') ||
    msg.includes('schema cache')
  );
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createWhatsAppAdminRouter(
  verifyAccessToken: VerifyTokenFn
) {
  const router = Router();

  async function requireAdminCaller(req: Request, res: Response) {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi Admin dibutuhkan.' });
      return null;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (
      !adminClient ||
      !anonClient ||
      !env.serviceRoleMeta.validForServerBypass
    ) {
      res.status(503).json({
        error: 'Konfigurasi server Supabase belum lengkap.',
      });
      return null;
    }

    const tokenCheck = await verifyAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return null;
    }

    const { data: profile, error: profErr } = await adminClient
      .from('profiles')
      .select('id, role')
      .eq('id', tokenCheck.user.id)
      .maybeSingle();

    if (profErr || !profile || profile.role !== 'admin') {
      res.status(403).json({
        error:
          'Akses ditolak: integrasi WhatsApp Cloud API hanya dapat dikelola oleh Admin.',
      });
      return null;
    }

    return { adminClient, callerId: profile.id as string };
  }

  async function loadWhatsAppSettings(
    adminClient: NonNullable<ReturnType<typeof createServerAdminClient>>
  ): Promise<{ settings: WhatsAppSettingsConfig; migrationRequired: boolean }> {
    const { data, error } = await adminClient
      .from('pengaturan_whatsapp')
      .select(
        'template_name, template_language, catatan_kepatuhan, batch_size, updated_at'
      )
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      if (isMissingSchemaObject(error)) {
        return {
          settings: { ...DEFAULT_WHATSAPP_SETTINGS },
          migrationRequired: true,
        };
      }
      throw new Error(
        `Gagal memuat pengaturan template WhatsApp: ${error.message}`
      );
    }

    if (!data) {
      return {
        settings: { ...DEFAULT_WHATSAPP_SETTINGS },
        migrationRequired: false,
      };
    }

    return {
      settings: {
        template_name:
          String(data.template_name || '').trim() ||
          DEFAULT_WHATSAPP_SETTINGS.template_name,
        template_language:
          String(data.template_language || '').trim() ||
          DEFAULT_WHATSAPP_SETTINGS.template_language,
        catatan_kepatuhan:
          String(data.catatan_kepatuhan || '').trim() ||
          DEFAULT_WHATSAPP_SETTINGS.catatan_kepatuhan,
        batch_size: Math.min(25, Math.max(1, Number(data.batch_size ?? 10))),
        updated_at:
          typeof data.updated_at === 'string' ? data.updated_at : null,
      },
      migrationRequired: false,
    };
  }

  // 1. GET /api/supabase/admin/whatsapp/status
  router.get('/status', async (req: Request, res: Response) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;

    const origin = getRequestOrigin(req);
    const config = getWhatsAppIntegrationConfig(origin);

    try {
      const { settings, migrationRequired: settingsMigrationMissing } =
        await loadWhatsAppSettings(caller.adminClient);

      let schemaMigrationMissing = settingsMigrationMissing;
      const stats = {
        queued: 0,
        sent: 0,
        delivered: 0,
        read: 0,
        failed: 0,
        legacy: 0,
      };

      const { data: logRows, error: logErr } = await caller.adminClient
        .from('log_pengiriman_tunggakan')
        .select('delivery_status, status_kirim')
        .order('id', { ascending: false })
        .limit(500);

      if (logErr) {
        if (isMissingSchemaObject(logErr)) {
          schemaMigrationMissing = true;
          const { data: legacyRows } = await caller.adminClient
            .from('log_pengiriman_tunggakan')
            .select('status_kirim')
            .order('id', { ascending: false })
            .limit(500);
          for (const row of legacyRows ?? []) {
            if (row.status_kirim === 'gagal') stats.failed += 1;
            else stats.legacy += 1;
          }
        } else {
          throw new Error(logErr.message);
        }
      } else {
        for (const row of logRows ?? []) {
          const ds = String(row.delivery_status || 'legacy') as WhatsAppDeliveryStatus;
          if (ds === 'queued') stats.queued += 1;
          else if (ds === 'sent') stats.sent += 1;
          else if (ds === 'delivered') stats.delivered += 1;
          else if (ds === 'read') stats.read += 1;
          else if (ds === 'failed') stats.failed += 1;
          else stats.legacy += 1;
        }
      }

      const checkLive = req.query.live === '1' || req.query.live === 'true';
      const liveHealth = checkLive
        ? await fetchMetaPhoneNumberHealth()
        : undefined;

      const payload: WhatsAppIntegrationStatus = {
        ...config,
        migrationRequired: schemaMigrationMissing,
        settings,
        stats,
        liveHealth,
      };

      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memeriksa status integrasi WhatsApp Cloud API.',
      });
    }
  });

  // 2. PUT /api/supabase/admin/whatsapp/settings
  router.put('/settings', async (req: Request, res: Response) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;

    const templateName =
      typeof req.body?.template_name === 'string'
        ? req.body.template_name.trim()
        : '';
    const templateLanguage =
      typeof req.body?.template_language === 'string'
        ? req.body.template_language.trim()
        : '';
    const catatanKepatuhan =
      typeof req.body?.catatan_kepatuhan === 'string'
        ? req.body.catatan_kepatuhan.trim()
        : '';
    const rawBatch = Number(req.body?.batch_size ?? 10);

    if (!/^[a-z0-9_]{2,128}$/.test(templateName)) {
      res.status(400).json({
        error:
          'Nama template Meta hanya boleh berisi huruf kecil, angka, dan garis bawah (2–128 karakter), misalnya: pengingat_tagihan_santri.',
      });
      return;
    }

    if (!/^[a-zA-Z_]{2,16}$/.test(templateLanguage)) {
      res.status(400).json({
        error:
          'Kode bahasa template tidak valid (contoh yang benar: id atau en_US).',
      });
      return;
    }

    if (catatanKepatuhan.length < 10) {
      res.status(400).json({
        error: 'Catatan kepatuhan opt-in minimal 10 karakter.',
      });
      return;
    }

    const batchSize = Number.isFinite(rawBatch)
      ? Math.min(25, Math.max(1, Math.round(rawBatch)))
      : 10;

    const { data, error } = await caller.adminClient
      .from('pengaturan_whatsapp')
      .upsert(
        {
          id: 1,
          template_name: templateName,
          template_language: templateLanguage,
          catatan_kepatuhan: catatanKepatuhan,
          batch_size: batchSize,
          updated_by: caller.callerId,
        },
        { onConflict: 'id' }
      )
      .select(
        'template_name, template_language, catatan_kepatuhan, batch_size, updated_at'
      )
      .single();

    if (error) {
      if (isMissingSchemaObject(error)) {
        res.status(503).json({
          error:
            'Tabel pengaturan_whatsapp belum tersedia. Jalankan migrasi SQL 202612150003_whatsapp_cloud_api_queue_and_webhook.sql terlebih dahulu.',
        });
        return;
      }
      res.status(500).json({
        error: `Gagal menyimpan konfigurasi template WhatsApp: ${error.message}`,
      });
      return;
    }

    res.json({
      template_name: String(data.template_name),
      template_language: String(data.template_language),
      catatan_kepatuhan: String(data.catatan_kepatuhan),
      batch_size: Number(data.batch_size),
      updated_at: typeof data.updated_at === 'string' ? data.updated_at : null,
    });
  });

  // 3. POST /api/supabase/admin/whatsapp/enqueue
  router.post('/enqueue', async (req: Request, res: Response) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;

    const rawIds = req.body?.tunggakan_ids;
    const tipePesan =
      req.body?.tipe_pesan === 'pengingat_otomatis'
        ? 'pengingat_otomatis'
        : 'informasi_bulanan';
    const optInConfirmed = req.body?.opt_in_confirmed === true;

    if (!optInConfirmed) {
      res.status(400).json({
        error:
          'Konfirmasi persetujuan penerima (opt-in Wali Santri) wajib dicentang sebelum memasukkan pesan ke antrean WhatsApp.',
      });
      return;
    }

    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      res.status(400).json({
        error: 'Pilih minimal satu tagihan santri untuk dikirimkan pengingat WhatsApp.',
      });
      return;
    }

    const tunggakanIds = Array.from(
      new Set(
        rawIds
          .map((x) => Number(x))
          .filter((n) => Number.isInteger(n) && n > 0)
      )
    ).slice(0, 500);

    if (tunggakanIds.length === 0) {
      res.status(400).json({ error: 'Daftar ID tagihan tidak valid.' });
      return;
    }

    const { settings, migrationRequired } = await loadWhatsAppSettings(
      caller.adminClient
    );
    if (migrationRequired) {
      res.status(503).json({
        error:
          'Skema antrean WhatsApp Cloud API belum aktif di Supabase. Jalankan migrasi SQL 202612150003_whatsapp_cloud_api_queue_and_webhook.sql tanpa menghapus data lama.',
      });
      return;
    }

    const { data: bills, error: billErr } = await caller.adminClient
      .from('data_tunggakan')
      .select(
        'id, santri_id, jenis_tagihan, sisa_nominal, nominal_tagihan, batas_pembayaran, status_lunas, santri:santri(id, nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali)'
      )
      .in('id', tunggakanIds);

    if (billErr) {
      res.status(500).json({
        error: `Gagal membaca data tunggakan: ${billErr.message}`,
      });
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const idempotencyKeys = (bills ?? []).map((b) =>
      buildWhatsAppReminderIdempotencyKey({
        tunggakanId: Number(b.id),
        tipePesan,
        dateIso: todayIso,
      })
    );

    const existingActiveKeys = new Set<string>();
    if (idempotencyKeys.length > 0) {
      const { data: existingLogs } = await caller.adminClient
        .from('log_pengiriman_tunggakan')
        .select('idempotency_key, delivery_status')
        .in('idempotency_key', idempotencyKeys);

      for (const l of existingLogs ?? []) {
        if (typeof l.idempotency_key === 'string') {
          existingActiveKeys.add(l.idempotency_key);
        }
      }
    }

    const batchId = `wa_${todayIso.replace(/-/g, '')}_${crypto
      .randomBytes(4)
      .toString('hex')}`;
    const nowIso = new Date().toISOString();

    let queuedCount = 0;
    let invalidContactCount = 0;
    let skippedDuplicateCount = 0;
    let skippedPaidCount = 0;
    const queuedLogIds: number[] = [];

    for (const bill of bills ?? []) {
      const sisa = Number(bill.sisa_nominal ?? 0);
      if (bill.status_lunas === 'lunas' || sisa <= 0) {
        skippedPaidCount += 1;
        continue;
      }

      const idempKey = buildWhatsAppReminderIdempotencyKey({
        tunggakanId: Number(bill.id),
        tipePesan,
        dateIso: todayIso,
      });

      if (existingActiveKeys.has(idempKey)) {
        skippedDuplicateCount += 1;
        continue;
      }

      const s = bill.santri as unknown as {
        id: number;
        nomor_induk?: string;
        nama_santri?: string;
        kelas?: string;
        nama_wali?: string;
        no_wa_wali?: string;
      } | null;

      const phoneCheck = normalizeIndonesianWhatsAppE164(s?.no_wa_wali);
      const rendered = buildReminderTemplatePayload({
        templateName: settings.template_name,
        templateLanguage: settings.template_language,
        toDigits: phoneCheck.ok ? phoneCheck.e164Digits : (s?.no_wa_wali ?? '-'),
        namaWali: s?.nama_wali,
        namaSantri: s?.nama_santri ?? `Santri #${bill.santri_id}`,
        kelas: s?.kelas ?? '-',
        jenisTagihan: String(bill.jenis_tagihan ?? 'Tagihan Pondok'),
        nominalTagihan: sisa,
        batasPembayaran: String(bill.batas_pembayaran ?? todayIso),
        tipePesan,
      });

      if (!phoneCheck.ok) {
        const { error: insFailErr } = await caller.adminClient
          .from('log_pengiriman_tunggakan')
          .insert({
            tunggakan_id: Number(bill.id),
            santri_id: Number(bill.santri_id),
            no_wa_tujuan: String(s?.no_wa_wali ?? '-'),
            tipe_pesan: tipePesan,
            isi_pesan: rendered.previewText,
            status_kirim: 'gagal',
            delivery_status: 'failed',
            catatan_error: phoneCheck.error,
            dikirim_pada: todayIso,
            template_name: rendered.templateName,
            template_language: rendered.templateLanguage,
            template_params: rendered.parameters,
            idempotency_key: `${idempKey}:invalid_${crypto.randomBytes(2).toString('hex')}`,
            batch_id: batchId,
            provider: 'meta_cloud_api',
            failed_at: nowIso,
          });

        if (!insFailErr) {
          invalidContactCount += 1;
          await caller.adminClient
            .from('data_tunggakan')
            .update({ status_pengiriman: 'gagal_kontak' })
            .eq('id', Number(bill.id));
        }
        continue;
      }

      const { data: insertedLog, error: insQueueErr } = await caller.adminClient
        .from('log_pengiriman_tunggakan')
        .insert({
          tunggakan_id: Number(bill.id),
          santri_id: Number(bill.santri_id),
          no_wa_tujuan: phoneCheck.e164Digits,
          tipe_pesan: tipePesan,
          isi_pesan: rendered.previewText,
          status_kirim: 'antrean',
          delivery_status: 'queued',
          catatan_error: null,
          dikirim_pada: todayIso,
          template_name: rendered.templateName,
          template_language: rendered.templateLanguage,
          template_params: rendered.parameters,
          idempotency_key: idempKey,
          batch_id: batchId,
          provider: 'meta_cloud_api',
        })
        .select('id')
        .single();

      if (insQueueErr) {
        if (insQueueErr.code === '23505') {
          skippedDuplicateCount += 1;
          continue;
        }
        res.status(500).json({
          error: `Gagal menyimpan antrean WhatsApp: ${insQueueErr.message}`,
        });
        return;
      }

      queuedCount += 1;
      if (insertedLog?.id) {
        queuedLogIds.push(Number(insertedLog.id));
      }
      await caller.adminClient
        .from('data_tunggakan')
        .update({ status_pengiriman: 'antrean' })
        .eq('id', Number(bill.id));
    }

    const config = getWhatsAppIntegrationConfig(getRequestOrigin(req));
    res.status(201).json({
      ok: true,
      batchId,
      readyToSend: config.readyToSend,
      missingSecrets: config.missingSecrets,
      queuedCount,
      invalidContactCount,
      skippedDuplicateCount,
      skippedPaidCount,
      queuedLogIds,
    });
  });

  // 4. POST /api/supabase/admin/whatsapp/process-queue
  router.post('/process-queue', async (req: Request, res: Response) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;

    const config = getWhatsAppIntegrationConfig(getRequestOrigin(req));
    if (!config.readyToSend) {
      res.status(503).json({
        error:
          'Kredensial Meta WhatsApp Cloud API (WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID) belum dikonfigurasi pada secret server. Pesan tetap berada di antrean dan tidak dikirim secara fiktif.',
        missingSecrets: config.missingSecrets,
      });
      return;
    }

    const { settings } = await loadWhatsAppSettings(caller.adminClient);
    const requestedLimit = Number(req.body?.limit ?? settings.batch_size ?? 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(15, Math.max(1, Math.round(requestedLimit)))
      : 10;
    const batchId =
      typeof req.body?.batch_id === 'string' && req.body.batch_id.trim()
        ? req.body.batch_id.trim()
        : null;

    let query = caller.adminClient
      .from('log_pengiriman_tunggakan')
      .select(
        'id, tunggakan_id, santri_id, no_wa_tujuan, tipe_pesan, template_name, template_language, tunggakan:data_tunggakan(id, jenis_tagihan, sisa_nominal, batas_pembayaran), santri:santri(nama_santri, kelas, nama_wali, no_wa_wali)'
      )
      .eq('delivery_status', 'queued')
      .order('id', { ascending: true })
      .limit(limit);

    if (batchId) {
      query = query.eq('batch_id', batchId);
    }

    const { data: queuedRows, error: qErr } = await query;
    if (qErr) {
      res.status(500).json({
        error: `Gagal memuat antrean WhatsApp: ${qErr.message}`,
      });
      return;
    }

    let sentCount = 0;
    let failedCount = 0;
    const todayIso = new Date().toISOString().slice(0, 10);
    const results: Array<{
      logId: number;
      status: 'sent' | 'failed';
      metaMessageId?: string;
      error?: string;
    }> = [];

    for (let i = 0; i < (queuedRows ?? []).length; i += 1) {
      const row = queuedRows![i]!;
      const logId = Number(row.id);
      const tunggakanId = Number(row.tunggakan_id);
      const t = row.tunggakan as unknown as {
        id: number;
        jenis_tagihan?: string;
        sisa_nominal?: number;
        batas_pembayaran?: string;
      } | null;
      const s = row.santri as unknown as {
        nama_santri?: string;
        kelas?: string;
        nama_wali?: string;
        no_wa_wali?: string;
      } | null;

      const phoneCheck = normalizeIndonesianWhatsAppE164(
        row.no_wa_tujuan || s?.no_wa_wali
      );
      if (!phoneCheck.ok) {
        const nowIso = new Date().toISOString();
        await caller.adminClient
          .from('log_pengiriman_tunggakan')
          .update({
            delivery_status: 'failed',
            status_kirim: 'gagal',
            catatan_error: phoneCheck.error,
            failed_at: nowIso,
          })
          .eq('id', logId);
        if (tunggakanId > 0) {
          await caller.adminClient
            .from('data_tunggakan')
            .update({ status_pengiriman: 'gagal_kontak' })
            .eq('id', tunggakanId);
        }
        failedCount += 1;
        results.push({ logId, status: 'failed', error: phoneCheck.error });
        continue;
      }

      const payload = buildReminderTemplatePayload({
        templateName:
          (typeof row.template_name === 'string' && row.template_name.trim()) ||
          settings.template_name,
        templateLanguage:
          (typeof row.template_language === 'string' &&
            row.template_language.trim()) ||
          settings.template_language,
        toDigits: phoneCheck.e164Digits,
        namaWali: s?.nama_wali,
        namaSantri: s?.nama_santri ?? `Santri #${row.santri_id}`,
        kelas: s?.kelas ?? '-',
        jenisTagihan: String(t?.jenis_tagihan ?? 'Tagihan Pondok'),
        nominalTagihan: Number(t?.sisa_nominal ?? 0),
        batasPembayaran: String(t?.batas_pembayaran ?? todayIso),
        tipePesan:
          row.tipe_pesan === 'pengingat_otomatis'
            ? 'pengingat_otomatis'
            : 'informasi_bulanan',
      });

      const sendRes = await sendWhatsAppTemplateMessage(payload.graphPayload);
      const nowIso = new Date().toISOString();

      if (sendRes.ok) {
        await caller.adminClient
          .from('log_pengiriman_tunggakan')
          .update({
            meta_message_id: sendRes.metaMessageId,
            delivery_status: 'sent',
            status_kirim: 'terkirim',
            catatan_error: null,
            dikirim_pada: todayIso,
            sent_at: nowIso,
          })
          .eq('id', logId);
        if (tunggakanId > 0) {
          await caller.adminClient
            .from('data_tunggakan')
            .update({
              status_pengiriman: 'terkirim',
              terakhir_dikirim: todayIso,
            })
            .eq('id', tunggakanId);
        }
        sentCount += 1;
        results.push({
          logId,
          status: 'sent',
          metaMessageId: sendRes.metaMessageId,
        });
      } else {
        await caller.adminClient
          .from('log_pengiriman_tunggakan')
          .update({
            delivery_status: 'failed',
            status_kirim: 'gagal',
            catatan_error: sendRes.errorMessage,
            failed_at: nowIso,
          })
          .eq('id', logId);
        if (tunggakanId > 0) {
          await caller.adminClient
            .from('data_tunggakan')
            .update({ status_pengiriman: 'gagal_kontak' })
            .eq('id', tunggakanId);
        }
        failedCount += 1;
        results.push({
          logId,
          status: 'failed',
          error: sendRes.errorMessage,
        });
      }

      if (i + 1 < (queuedRows ?? []).length) {
        await sleepMs(120);
      }
    }

    const { count: remainingCount } = await caller.adminClient
      .from('log_pengiriman_tunggakan')
      .select('id', { count: 'exact', head: true })
      .eq('delivery_status', 'queued');

    res.json({
      ok: true,
      processedCount: sentCount + failedCount,
      sentCount,
      failedCount,
      remainingQueued: Number(remainingCount ?? 0),
      results,
    });
  });

  // 5. GET /api/supabase/admin/whatsapp/logs
  router.get('/logs', async (req: Request, res: Response) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;

    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
    const rawLimit = Number(req.query.limit ?? 60);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(200, Math.max(1, Math.round(rawLimit)))
      : 60;

    let query = caller.adminClient
      .from('log_pengiriman_tunggakan')
      .select(
        '*, santri:santri(nomor_induk, nama_santri, kelas), tunggakan:data_tunggakan(jenis_tagihan, batas_pembayaran, sisa_nominal)'
      )
      .order('id', { ascending: false })
      .limit(limit);

    if (
      statusFilter === 'queued' ||
      statusFilter === 'sent' ||
      statusFilter === 'delivered' ||
      statusFilter === 'read' ||
      statusFilter === 'failed'
    ) {
      query = query.eq('delivery_status', statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({
        error: `Gagal memuat log pengiriman WhatsApp: ${error.message}`,
      });
      return;
    }

    const logs: LogPengirimanRow[] = (data ?? []).map((row) => {
      const s = row.santri as unknown as {
        nomor_induk?: string;
        nama_santri?: string;
        kelas?: string;
      } | null;
      const t = row.tunggakan as unknown as {
        jenis_tagihan?: string;
      } | null;
      return {
        id: Number(row.id),
        tunggakan_id: Number(row.tunggakan_id),
        santri_id: Number(row.santri_id),
        no_wa_tujuan: String(row.no_wa_tujuan),
        tipe_pesan: row.tipe_pesan as LogPengirimanRow['tipe_pesan'],
        isi_pesan: String(row.isi_pesan),
        status_kirim: row.status_kirim as LogPengirimanRow['status_kirim'],
        delivery_status: (row.delivery_status ??
          (row.status_kirim === 'gagal'
            ? 'failed'
            : 'legacy')) as LogPengirimanRow['delivery_status'],
        meta_message_id:
          typeof row.meta_message_id === 'string' ? row.meta_message_id : null,
        template_name:
          typeof row.template_name === 'string' ? row.template_name : null,
        batch_id: typeof row.batch_id === 'string' ? row.batch_id : null,
        sent_at: typeof row.sent_at === 'string' ? row.sent_at : null,
        delivered_at:
          typeof row.delivered_at === 'string' ? row.delivered_at : null,
        read_at: typeof row.read_at === 'string' ? row.read_at : null,
        failed_at: typeof row.failed_at === 'string' ? row.failed_at : null,
        catatan_error: (row.catatan_error as string | null) ?? null,
        dikirim_pada: String(row.dikirim_pada).slice(0, 10),
        nomor_induk: s?.nomor_induk ?? '-',
        nama_santri: s?.nama_santri ?? '-',
        kelas: s?.kelas ?? '-',
        jenis_tagihan: t?.jenis_tagihan ?? '-',
      };
    });

    res.json({ logs });
  });

  // 6. POST /api/supabase/admin/whatsapp/retry/:logId
  router.post('/retry/:logId', async (req: Request, res: Response) => {
    const caller = await requireAdminCaller(req, res);
    if (!caller) return;

    const logId = Number(req.params.logId);
    if (!Number.isInteger(logId) || logId <= 0) {
      res.status(400).json({ error: 'ID log pengiriman tidak valid.' });
      return;
    }

    const { data: oldLog, error: oldErr } = await caller.adminClient
      .from('log_pengiriman_tunggakan')
      .select(
        'id, tunggakan_id, santri_id, tipe_pesan, tunggakan:data_tunggakan(id, jenis_tagihan, sisa_nominal, batas_pembayaran, status_lunas), santri:santri(nama_santri, kelas, nama_wali, no_wa_wali)'
      )
      .eq('id', logId)
      .maybeSingle();

    if (oldErr || !oldLog) {
      res.status(404).json({ error: 'Log pengiriman tidak ditemukan.' });
      return;
    }

    const t = oldLog.tunggakan as unknown as {
      id: number;
      jenis_tagihan?: string;
      sisa_nominal?: number;
      batas_pembayaran?: string;
      status_lunas?: string;
    } | null;
    const s = oldLog.santri as unknown as {
      nama_santri?: string;
      kelas?: string;
      nama_wali?: string;
      no_wa_wali?: string;
    } | null;

    if (!t || t.status_lunas === 'lunas' || Number(t.sisa_nominal ?? 0) <= 0) {
      res.status(400).json({
        error: 'Tagihan ini sudah lunas sehingga tidak perlu dikirim ulang.',
      });
      return;
    }

    const phoneCheck = normalizeIndonesianWhatsAppE164(s?.no_wa_wali);
    if (!phoneCheck.ok) {
      res.status(400).json({ error: phoneCheck.error });
      return;
    }

    const { settings } = await loadWhatsAppSettings(caller.adminClient);
    const todayIso = new Date().toISOString().slice(0, 10);
    const tipePesan =
      oldLog.tipe_pesan === 'pengingat_otomatis'
        ? 'pengingat_otomatis'
        : 'informasi_bulanan';

    const payload = buildReminderTemplatePayload({
      templateName: settings.template_name,
      templateLanguage: settings.template_language,
      toDigits: phoneCheck.e164Digits,
      namaWali: s?.nama_wali,
      namaSantri: s?.nama_santri ?? `Santri #${oldLog.santri_id}`,
      kelas: s?.kelas ?? '-',
      jenisTagihan: String(t.jenis_tagihan ?? 'Tagihan Pondok'),
      nominalTagihan: Number(t.sisa_nominal ?? 0),
      batasPembayaran: String(t.batas_pembayaran ?? todayIso),
      tipePesan,
    });

    const retryIdemp = buildWhatsAppReminderIdempotencyKey({
      tunggakanId: Number(oldLog.tunggakan_id),
      tipePesan,
      dateIso: todayIso,
      retryToken: `${logId}_${Date.now()}`,
    });

    const config = getWhatsAppIntegrationConfig(getRequestOrigin(req));
    const batchId = `wa_retry_${todayIso.replace(/-/g, '')}_${crypto
      .randomBytes(3)
      .toString('hex')}`;

    const { data: newLog, error: insErr } = await caller.adminClient
      .from('log_pengiriman_tunggakan')
      .insert({
        tunggakan_id: Number(oldLog.tunggakan_id),
        santri_id: Number(oldLog.santri_id),
        no_wa_tujuan: phoneCheck.e164Digits,
        tipe_pesan: tipePesan,
        isi_pesan: payload.previewText,
        status_kirim: 'antrean',
        delivery_status: 'queued',
        catatan_error: null,
        dikirim_pada: todayIso,
        template_name: payload.templateName,
        template_language: payload.templateLanguage,
        template_params: payload.parameters,
        idempotency_key: retryIdemp,
        batch_id: batchId,
        provider: 'meta_cloud_api',
      })
      .select('id')
      .single();

    if (insErr || !newLog) {
      res.status(500).json({
        error: `Gagal membuat antrean kirim ulang: ${insErr?.message ?? ''}`,
      });
      return;
    }

    await caller.adminClient
      .from('data_tunggakan')
      .update({ status_pengiriman: 'antrean' })
      .eq('id', Number(oldLog.tunggakan_id));

    if (!config.readyToSend) {
      res.status(201).json({
        ok: true,
        dispatched: false,
        queuedLogId: Number(newLog.id),
        missingSecrets: config.missingSecrets,
        message:
          'Pesan dimasukkan ke antrean kirim ulang. Pengiriman menunggu konfigurasi secret Meta WhatsApp Cloud API.',
      });
      return;
    }

    const sendRes = await sendWhatsAppTemplateMessage(payload.graphPayload);
    const nowIso = new Date().toISOString();
    if (sendRes.ok) {
      await caller.adminClient
        .from('log_pengiriman_tunggakan')
        .update({
          meta_message_id: sendRes.metaMessageId,
          delivery_status: 'sent',
          status_kirim: 'terkirim',
          sent_at: nowIso,
          dikirim_pada: todayIso,
        })
        .eq('id', newLog.id);
      await caller.adminClient
        .from('data_tunggakan')
        .update({
          status_pengiriman: 'terkirim',
          terakhir_dikirim: todayIso,
        })
        .eq('id', Number(oldLog.tunggakan_id));

      res.json({
        ok: true,
        dispatched: true,
        status: 'sent',
        metaMessageId: sendRes.metaMessageId,
        queuedLogId: Number(newLog.id),
      });
      return;
    }

    await caller.adminClient
      .from('log_pengiriman_tunggakan')
      .update({
        delivery_status: 'failed',
        status_kirim: 'gagal',
        catatan_error: sendRes.errorMessage,
        failed_at: nowIso,
      })
      .eq('id', newLog.id);
    await caller.adminClient
      .from('data_tunggakan')
      .update({ status_pengiriman: 'gagal_kontak' })
      .eq('id', Number(oldLog.tunggakan_id));

    res.status(502).json({
      ok: false,
      dispatched: true,
      status: 'failed',
      error: sendRes.errorMessage,
      queuedLogId: Number(newLog.id),
    });
  });

  return router;
}
