import { Router, type Request, type Response } from 'express';
import { createServerAdminClient } from '../lib/supabaseServer.ts';
import {
  extractWebhookStatusUpdates,
  resolveNextDeliveryStatus,
  verifyMetaChallengeToken,
  verifyMetaWebhookSignature,
} from '../services/whatsappCloudService.ts';

type RequestWithRawBody = Request & { rawBody?: Buffer };

export function createWhatsAppWebhookRouter() {
  const router = Router();

  // 1. Verifikasi Webhook Meta (GET /api/whatsapp/webhook)
  router.get('/webhook', (req: Request, res: Response) => {
    const verifyToken = (process.env.WHATSAPP_VERIFY_TOKEN ?? '').trim();
    if (!verifyToken) {
      res.status(503).json({
        error:
          'WHATSAPP_VERIFY_TOKEN belum dikonfigurasi pada secret server.',
      });
      return;
    }

    const mode =
      typeof req.query['hub.mode'] === 'string'
        ? req.query['hub.mode'].trim()
        : '';
    const token =
      typeof req.query['hub.verify_token'] === 'string'
        ? req.query['hub.verify_token']
        : '';
    const challenge =
      typeof req.query['hub.challenge'] === 'string'
        ? req.query['hub.challenge']
        : '';

    if (
      mode === 'subscribe' &&
      challenge.length > 0 &&
      verifyMetaChallengeToken(token, verifyToken)
    ) {
      res.status(200).type('text/plain').send(challenge);
      return;
    }

    res.status(403).json({
      error: 'Verifikasi webhook Meta ditolak (mode atau verify token tidak cocok).',
    });
  });

  // 2. Penerima Event Status Meta (POST /api/whatsapp/webhook)
  router.post('/webhook', async (req: Request, res: Response) => {
    const appSecret = (process.env.WHATSAPP_APP_SECRET ?? '').trim();
    if (!appSecret) {
      res.status(503).json({
        error:
          'WHATSAPP_APP_SECRET belum dikonfigurasi untuk memverifikasi tanda tangan Webhook Meta.',
      });
      return;
    }

    const sigHeader = req.header('x-hub-signature-256');
    const rawBody = (req as RequestWithRawBody).rawBody;
    const verified = verifyMetaWebhookSignature(rawBody, sigHeader, appSecret);
    if (!verified) {
      res.status(401).json({
        error: 'Tanda tangan X-Hub-Signature-256 tidak valid.',
      });
      return;
    }

    const updates = extractWebhookStatusUpdates(req.body);
    if (updates.length === 0) {
      res.status(200).json({ ok: true, processed: 0 });
      return;
    }

    const adminClient = createServerAdminClient();
    if (!adminClient) {
      res.status(503).json({
        error: 'Koneksi Supabase server belum tersedia untuk menyimpan status webhook.',
      });
      return;
    }

    let processed = 0;
    for (const item of updates) {
      const { data: existingRow } = await adminClient
        .from('log_pengiriman_tunggakan')
        .select(
          'id, tunggakan_id, delivery_status, status_kirim, sent_at, delivered_at, read_at, failed_at'
        )
        .eq('meta_message_id', item.metaMessageId)
        .maybeSingle();

      if (!existingRow) {
        continue;
      }

      const nextDeliveryStatus = resolveNextDeliveryStatus(
        existingRow.delivery_status as string | null,
        item.status
      );

      const patch: Record<string, unknown> = {
        delivery_status: nextDeliveryStatus,
      };

      if (item.status === 'sent' && !existingRow.sent_at) {
        patch.sent_at = item.timestampIso;
        patch.status_kirim = 'terkirim';
      } else if (item.status === 'delivered') {
        if (!existingRow.sent_at) patch.sent_at = item.timestampIso;
        if (!existingRow.delivered_at) patch.delivered_at = item.timestampIso;
        patch.status_kirim = 'terkirim';
      } else if (item.status === 'read') {
        if (!existingRow.sent_at) patch.sent_at = item.timestampIso;
        if (!existingRow.delivered_at) patch.delivered_at = item.timestampIso;
        if (!existingRow.read_at) patch.read_at = item.timestampIso;
        patch.status_kirim = 'terkirim';
      } else if (item.status === 'failed') {
        patch.status_kirim = 'gagal';
        patch.failed_at = item.timestampIso;
        patch.catatan_error =
          item.errorMessage || 'Pengiriman WhatsApp dilaporkan gagal oleh Meta.';
      }

      const { error: updLogErr } = await adminClient
        .from('log_pengiriman_tunggakan')
        .update(patch)
        .eq('id', existingRow.id);

      if (!updLogErr) {
        processed += 1;
        const tunggakanId = Number(existingRow.tunggakan_id);
        if (tunggakanId > 0) {
          if (item.status === 'failed') {
            await adminClient
              .from('data_tunggakan')
              .update({
                status_pengiriman: 'gagal_kontak',
              })
              .eq('id', tunggakanId);
          } else {
            await adminClient
              .from('data_tunggakan')
              .update({
                status_pengiriman: 'terkirim',
                terakhir_dikirim: item.timestampIso.slice(0, 10),
              })
              .eq('id', tunggakanId);
          }
        }
      }
    }

    res.status(200).json({ ok: true, processed });
  });

  return router;
}
