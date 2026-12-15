import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  buildSyntheticSipondokEmail,
  createServerAdminClient,
  createServerAnonClient,
  createServerUserClient,
  extractSupabaseHost,
  getServerSupabaseEnv,
  REQUIRED_SUPABASE_TABLES,
} from '../lib/supabaseServer.ts';
import {
  buildAdminPriorityNotifications,
  buildWaliLoginNotifications,
  mapAdminNotifsToUnified,
  mapWaliNotifsToUnified,
  validatePaymentNominalAgainstRemaining,
} from '../../src/utils/sipondokLogic.ts';
import { createWhatsAppAdminRouter } from './whatsappAdminRoutes.ts';
import type {
  JenisTagihan,
  JenisTransaksiTabungan,
  MetodePembayaran,
  PembayaranRow,
  PengumumanPondok,
  StatusAktifSantri,
  StatusLunas,
  StatusPengiriman,
  StatusVerifikasi,
  TabunganTxRow,
  TunggakanRow,
  WaliLinkRequest,
} from '../../src/types/sipondok.ts';

const BUKTI_TRANSFER_BUCKET = 'bukti-transfer';
const MAX_PROOF_FILE_BYTES = 5 * 1024 * 1024;
const DEFAULT_BSI_SETTING = {
  nama_bank: 'Bank Syariah Indonesia (BSI)',
  nomor_rekening: '7123456789',
  atas_nama: "Pondok Pesantren Ulumul Qur'an Putra",
  keterangan:
    'Cantumkan Nama Santri & NIS pada berita transfer, lalu unggah bukti transfer melalui portal Wali Santri.',
  updated_at: null as string | null,
};

export function detectProofMagicType(buf: Buffer): {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  ext: 'jpg' | 'png' | 'webp' | 'pdf';
} | null {
  if (buf.length < 5) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }
  // PDF: %PDF-
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { mimeType: 'application/pdf', ext: 'pdf' };
  }
  return null;
}

export function parseProofUploadPayload(raw: unknown): {
  ok: true;
  buffer: Buffer;
  mimeType: string;
  ext: string;
} | {
  ok: false;
  error: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Lampiran bukti transfer tidak valid.' };
  }
  const obj = raw as { fileBase64?: unknown };
  const rawStr = typeof obj.fileBase64 === 'string' ? obj.fileBase64.trim() : '';
  if (!rawStr) {
    return { ok: false, error: 'File bukti transfer kosong.' };
  }
  const base64Clean = rawStr.replace(/^data:[^;]+;base64,/i, '');
  let buf: Buffer;
  try {
    buf = Buffer.from(base64Clean, 'base64');
  } catch {
    return { ok: false, error: 'Format data bukti transfer tidak valid.' };
  }
  if (!buf.length || buf.length > MAX_PROOF_FILE_BYTES) {
    return {
      ok: false,
      error: 'Ukuran file bukti transfer maksimal 5 MB dan tidak boleh kosong.',
    };
  }
  const detected = detectProofMagicType(buf);
  if (!detected) {
    return {
      ok: false,
      error:
        'Format bukti transfer harus berupa JPG, PNG, WEBP, atau PDF yang valid.',
    };
  }
  return {
    ok: true,
    buffer: buf,
    mimeType: detected.mimeType,
    ext: detected.ext,
  };
}

async function ensureBuktiTransferBucket(
  adminClient: NonNullable<ReturnType<typeof createServerAdminClient>>
) {
  const { data: bucket } = await adminClient.storage.getBucket(
    BUKTI_TRANSFER_BUCKET
  );
  if (bucket) return;
  await adminClient.storage.createBucket(BUKTI_TRANSFER_BUCKET, {
    public: false,
    fileSizeLimit: MAX_PROOF_FILE_BYTES,
    allowedMimeTypes: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ],
  });
}

function isMissingRelationOrFunctionError(err: {
  code?: string | null;
  message?: string | null;
} | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '');
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('schema cache')
  );
}

function generatePondokVerificationCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[bytes[i]! % alphabet.length];
  }
  return `UQ-${suffix}`;
}

function timingSafeCodeMatch(inputCode: string, storedCode: string | null | undefined): boolean {
  const a = inputCode.trim().toUpperCase();
  const b = (storedCode ?? '').trim().toUpperCase();
  if (!a || !b) return false;
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function isLegacyJwtKey(key: string): boolean {
  const trimmed = key.trim();
  return trimmed.startsWith('eyJ') && trimmed.split('.').length === 3;
}

function isValidSixDigitPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

function hashWaliPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyWaliPinHash(pin: string, stored: unknown): boolean {
  if (!isValidSixDigitPin(pin) || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) return false;
  try {
    const expectedBuf = Buffer.from(hashHex, 'hex');
    const actualBuf = crypto.scryptSync(pin, saltHex, expectedBuf.length);
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}

function extractWaliPinMeta(
  appMeta: Record<string, unknown> | null | undefined
): {
  hasPin: boolean;
  pinHash: string | null;
  failedAttempts: number;
  lockedUntilMs: number | null;
} {
  const meta = appMeta ?? {};
  const pinHash =
    typeof meta.wali_pin_hash === 'string' && meta.wali_pin_hash.startsWith('scrypt$')
      ? meta.wali_pin_hash
      : null;
  const failedAttempts =
    typeof meta.wali_pin_failed_attempts === 'number' &&
    Number.isFinite(meta.wali_pin_failed_attempts)
      ? Math.max(0, Math.floor(meta.wali_pin_failed_attempts))
      : 0;
  const lockedUntilMs =
    typeof meta.wali_pin_locked_until === 'number' &&
    Number.isFinite(meta.wali_pin_locked_until)
      ? meta.wali_pin_locked_until
      : null;
  return {
    hasPin: Boolean(pinHash),
    pinHash,
    failedAttempts,
    lockedUntilMs,
  };
}

function computePinLookupDigest(pin: string, serviceRoleKey: string): string {
  return crypto
    .createHmac('sha256', serviceRoleKey)
    .update(`sipondok-wali-pin:${pin}`)
    .digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

interface MatchedAuthUser {
  id: string;
  email?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

async function findWaliUsersByPin(
  adminClient: NonNullable<ReturnType<typeof createServerAdminClient>>,
  serviceRoleKey: string,
  pin: string,
  excludeUserId?: string
): Promise<MatchedAuthUser[]> {
  const digest = computePinLookupDigest(pin, serviceRoleKey);
  const matches: MatchedAuthUser[] = [];
  const perPage = 1000;

  for (let page = 1; page <= 5; page += 1) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error || !data?.users?.length) break;

    for (const u of data.users) {
      if (excludeUserId && u.id === excludeUserId) continue;
      const appMeta = (u.app_metadata ?? {}) as Record<string, unknown>;
      const pinMeta = extractWaliPinMeta(appMeta);
      if (!pinMeta.hasPin || !pinMeta.pinHash) continue;

      const storedLookup =
        typeof appMeta.wali_pin_lookup === 'string'
          ? appMeta.wali_pin_lookup
          : null;

      if (storedLookup) {
        if (
          timingSafeHexEqual(storedLookup, digest) &&
          verifyWaliPinHash(pin, pinMeta.pinHash)
        ) {
          matches.push({
            id: u.id,
            email: u.email,
            app_metadata: appMeta,
            user_metadata: (u.user_metadata ?? {}) as Record<string, unknown>,
          });
        }
      } else if (verifyWaliPinHash(pin, pinMeta.pinHash)) {
        matches.push({
          id: u.id,
          email: u.email,
          app_metadata: appMeta,
          user_metadata: (u.user_metadata ?? {}) as Record<string, unknown>,
        });
      }
    }

    if (data.users.length < perPage) break;
  }

  return matches;
}

async function ensurePinIsUniqueForWali(
  adminClient: NonNullable<ReturnType<typeof createServerAdminClient>>,
  serviceRoleKey: string,
  pin: string,
  excludeUserId?: string
): Promise<{ unique: true } | { unique: false; error: string }> {
  const conflicts = await findWaliUsersByPin(
    adminClient,
    serviceRoleKey,
    pin,
    excludeUserId
  );
  if (conflicts.length > 0) {
    return {
      unique: false,
      error:
        'Kombinasi PIN 6 angka ini tidak tersedia (sudah digunakan akun lain). Silakan pilih kombinasi 6 angka yang berbeda.',
    };
  }
  return { unique: true };
}

async function generateUniqueWaliUsername(
  adminClient: NonNullable<ReturnType<typeof createServerAdminClient>>,
  namaLengkap: string,
  userIdHint?: string
): Promise<string> {
  const slug = namaLengkap
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 22);
  const base = slug ? (slug.startsWith('wali') ? slug : `wali.${slug}`) : 'wali.santri';

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const suffix = crypto.randomInt(1000, 9999);
    const candidate = `${base}.${suffix}`.slice(0, 48);
    const { data: existing } = await adminClient
      .from('profiles')
      .select('id')
      .ilike('username', candidate)
      .maybeSingle();
    if (!existing) {
      return candidate;
    }
  }

  const fallbackSuffix = userIdHint
    ? userIdHint.replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase()
    : crypto.randomBytes(3).toString('hex');
  return `${base}.${fallbackSuffix}`.slice(0, 48);
}

interface IpPinRateState {
  count: number;
  lockedUntilMs: number | null;
  lastAttemptMs: number;
}

const pinLoginIpFailures = new Map<string, IpPinRateState>();
const PIN_IP_MAX_ATTEMPTS = 5;
const PIN_IP_LOCK_MS = 5 * 60 * 1000;
const PIN_IP_TTL_MS = 15 * 60 * 1000;

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0]!.trim();
  }
  if (Array.isArray(xff) && xff.length > 0 && xff[0]) {
    return xff[0].split(',')[0]!.trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function pruneStaleIpFailures(now: number) {
  if (pinLoginIpFailures.size < 200) return;
  for (const [ip, state] of pinLoginIpFailures.entries()) {
    if (
      (!state.lockedUntilMs || state.lockedUntilMs < now) &&
      now - state.lastAttemptMs > PIN_IP_TTL_MS
    ) {
      pinLoginIpFailures.delete(ip);
    }
  }
}

function recordPinIpFailure(ip: string, now: number): {
  locked: boolean;
  remainingAttempts: number;
} {
  pruneStaleIpFailures(now);
  const prev = pinLoginIpFailures.get(ip);
  const activeCount =
    prev && now - prev.lastAttemptMs < PIN_IP_TTL_MS ? prev.count : 0;
  const nextCount = activeCount + 1;
  const locked = nextCount >= PIN_IP_MAX_ATTEMPTS;

  pinLoginIpFailures.set(ip, {
    count: locked ? 0 : nextCount,
    lockedUntilMs: locked ? now + PIN_IP_LOCK_MS : null,
    lastAttemptMs: now,
  });

  return {
    locked,
    remainingAttempts: Math.max(0, PIN_IP_MAX_ATTEMPTS - nextCount),
  };
}

interface DecodedTokenClaims {
  issHost: string | null;
  expMs: number | null;
  iatMs: number | null;
  sub: string | null;
}

function inspectAccessTokenClaims(token: string): DecodedTokenClaims {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) {
    return { issHost: null, expMs: null, iatMs: null, sub: null };
  }
  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      '='
    );
    const payload = JSON.parse(
      Buffer.from(padded, 'base64').toString('utf8')
    ) as { iss?: unknown; exp?: unknown; iat?: unknown; sub?: unknown };

    let issHost: string | null = null;
    if (typeof payload.iss === 'string' && payload.iss) {
      try {
        issHost = new URL(payload.iss).host;
      } catch {
        issHost = payload.iss;
      }
    }

    const expMs =
      typeof payload.exp === 'number' && Number.isFinite(payload.exp)
        ? payload.exp * 1000
        : null;
    const iatMs =
      typeof payload.iat === 'number' && Number.isFinite(payload.iat)
        ? payload.iat * 1000
        : null;
    const sub = typeof payload.sub === 'string' ? payload.sub : null;

    return { issHost, expMs, iatMs, sub };
  } catch {
    return { issHost: null, expMs: null, iatMs: null, sub: null };
  }
}

export async function verifySupabaseAccessToken(
  token: string,
  anonClient: NonNullable<ReturnType<typeof createServerAnonClient>>,
  env: ReturnType<typeof getServerSupabaseEnv>
): Promise<
  | { ok: true; user: { id: string; email?: string; user_metadata?: Record<string, unknown> } }
  | { ok: false; status: number; error: string; technicalDetails: string }
> {
  const serverHost = extractSupabaseHost(env.url);
  const claims = inspectAccessTokenClaims(token);

  if (claims.issHost && serverHost !== '-' && claims.issHost !== serverHost) {
    const detail = `Token JWT diterbitkan oleh "${claims.issHost}", sedangkan server SIPONDOK terhubung ke "${serverHost}".`;
    return {
      ok: false,
      status: 401,
      error: `Token Supabase Auth berasal dari project berbeda (${claims.issHost} ≠ ${serverHost}). Silakan logout lalu login ulang pada project Supabase aktif.`,
      technicalDetails: detail,
    };
  }

  if (claims.expMs && claims.expMs < Date.now()) {
    const expiredIso = new Date(claims.expMs).toISOString();
    return {
      ok: false,
      status: 401,
      error: `Token akses Supabase Auth sudah kedaluwarsa (expired pada ${expiredIso}). Silakan login ulang untuk memperoleh sesi baru.`,
      technicalDetails: `JWT exp=${expiredIso}, server_now=${new Date().toISOString()}`,
    };
  }

  const { data: callerAuth, error: callerErr } =
    await anonClient.auth.getUser(token);
  if (!callerErr && callerAuth.user) {
    return {
      ok: true,
      user: {
        id: callerAuth.user.id,
        email: callerAuth.user.email ?? undefined,
        user_metadata: (callerAuth.user.user_metadata ?? {}) as Record<string, unknown>,
      },
    };
  }

  // Ambil detail HTTP & payload asli dari endpoint /auth/v1/user agar penyebab teknis terlihat jelas
  let gatewayDetail = callerErr?.message || 'Tidak ada data user dari getUser().';
  let gatewayStatus: number | null =
    typeof (callerErr as { status?: unknown } | null)?.status === 'number'
      ? ((callerErr as { status: number }).status)
      : null;

  try {
    const probeRes = await fetch(`${env.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: env.anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    gatewayStatus = probeRes.status;
    if (!probeRes.ok) {
      const bodyJson = (await probeRes.json().catch(() => null)) as
        | { msg?: string; message?: string; error_description?: string; error?: string }
        | null;
      const bodyMsg =
        bodyJson?.error_description ||
        bodyJson?.msg ||
        bodyJson?.message ||
        bodyJson?.error;
      if (bodyMsg) {
        gatewayDetail = bodyMsg;
      }
    }
  } catch (fetchErr) {
    gatewayDetail =
      fetchErr instanceof Error
        ? `Gagal menghubungi ${serverHost}/auth/v1/user: ${fetchErr.message}`
        : gatewayDetail;
  }

  const mismatchHint =
    env.anonKeyMismatch || env.urlMismatch
      ? ' (Terdeteksi perbedaan variabel SUPABASE_* lama dan VITE_SUPABASE_* baru di environment server.)'
      : '';

  const isKeyRejected =
    gatewayStatus === 401 && /invalid api key|apikey/i.test(gatewayDetail);

  const errorText = isKeyRejected
    ? `Publishable/Anon Key ditolak oleh Supabase (${serverHost}, HTTP ${gatewayStatus}): ${gatewayDetail}. Pastikan VITE_SUPABASE_ANON_KEY dan SUPABASE_ANON_KEY berasal dari project ${serverHost}.`
    : `Verifikasi sesi Supabase Auth gagal pada ${serverHost}${gatewayStatus ? ` (HTTP ${gatewayStatus})` : ''}: ${gatewayDetail}.${mismatchHint} Silakan login ulang atau periksa kesesuaian key project.`;

  return {
    ok: false,
    status: 401,
    error: errorText,
    technicalDetails: `host=${serverHost}; http=${gatewayStatus ?? 'none'}; auth_msg=${gatewayDetail}; jwt_iss=${claims.issHost ?? 'none'}; urlMismatch=${env.urlMismatch}; anonKeyMismatch=${env.anonKeyMismatch}`,
  };
}

async function isFirstAdminSetupNeeded(
  adminClient: NonNullable<ReturnType<typeof createServerAdminClient>>
): Promise<boolean> {
  const { count, error } = await adminClient
    .from('profiles')
    .select('id', { head: true, count: 'exact' })
    .eq('role', 'admin');
  return !error && (count ?? 0) === 0;
}

export async function getSupabaseConnectionStatus() {
  const env = getServerSupabaseEnv();
  const baseConfig = {
    supabaseHost: extractSupabaseHost(env.url),
    hasAnonKey: Boolean(env.anonKey),
    hasServiceRoleKey: env.hasServiceRoleKey,
  };

  if (!env.configured) {
    return {
      configured: false,
      connected: false,
      config: baseConfig,
      tablesFound: [] as string[],
      missingTables: [...REQUIRED_SUPABASE_TABLES],
      avatarsBucketReady: false,
      needsAdminSetup: false,
      error:
        env.configError ??
        'Variabel VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY belum diisi di file .env.',
    };
  }

  const adminClient = createServerAdminClient();
  const anonClient = createServerAnonClient();
  let probeClient = adminClient ?? anonClient;

  if (!probeClient) {
    return {
      configured: false,
      connected: false,
      config: baseConfig,
      tablesFound: [] as string[],
      missingTables: [...REQUIRED_SUPABASE_TABLES],
      avatarsBucketReady: false,
      needsAdminSetup: false,
      error: 'Gagal menginisialisasi klien Supabase server.',
    };
  }

  let tablesFound: string[] = [];
  let missingTables: string[] = [];
  let connectionError: string | undefined;

  async function probeTablesWithClient(
    client: NonNullable<ReturnType<typeof createServerAnonClient>>
  ) {
    const found: string[] = [];
    const missing: string[] = [];
    let firstErr: string | undefined;

    for (const tbl of REQUIRED_SUPABASE_TABLES) {
      const { error } = await client
        .from(tbl)
        .select('*', { head: true, count: 'exact' });

      if (!error) {
        found.push(tbl);
      } else if (
        error.code === 'PGRST205' ||
        error.message.includes('Could not find the table') ||
        error.message.includes('does not exist')
      ) {
        missing.push(tbl);
      } else if (
        error.code === '42501' ||
        error.message.toLowerCase().includes('permission denied')
      ) {
        // Tabel ada dan terlindungi oleh RLS (klien anon tidak memiliki akses tanpa login)
        found.push(tbl);
      } else {
        missing.push(tbl);
        if (!firstErr) {
          firstErr = error.message;
        }
      }
    }

    return { found, missing, firstErr };
  }

  let probeResult = await probeTablesWithClient(probeClient);
  if (
    adminClient &&
    anonClient &&
    probeResult.found.length === 0 &&
    /invalid api key|jwt|unauthorized/i.test(probeResult.firstErr ?? '')
  ) {
    // Jika adminClient ditolak (misalnya sb_secret_ milik project lama), uji tabel via anonClient agar status database tetap akurat
    probeClient = anonClient;
    probeResult = await probeTablesWithClient(anonClient);
  }
  tablesFound = probeResult.found;
  missingTables = probeResult.missing;
  connectionError = probeResult.firstErr;

  let avatarsBucketReady = false;
  let avatarsBucketError: string | undefined;
  if (adminClient) {
    const { data: bucket, error: bucketErr } =
      await adminClient.storage.getBucket('avatars');
    if (bucket && !bucketErr) {
      avatarsBucketReady = true;
    } else {
      const { data: allBuckets, error: listErr } =
        await adminClient.storage.listBuckets();
      if (allBuckets?.some((b) => b.name === 'avatars' || b.id === 'avatars')) {
        avatarsBucketReady = true;
      } else {
        avatarsBucketError =
          bucketErr?.message || listErr?.message || 'Bucket avatars belum ditemukan.';
      }
    }
  } else {
    avatarsBucketError = 'SUPABASE_SERVICE_ROLE_KEY belum aktif di server.';
  }

  let anonGatewayOk = false;
  let anonGatewayError: string | undefined;
  try {
    const authHeaders: Record<string, string> = {
      apikey: env.anonKey,
    };
    if (!/^sb_(?:publishable|secret)_/i.test(env.anonKey)) {
      authHeaders.Authorization = `Bearer ${env.anonKey}`;
    }
    const authRes = await fetch(`${env.url}/auth/v1/settings`, {
      method: 'GET',
      headers: authHeaders,
    });
    if (authRes.ok) {
      anonGatewayOk = true;
    } else {
      const bodyText = await authRes.text().catch(() => '');
      anonGatewayError = `Supabase Auth gateway mengembalikan HTTP ${authRes.status}${bodyText ? `: ${bodyText}` : ''}`;
    }
  } catch (err) {
    anonGatewayError =
      err instanceof Error
        ? err.message
        : 'Gagal menghubungi Supabase Auth gateway dari server.';
  }

  let needsAdminSetup = false;
  let serviceRoleHealthy = false;
  let serviceRoleError: string | undefined = env.serviceRoleMeta.validForServerBypass
    ? undefined
    : env.serviceRoleMeta.error ??
      'SUPABASE_SERVICE_ROLE_KEY belum valid di Secrets server.';

  if (adminClient && env.serviceRoleMeta.validForServerBypass) {
    const { count, error: countErr } = await adminClient
      .from('profiles')
      .select('id', { head: true, count: 'exact' })
      .eq('role', 'admin');
    if (!countErr) {
      // Pastikan key benar-benar memiliki hak bypass/admin (storage listBuckets gagal atau terbatas jika bukan service_role)
      const { error: adminProbeErr } = await adminClient.storage.listBuckets();
      if (adminProbeErr && /row-level security|unauthorized|invalid api key|permission/i.test(adminProbeErr.message)) {
        serviceRoleHealthy = false;
        serviceRoleError = `SUPABASE_SERVICE_ROLE_KEY di Secrets ditolak untuk operasi admin backend (${adminProbeErr.message}). Pastikan memakai Secret / Service Role Key project ${baseConfig.supabaseHost}.`;
      } else {
        serviceRoleHealthy = true;
        serviceRoleError = undefined;
        if (missingTables.length === 0 && (count ?? 0) === 0) {
          needsAdminSetup = true;
        }
      }
    } else {
      serviceRoleHealthy = false;
      serviceRoleError = /invalid api key|jwt|unauthorized|permission/i.test(
        countErr.message
      )
        ? `SUPABASE_SERVICE_ROLE_KEY tidak cocok dengan project ${baseConfig.supabaseHost} (${countErr.message}). Perbarui SUPABASE_SERVICE_ROLE_KEY dari Project Settings → API project baru.`
        : `Gagal mengakses profiles dengan SUPABASE_SERVICE_ROLE_KEY: ${countErr.message}`;
    }
  }

  const connected = tablesFound.length > 0 || !connectionError;
  const secretsToUpdate = new Set(env.secretsToUpdate);
  if (!anonGatewayOk) {
    secretsToUpdate.add('VITE_SUPABASE_ANON_KEY');
    secretsToUpdate.add('SUPABASE_ANON_KEY');
  }
  if (!serviceRoleHealthy) {
    secretsToUpdate.add('SUPABASE_SERVICE_ROLE_KEY');
  }

  return {
    configured: true,
    connected,
    config: baseConfig,
    tablesFound,
    missingTables,
    avatarsBucketReady,
    avatarsBucketError,
    needsAdminSetup,
    configSync: {
      urlMismatch: env.urlMismatch,
      anonKeyMismatch: env.anonKeyMismatch,
      anonGatewayOk,
      anonGatewayError,
      serviceRoleHealthy,
      serviceRoleKeyKind: env.serviceRoleMeta.kind,
      serviceRoleError,
      secretsToUpdate: Array.from(secretsToUpdate),
    },
    error: connectionError,
  };
}

async function autoLinkSantriForWali(
  adminClient: NonNullable<ReturnType<typeof createServerAdminClient>>,
  waliUserId: string,
  rawSantriId: unknown
): Promise<{
  linkedSantri: {
    id: number;
    nomor_induk: string;
    nama_santri: string;
    kelas: string;
  } | null;
  linkNotice?: string;
}> {
  const santriId = Number(rawSantriId);
  if (!Number.isInteger(santriId) || santriId <= 0) {
    return { linkedSantri: null };
  }

  const { data: santriRow, error: santriErr } = await adminClient
    .from('santri')
    .select('id, nomor_induk, nama_santri, kelas, wali_user_id')
    .eq('id', santriId)
    .maybeSingle();

  if (santriErr || !santriRow) {
    return {
      linkedSantri: null,
      linkNotice: 'Data santri pilihan tidak ditemukan di database.',
    };
  }

  if (santriRow.wali_user_id === waliUserId) {
    return {
      linkedSantri: {
        id: Number(santriRow.id),
        nomor_induk: String(santriRow.nomor_induk),
        nama_santri: String(santriRow.nama_santri),
        kelas: String(santriRow.kelas),
      },
    };
  }

  if (santriRow.wali_user_id && santriRow.wali_user_id !== waliUserId) {
    return {
      linkedSantri: null,
      linkNotice:
        'Santri pilihan tersebut sudah terhubung ke akun wali lain. Anda dapat mengajukan penautan di beranda wali.',
    };
  }

  const { data: claimed, error: claimErr } = await adminClient
    .from('santri')
    .update({ wali_user_id: waliUserId })
    .eq('id', santriId)
    .is('wali_user_id', null)
    .select('id, nomor_induk, nama_santri, kelas')
    .maybeSingle();

  if (claimErr || !claimed) {
    return {
      linkedSantri: null,
      linkNotice:
        claimErr?.message ??
        'Santri tidak dapat ditautkan otomatis saat ini.',
    };
  }

  try {
    await adminClient.from('pengajuan_wali_santri').insert({
      wali_user_id: waliUserId,
      santri_id: Number(claimed.id),
      nomor_induk_input: String(claimed.nomor_induk),
      metode_verifikasi: 'kode_verifikasi',
      kode_terverifikasi: true,
      status: 'disetujui',
      catatan_wali: 'Dipilih langsung saat pendaftaran akun Wali Santri.',
      catatan_admin: 'Terhubung otomatis saat pendaftaran akun Wali Santri.',
      diproses_pada: new Date().toISOString(),
    });
  } catch {
    // Abaikan jika log pengajuan duplikat atau belum tersedia
  }

  return {
    linkedSantri: {
      id: Number(claimed.id),
      nomor_induk: String(claimed.nomor_induk),
      nama_santri: String(claimed.nama_santri),
      kelas: String(claimed.kelas),
    },
  };
}

export function createSupabaseAdminRouter(): Router {
  const router = Router();

  // Status konfigurasi & skema Supabase
  router.get('/status', async (_req: Request, res: Response) => {
    try {
      const status = await getSupabaseConnectionStatus();
      res.json(status);
    } catch (err) {
      res.status(500).json({
        configured: false,
        connected: false,
        config: {
          supabaseHost: '-',
          hasAnonKey: false,
          hasServiceRoleKey: false,
        },
        tablesFound: [],
        missingTables: [...REQUIRED_SUPABASE_TABLES],
        avatarsBucketReady: false,
        needsAdminSetup: false,
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memeriksa status koneksi Supabase.',
      });
    }
  });

  // Login mendukung Email atau Username secara aman tanpa membocorkan daftar akun ke publik
  router.post('/login', async (req: Request, res: Response) => {
    const identifier = String(req.body?.identifier ?? req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '');

    if (!identifier || !password) {
      res.status(400).json({
        error: 'Username/email dan password wajib diisi.',
      });
      return;
    }

    const anonClient = createServerAnonClient();
    const adminClient = createServerAdminClient();
    if (!anonClient) {
      res.status(503).json({
        error: 'Konfigurasi Supabase belum lengkap pada server.',
      });
      return;
    }

    let resolvedEmail = identifier;
    if (!identifier.includes('@')) {
      if (adminClient) {
        const { data: profileMatch } = await adminClient
          .from('profiles')
          .select('email, username')
          .ilike('username', identifier)
          .maybeSingle();

        resolvedEmail =
          profileMatch?.email?.trim() ||
          buildSyntheticSipondokEmail(identifier);
      } else {
        resolvedEmail = buildSyntheticSipondokEmail(identifier);
      }
    }

    const { data: authData, error: authError } =
      await anonClient.auth.signInWithPassword({
        email: resolvedEmail,
        password,
      });

    if (authError || !authData.session || !authData.user) {
      res.status(401).json({
        error:
          !identifier.includes('@') && !adminClient
            ? 'Username/email atau password salah. Jika akun memakai email eksternal, masuk dengan alamat email Anda.'
            : 'Username/email atau password salah.',
      });
      return;
    }

    let profile: Record<string, unknown> | null = null;
    let profileErr: { message: string } | null = null;
    if (adminClient) {
      const adminRes = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', authData.user.id)
        .maybeSingle();
      if (
        adminRes.error &&
        /invalid api key|jwt|unauthorized/i.test(adminRes.error.message)
      ) {
        const userAuthedClient =
          createServerUserClient(authData.session.access_token) ?? anonClient;
        const fallbackRes = await userAuthedClient
          .from('profiles')
          .select('*')
          .eq('id', authData.user.id)
          .maybeSingle();
        profile = (fallbackRes.data as Record<string, unknown> | null) ?? null;
        profileErr = fallbackRes.error;
      } else {
        profile = (adminRes.data as Record<string, unknown> | null) ?? null;
        profileErr = adminRes.error;
      }
    } else {
      const userAuthedClient =
        createServerUserClient(authData.session.access_token) ?? anonClient;
      const userRes = await userAuthedClient
        .from('profiles')
        .select('*')
        .eq('id', authData.user.id)
        .maybeSingle();
      profile = (userRes.data as Record<string, unknown> | null) ?? null;
      profileErr = userRes.error;
    }

    const needsAdminSetup = adminClient
      ? await isFirstAdminSetupNeeded(adminClient)
      : false;

    if (profileErr || !profile || (needsAdminSetup && profile.role !== 'admin')) {
      res.json({
        session: {
          access_token: authData.session.access_token,
          refresh_token: authData.session.refresh_token,
        },
        user: profile ?? null,
        needsProfileCompletion: true,
        authUser: {
          id: authData.user.id,
          email: authData.user.email ?? resolvedEmail,
          user_metadata: authData.user.user_metadata ?? {},
        },
      });
      return;
    }

    if (profile.role === 'wali_santri') {
      res.status(403).json({
        error:
          'Akun Wali Santri tidak menggunakan password. Silakan masuk menggunakan PIN 6 Angka atau tombol Masuk dengan Google.',
      });
      return;
    }

    res.json({
      session: {
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token,
      },
      user: profile,
      hasPin: true,
      needsProfileCompletion: false,
    });
  });

  // Lengkapi / tautkan profil admin pertama untuk user yang SUDAH memiliki akun Supabase Auth (wajib Bearer access_token)
  router.post('/complete-first-admin', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        error:
          'Header Authorization: Bearer <access_token> wajib dikirim setelah login Supabase Auth.',
      });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!anonClient) {
      res.status(503).json({
        error:
          env.configError ??
          'Konfigurasi URL / Publishable Key Supabase belum lengkap pada server.',
      });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({
        error: tokenCheck.error,
        technicalDetails: tokenCheck.technicalDetails,
      });
      return;
    }

    const callerAuthUser = tokenCheck.user;

    if (!adminClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({
        error:
          env.serviceRoleMeta.error ??
          'Login Supabase Auth berhasil, tetapi SUPABASE_SERVICE_ROLE_KEY belum valid pada Secrets server untuk menyimpan profil admin pertama.',
        technicalDetails: `host=${extractSupabaseHost(env.url)}; serviceRoleKeyKind=${env.serviceRoleMeta.kind}`,
      });
      return;
    }

    const { count, error: countErr } = await adminClient
      .from('profiles')
      .select('id', { head: true, count: 'exact' })
      .eq('role', 'admin');

    if (countErr) {
      const isBadKey = /invalid api key|jwt|unauthorized|401|403/i.test(
        countErr.message
      );
      res.status(isBadKey ? 503 : 500).json({
        error: isBadKey
          ? `SUPABASE_SERVICE_ROLE_KEY di server tidak cocok dengan project ${extractSupabaseHost(env.url)} (${countErr.message}). Perbarui SUPABASE_SERVICE_ROLE_KEY di Secrets Google AI Studio ke kunci secret/service_role project baru.`
          : `Gagal memeriksa tabel profiles: ${countErr.message}`,
        technicalDetails: countErr.message,
      });
      return;
    }

    if ((count ?? 0) > 0) {
      res.status(403).json({
        error:
          'Akun admin pertama sudah terdaftar. Hubungi administrator aktif untuk pengelolaan peran akun.',
      });
      return;
    }

    const namaLengkap = String(req.body?.nama_lengkap ?? '').trim();
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const noWa = req.body?.no_wa ? String(req.body.no_wa).trim() : null;
    const jabatan = req.body?.jabatan
      ? String(req.body.jabatan).trim()
      : 'Kepala Tata Usaha & Bendahara Pondok';

    if (namaLengkap.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
      res.status(400).json({
        error:
          'Username wajib 3-50 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }

    const { data: conflictUser } = await adminClient
      .from('profiles')
      .select('id')
      .ilike('username', username)
      .neq('id', callerAuthUser.id)
      .maybeSingle();

    if (conflictUser) {
      res.status(409).json({
        error: `Username "${username}" sudah digunakan akun lain. Gunakan username berbeda.`,
      });
      return;
    }

    const resolvedEmail =
      callerAuthUser.email ?? buildSyntheticSipondokEmail(username);

    // 1. Utamakan fungsi bootstrap atomik sekali-pakai jika migrasi 0003 sudah diterapkan
    const { data: rpcProfile, error: rpcErr } = await adminClient.rpc(
      'bootstrap_first_admin',
      {
        p_user_id: callerAuthUser.id,
        p_nama_lengkap: namaLengkap,
        p_username: username,
        p_email: resolvedEmail,
        p_no_wa: noWa,
        p_jabatan: jabatan,
      }
    );

    if (!rpcErr && rpcProfile) {
      res.status(200).json({ user: rpcProfile });
      return;
    }

    const rpcMissing =
      rpcErr?.code === 'PGRST202' ||
      /could not find the function|does not exist/i.test(rpcErr?.message ?? '');

    if (rpcErr && !rpcMissing) {
      const isAlreadyBootstrapped = /sudah terdaftar/i.test(rpcErr.message);
      res.status(isAlreadyBootstrapped ? 403 : 400).json({
        error: rpcErr.message,
        technicalDetails: `rpc_code=${rpcErr.code ?? 'none'}`,
      });
      return;
    }

    // 2. Fallback melalui service_role upsert jika fungsi RPC bootstrap belum dijalankan di database
    const { data: updatedProfile, error: upsertErr } = await adminClient
      .from('profiles')
      .upsert(
        {
          id: callerAuthUser.id,
          nama_lengkap: namaLengkap,
          username,
          email: resolvedEmail,
          no_wa: noWa,
          role: 'admin',
          jabatan,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (upsertErr || !updatedProfile) {
      const isRlsBlocked = /row-level security/i.test(upsertErr?.message ?? '');
      res.status(isRlsBlocked ? 503 : 500).json({
        error: isRlsBlocked
          ? `Penyimpanan profil admin ditolak oleh Row-Level Security (${upsertErr?.message}). Pastikan SUPABASE_SERVICE_ROLE_KEY di Secrets Google AI Studio berisi Secret / Service Role Key asli milik ${extractSupabaseHost(env.url)} (bukan Publishable/Anon Key), atau jalankan migrasi RLS profil pada Supabase SQL Editor.`
          : upsertErr?.message ??
            'Gagal menyimpan profil admin pertama ke database.',
        technicalDetails: `serviceRoleKeyKind=${env.serviceRoleMeta.kind}; pg_code=${upsertErr?.code ?? 'none'}; msg=${upsertErr?.message ?? 'unknown'}`,
      });
      return;
    }

    res.status(200).json({ user: updatedProfile });
  });

  // Bootstrap admin pertama (TIDAK meminta Bearer token sebelum login)
  router.post('/setup-first-admin', async (req: Request, res: Response) => {
    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();

    if (!adminClient || !anonClient) {
      res.status(503).json({
        error:
          'SUPABASE_SERVICE_ROLE_KEY belum diatur pada server (.env). Tambahkan kunci service role di sisi server atau masuk lewat tab Login Admin jika akun Auth sudah dibuat.',
      });
      return;
    }

    const { count, error: countErr } = await adminClient
      .from('profiles')
      .select('id', { head: true, count: 'exact' })
      .eq('role', 'admin');

    if (countErr) {
      res.status(500).json({
        error: `Gagal memeriksa tabel profiles: ${countErr.message}`,
      });
      return;
    }

    if ((count ?? 0) > 0) {
      res.status(403).json({
        error:
          'Akun admin pertama sudah terdaftar. Silakan masuk lewat tab Login Akun.',
      });
      return;
    }

    const namaLengkap = String(req.body?.nama_lengkap ?? '').trim();
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const emailInput = String(req.body?.email ?? '').trim().toLowerCase();
    const noWa = req.body?.no_wa ? String(req.body.no_wa).trim() : null;
    const password = String(req.body?.password ?? '');

    if (namaLengkap.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
      res.status(400).json({
        error:
          'Username wajib 3-50 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }
    if (emailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const { data: existingUsername } = await adminClient
      .from('profiles')
      .select('id')
      .ilike('username', username)
      .maybeSingle();

    if (existingUsername) {
      res.status(409).json({
        error: `Username "${username}" sudah digunakan. Silakan gunakan username lain atau masuk lewat tab Login Akun.`,
      });
      return;
    }

    const finalEmail = emailInput || buildSyntheticSipondokEmail(username);
    let createdUserId: string | null = null;
    let initialSession: { access_token: string; refresh_token: string } | null = null;

    // 1. Jika SUPABASE_SERVICE_ROLE_KEY berformat legacy JWT (eyJ...), pakai Admin API agar langsung terkonfirmasi.
    if (isLegacyJwtKey(env.serviceRoleKey)) {
      const { data: createdAuth, error: createErr } =
        await adminClient.auth.admin.createUser({
          email: finalEmail,
          password,
          email_confirm: true,
          user_metadata: {
            nama_lengkap: namaLengkap,
            username,
            no_wa: noWa,
          },
        });

      if (!createErr && createdAuth.user) {
        createdUserId = createdAuth.user.id;
      } else if (
        createErr &&
        /already|registered|exists/i.test(createErr.message)
      ) {
        res.status(409).json({
          error: `Email "${finalEmail}" sudah terdaftar di Supabase Authentication. Silakan masuk lewat tab Login Akun untuk melengkapi profil admin Anda.`,
        });
        return;
      } else if (
        createErr &&
        !/bearer token/i.test(createErr.message)
      ) {
        res.status(400).json({ error: createErr.message });
        return;
      }
    }

    // 2. Fallback aman via public signUp (tidak memicu error "requires a valid Bearer token" saat key memakai format sb_secret_)
    if (!createdUserId) {
      const { data: signUpData, error: signUpErr } =
        await anonClient.auth.signUp({
          email: finalEmail,
          password,
          options: {
            data: {
              nama_lengkap: namaLengkap,
              username,
              no_wa: noWa,
            },
          },
        });

      if (signUpErr) {
        if (/already|registered|exists/i.test(signUpErr.message)) {
          res.status(409).json({
            error: `Email "${finalEmail}" sudah terdaftar di Supabase Authentication. Silakan masuk lewat tab Login Akun untuk melengkapi profil admin Anda.`,
          });
          return;
        }
        res.status(400).json({
          error:
            signUpErr.message ||
            'Gagal mendaftarkan akun admin di Supabase Auth.',
        });
        return;
      }

      if (!signUpData.user) {
        res.status(400).json({
          error: 'Supabase Auth tidak mengembalikan data akun baru.',
        });
        return;
      }

      // Catatan: Supabase signUp dengan email confirmation ON untuk email yang sudah terdaftar mengembalikan identities = []
      if (
        Array.isArray(signUpData.user.identities) &&
        signUpData.user.identities.length === 0
      ) {
        res.status(409).json({
          error: `Email "${finalEmail}" sudah terdaftar di Supabase Authentication. Silakan masuk lewat tab Login Akun untuk melengkapi profil admin Anda.`,
        });
        return;
      }

      createdUserId = signUpData.user.id;
      if (signUpData.session) {
        initialSession = {
          access_token: signUpData.session.access_token,
          refresh_token: signUpData.session.refresh_token,
        };
      }
    }

    const { data: updatedProfile, error: updateErr } = await adminClient
      .from('profiles')
      .upsert(
        {
          id: createdUserId,
          nama_lengkap: namaLengkap,
          username,
          email: finalEmail,
          no_wa: noWa,
          role: 'admin',
          jabatan: 'Kepala Tata Usaha & Bendahara Pondok',
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (updateErr || !updatedProfile) {
      res.status(500).json({
        error:
          updateErr?.message ??
          'Akun Auth dibuat, tetapi gagal menyimpan profil admin di tabel profiles.',
      });
      return;
    }

    if (!initialSession) {
      const { data: signInData } = await anonClient.auth.signInWithPassword({
        email: finalEmail,
        password,
      });
      if (signInData.session) {
        initialSession = {
          access_token: signInData.session.access_token,
          refresh_token: signInData.session.refresh_token,
        };
      }
    }

    res.status(201).json({
      session: initialSession,
      requiresEmailConfirmation: !initialSession,
      user: updatedProfile,
    });
  });

  // Pembuatan user baru oleh Admin (tidak menimpa sesi login Admin di browser)
  router.post('/users', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient) {
      res.status(503).json({
        error:
          'SUPABASE_SERVICE_ROLE_KEY belum diatur di file .env server. Tambahkan kunci service role di sisi server untuk membuat akun pengguna baru dari dashboard.',
      });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({
        error: tokenCheck.error,
        technicalDetails: tokenCheck.technicalDetails,
      });
      return;
    }

    const { data: callerProfile, error: callerProfErr } = await adminClient
      .from('profiles')
      .select('role')
      .eq('id', tokenCheck.user.id)
      .maybeSingle();

    if (callerProfErr || callerProfile?.role !== 'admin') {
      res.status(403).json({
        error: callerProfErr
          ? `Gagal memeriksa profil admin (${callerProfErr.message}).`
          : 'Akses ditolak: hanya Staf Administrasi yang dapat membuat akun pengguna.',
      });
      return;
    }

    const namaLengkap = String(req.body?.nama_lengkap ?? '').trim();
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const emailInput = String(req.body?.email ?? '').trim().toLowerCase();
    const noWa = req.body?.no_wa ? String(req.body.no_wa).trim() : null;
    const passwordInput = String(req.body?.password ?? '');
    const initialPin = String(req.body?.pin ?? '').trim();
    const role = req.body?.role === 'admin' ? 'admin' : 'wali_santri';
    const jabatan = req.body?.jabatan
      ? String(req.body.jabatan).trim()
      : role === 'admin'
        ? 'Staf Administrasi Keuangan'
        : 'Wali Santri';
    const santriId =
      req.body?.santri_id !== undefined &&
      req.body?.santri_id !== null &&
      req.body?.santri_id !== ''
        ? Number(req.body.santri_id)
        : null;

    if (namaLengkap.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
      res.status(400).json({
        error:
          'Username wajib 3-50 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }
    if (emailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (role === 'admin' && passwordInput.length < 6) {
      res.status(400).json({
        error: 'Password staf admin minimal 6 karakter.',
      });
      return;
    }
    if (role === 'wali_santri' && initialPin) {
      if (!isValidSixDigitPin(initialPin)) {
        res.status(400).json({
          error: 'PIN awal wali santri harus berupa tepat 6 digit angka.',
        });
        return;
      }
      if (env.serviceRoleKey) {
        const pinUniqueCheck = await ensurePinIsUniqueForWali(
          adminClient,
          env.serviceRoleKey,
          initialPin
        );
        if (!pinUniqueCheck.unique) {
          res.status(409).json({ error: pinUniqueCheck.error });
          return;
        }
      }
    }

    const { data: existingUsername } = await adminClient
      .from('profiles')
      .select('id')
      .ilike('username', username)
      .maybeSingle();

    if (existingUsername) {
      res.status(409).json({
        error: `Username "${username}" sudah terdaftar. Gunakan username lain.`,
      });
      return;
    }

    const finalEmail = emailInput || buildSyntheticSipondokEmail(username);
    // Wali santri menggunakan PIN 6 angka (tanpa password); kredensial internal Supabase Auth dibuat acak di server.
    const authInternalSecret =
      role === 'admin' ? passwordInput : crypto.randomBytes(32).toString('hex');

    const { data: createdAuth, error: createErr } =
      await adminClient.auth.admin.createUser({
        email: finalEmail,
        password: authInternalSecret,
        email_confirm: true,
        user_metadata: {
          nama_lengkap: namaLengkap,
          username,
          no_wa: noWa,
        },
        app_metadata:
          role === 'wali_santri' && initialPin
            ? {
                wali_pin_hash: hashWaliPin(initialPin),
                ...(env.serviceRoleKey
                  ? {
                      wali_pin_lookup: computePinLookupDigest(
                        initialPin,
                        env.serviceRoleKey
                      ),
                    }
                  : {}),
                wali_pin_set_at: new Date().toISOString(),
                wali_pin_failed_attempts: 0,
                wali_pin_locked_until: null,
              }
            : undefined,
      });

    if (createErr || !createdAuth.user) {
      res.status(400).json({
        error:
          createErr?.message ?? 'Gagal membuat akun pengguna baru di Supabase Auth.',
      });
      return;
    }

    const { data: newProfile, error: profErr } = await adminClient
      .from('profiles')
      .upsert(
        {
          id: createdAuth.user.id,
          nama_lengkap: namaLengkap,
          username,
          email: finalEmail,
          no_wa: noWa,
          role,
          jabatan,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (profErr || !newProfile) {
      res.status(500).json({
        error: profErr?.message ?? 'Gagal menyimpan profil pengguna baru.',
      });
      return;
    }

    if (role === 'wali_santri' && santriId && Number.isFinite(santriId)) {
      await adminClient
        .from('santri')
        .update({ wali_user_id: newProfile.id })
        .eq('id', santriId);
    }

    res.status(201).json({
      user: {
        ...newProfile,
        has_pin: role === 'wali_santri' ? Boolean(initialPin) : undefined,
      },
    });
  });

  // Daftar pilihan kelas & santri aktif dari database untuk dropdown pendaftaran Wali Santri
  router.get('/wali/santri-options', async (_req: Request, res: Response) => {
    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    if (!adminClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({
        error: 'Konfigurasi server Supabase belum lengkap untuk memuat daftar santri.',
      });
      return;
    }

    const { data, error } = await adminClient
      .from('santri')
      .select('id, nomor_induk, nama_santri, kelas, wali_user_id, status_aktif')
      .eq('status_aktif', 'aktif')
      .order('kelas', { ascending: true })
      .order('nama_santri', { ascending: true });

    if (error) {
      res.status(500).json({
        error: `Gagal memuat daftar santri dari database: ${error.message}`,
      });
      return;
    }

    const options = (data ?? []).map((row) => ({
      id: Number(row.id),
      nomor_induk: String(row.nomor_induk),
      nama_santri: String(row.nama_santri),
      kelas: String(row.kelas),
      already_linked: Boolean(row.wali_user_id),
    }));

    res.json({ options });
  });

  // Cek ketersediaan username untuk pendaftaran mandiri Wali Santri (tanpa membocorkan data akun lain)
  router.post('/wali/validate-username', async (req: Request, res: Response) => {
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
      res.status(400).json({
        available: false,
        error:
          'Username wajib 3-50 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }

    const adminClient = createServerAdminClient();
    if (!adminClient) {
      // Tetap izinkan lanjut bila server bypass tidak tersedia; validasi akhir di trigger DB
      res.json({ available: true });
      return;
    }

    const { count, error } = await adminClient
      .from('profiles')
      .select('id', { head: true, count: 'exact' })
      .ilike('username', username);

    if (error) {
      res.json({ available: true });
      return;
    }

    res.json({
      available: (count ?? 0) === 0,
      error:
        (count ?? 0) > 0
          ? `Username "${username}" sudah digunakan. Silakan pilih username lain.`
          : undefined,
    });
  });

  // Pastikan akun Wali Santri yang baru mendaftar lewat Supabase Auth memiliki profil role = 'wali_santri'
  // Tidak pernah menetapkan role = 'admin' dari endpoint ini.
  router.post('/wali/ensure-profile', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi Supabase dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({
        error: 'Konfigurasi server Supabase belum lengkap untuk membuat profil wali.',
      });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({
        error: tokenCheck.error,
        technicalDetails: tokenCheck.technicalDetails,
      });
      return;
    }

    // Tolak jika belum ada Admin pertama (agar akun pendaftar mandiri tidak menyela bootstrap admin)
    const { count: adminCount, error: adminCountErr } = await adminClient
      .from('profiles')
      .select('id', { head: true, count: 'exact' })
      .eq('role', 'admin');

    if (adminCountErr) {
      const isBadKey = /invalid api key|jwt|unauthorized/i.test(
        adminCountErr.message
      );
      res.status(isBadKey ? 503 : 500).json({
        error: isBadKey
          ? `SUPABASE_SERVICE_ROLE_KEY tidak cocok dengan project ${extractSupabaseHost(env.url)}. Perbarui Secret SUPABASE_SERVICE_ROLE_KEY.`
          : `Gagal memeriksa status admin: ${adminCountErr.message}`,
      });
      return;
    }

    if ((adminCount ?? 0) === 0) {
      res.status(403).json({
        error:
          'Belum ada akun Admin terdaftar. Akun Wali Santri dapat dibuat setelah Admin pertama aktif.',
      });
      return;
    }

    const { data: existingProfile, error: exErr } = await adminClient
      .from('profiles')
      .select('*')
      .eq('id', tokenCheck.user.id)
      .maybeSingle();

    if (exErr) {
      res.status(500).json({ error: `Gagal membaca profil: ${exErr.message}` });
      return;
    }

    const namaInput = String(req.body?.nama_lengkap ?? '').trim();
    const usernameInput = String(req.body?.username ?? '').trim().toLowerCase();
    const noWaInput = req.body?.no_wa ? String(req.body.no_wa).trim() : null;
    const requestedSantriId =
      req.body?.santri_id ?? tokenCheck.user.user_metadata?.santri_id;

    if (existingProfile) {
      let resolvedProfile = existingProfile;
      // Jika trigger auth.users baru saja membuat profil default wali_santri, lengkapi nama/no_wa bila perlu (tanpa pernah mengubah role)
      if (
        existingProfile.role === 'wali_santri' &&
        (namaInput.length >= 2 || noWaInput)
      ) {
        const updateFields: Record<string, string | null> = {};
        if (namaInput.length >= 2) updateFields.nama_lengkap = namaInput;
        if (noWaInput) updateFields.no_wa = noWaInput;
        if (
          usernameInput &&
          /^[a-z0-9._-]{3,50}$/.test(usernameInput) &&
          usernameInput !== existingProfile.username
        ) {
          const { data: conflict } = await adminClient
            .from('profiles')
            .select('id')
            .ilike('username', usernameInput)
            .neq('id', existingProfile.id)
            .maybeSingle();
          if (!conflict) {
            updateFields.username = usernameInput;
          }
        }
        if (Object.keys(updateFields).length > 0) {
          const { data: patched } = await adminClient
            .from('profiles')
            .update(updateFields)
            .eq('id', existingProfile.id)
            .select('*')
            .single();
          if (patched) {
            resolvedProfile = patched;
          }
        }
      }

      const linkOutcome =
        resolvedProfile.role === 'wali_santri'
          ? await autoLinkSantriForWali(
              adminClient,
              String(resolvedProfile.id),
              requestedSantriId
            )
          : { linkedSantri: null, linkNotice: undefined };

      const { data: authMetaRes } = await adminClient.auth.admin.getUserById(
        tokenCheck.user.id
      );
      const hasPin = extractWaliPinMeta(
        (authMetaRes?.user?.app_metadata ?? {}) as Record<string, unknown>
      ).hasPin;

      res.json({
        user: {
          ...resolvedProfile,
          has_pin: resolvedProfile.role === 'wali_santri' ? hasPin : undefined,
        },
        hasPin,
        linkedSantri: linkOutcome.linkedSantri,
        linkNotice: linkOutcome.linkNotice,
      });
      return;
    }

    const email = tokenCheck.user.email ?? '';
    const fallbackUsername =
      (email.split('@')[0] || `wali_${tokenCheck.user.id.slice(0, 6)}`)
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '') || `wali_${tokenCheck.user.id.slice(0, 6)}`;

    let finalUsername =
      usernameInput && /^[a-z0-9._-]{3,50}$/.test(usernameInput)
        ? usernameInput
        : fallbackUsername;

    const { data: usernameTaken } = await adminClient
      .from('profiles')
      .select('id')
      .ilike('username', finalUsername)
      .maybeSingle();

    if (usernameTaken) {
      if (usernameInput) {
        res.status(409).json({
          error: `Username "${finalUsername}" sudah digunakan akun lain. Gunakan username berbeda.`,
        });
        return;
      }
      finalUsername = `${fallbackUsername}_${tokenCheck.user.id.slice(0, 4)}`;
    }

    const finalNama =
      namaInput.length >= 2 ? namaInput : finalUsername;

    const { data: insertedProfile, error: insErr } = await adminClient
      .from('profiles')
      .insert({
        id: tokenCheck.user.id,
        nama_lengkap: finalNama,
        username: finalUsername,
        email: email || buildSyntheticSipondokEmail(finalUsername),
        no_wa: noWaInput,
        role: 'wali_santri',
        jabatan: 'Wali Santri',
      })
      .select('*')
      .single();

    if (insErr || !insertedProfile) {
      res.status(500).json({
        error: insErr?.message ?? 'Gagal menyimpan profil Wali Santri.',
      });
      return;
    }

    const linkOutcome = await autoLinkSantriForWali(
      adminClient,
      String(insertedProfile.id),
      requestedSantriId
    );

    const { data: newAuthMetaRes } = await adminClient.auth.admin.getUserById(
      tokenCheck.user.id
    );
    const newHasPin = extractWaliPinMeta(
      (newAuthMetaRes?.user?.app_metadata ?? {}) as Record<string, unknown>
    ).hasPin;

    res.status(201).json({
      user: {
        ...insertedProfile,
        has_pin: newHasPin,
      },
      hasPin: newHasPin,
      linkedSantri: linkOutcome.linkedSantri,
      linkNotice: linkOutcome.linkNotice,
    });
  });

  // Daftar pengajuan penautan santri milik Wali Santri yang sedang login
  router.get('/wali/link-requests', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient) {
      res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const { data, error } = await adminClient
      .from('pengajuan_wali_santri')
      .select(
        '*, santri:santri(id, nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali, wali_user_id)'
      )
      .eq('wali_user_id', tokenCheck.user.id)
      .order('created_at', { ascending: false });

    if (error) {
      res.status(500).json({
        error: `Gagal memuat status pengajuan santri: ${error.message}`,
      });
      return;
    }

    // Jangan pernah membocorkan nama/detail santri jika pengajuan belum berstatus 'disetujui'
    const sanitized = (data ?? []).map((row) => ({
      ...row,
      santri: row.status === 'disetujui' ? row.santri : null,
    }));

    res.json({ requests: sanitized });
  });

  // Pengajuan / verifikasi penautan akun Wali Santri dengan data santri (wajib kode verifikasi pondok atau persetujuan Admin)
  router.post('/wali/link-request', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const { data: callerProfile, error: profErr } = await adminClient
      .from('profiles')
      .select('id, role, nama_lengkap, no_wa')
      .eq('id', tokenCheck.user.id)
      .maybeSingle();

    if (profErr || !callerProfile) {
      res.status(403).json({
        error: 'Profil akun Anda belum tersedia di tabel profiles.',
      });
      return;
    }

    if (callerProfile.role !== 'wali_santri') {
      res.status(403).json({
        error: 'Fitur penautan santri mandiri khusus untuk akun Wali Santri.',
      });
      return;
    }

    const nomorInduk = String(req.body?.nomor_induk ?? '').trim();
    const kodeVerifikasi = String(req.body?.kode_verifikasi ?? '').trim();
    const catatanWali = req.body?.catatan_wali
      ? String(req.body.catatan_wali).trim().slice(0, 300)
      : null;

    if (nomorInduk.length < 2) {
      res.status(400).json({ error: 'Nomor Induk Santri wajib diisi.' });
      return;
    }

    const { data: santriRow, error: santriErr } = await adminClient
      .from('santri')
      .select('id, nomor_induk, wali_user_id, kode_verifikasi')
      .ilike('nomor_induk', nomorInduk)
      .maybeSingle();

    if (santriErr) {
      res.status(500).json({
        error: `Gagal memeriksa data santri: ${santriErr.message}`,
      });
      return;
    }

    if (!santriRow) {
      res.status(404).json({
        error:
          'Nomor Induk Santri tidak ditemukan di database pondok. Periksa kembali nomor induk putra Anda atau hubungi Staf Administrasi.',
      });
      return;
    }

    if (santriRow.wali_user_id === callerProfile.id) {
      res.status(409).json({
        error: 'Santri dengan Nomor Induk tersebut sudah terhubung dengan akun Anda.',
      });
      return;
    }

    const { data: existingActive } = await adminClient
      .from('pengajuan_wali_santri')
      .select('id, status')
      .eq('wali_user_id', callerProfile.id)
      .eq('santri_id', santriRow.id)
      .in('status', ['menunggu', 'disetujui'])
      .maybeSingle();

    if (existingActive) {
      res.status(409).json({
        error:
          existingActive.status === 'menunggu'
            ? 'Pengajuan penautan untuk santri ini sudah dikirim dan sedang menunggu persetujuan Admin.'
            : 'Penautan untuk santri ini sudah disetujui.',
      });
      return;
    }

    // Jika wali memasukkan kode verifikasi pondok -> wajib cocok persis secara timing-safe
    if (kodeVerifikasi.length > 0) {
      const codeMatched = timingSafeCodeMatch(
        kodeVerifikasi,
        santriRow.kode_verifikasi as string | null | undefined
      );

      if (!codeMatched) {
        res.status(400).json({
          error:
            'Kode verifikasi pondok tidak cocok untuk Nomor Induk tersebut. Periksa kode dari Admin pondok atau kosongkan kode untuk mengirim pengajuan persetujuan Admin.',
        });
        return;
      }

      // Kode cocok dan santri belum terhubung ke akun wali lain -> langsung tautkan secara aman
      if (!santriRow.wali_user_id) {
        const { data: claimedSantri, error: claimErr } = await adminClient
          .from('santri')
          .update({ wali_user_id: callerProfile.id })
          .eq('id', santriRow.id)
          .is('wali_user_id', null)
          .select('id, nomor_induk, nama_santri, kelas')
          .maybeSingle();

        if (!claimErr && claimedSantri) {
          const nowIso = new Date().toISOString();
          const { data: approvedReq, error: reqErr } = await adminClient
            .from('pengajuan_wali_santri')
            .insert({
              wali_user_id: callerProfile.id,
              santri_id: santriRow.id,
              nomor_induk_input: santriRow.nomor_induk,
              metode_verifikasi: 'kode_verifikasi',
              kode_terverifikasi: true,
              status: 'disetujui',
              catatan_wali: catatanWali,
              catatan_admin: 'Terverifikasi otomatis menggunakan Kode Verifikasi Pondok.',
              diproses_pada: nowIso,
            })
            .select('*')
            .single();

          if (reqErr) {
            res.status(500).json({ error: reqErr.message });
            return;
          }

          res.status(200).json({
            status: 'disetujui',
            linked: true,
            request: { ...approvedReq, santri: claimedSantri },
            message: `Verifikasi berhasil! Data santri ${claimedSantri.nama_santri} (${claimedSantri.nomor_induk}) kini terhubung ke akun Anda.`,
          });
          return;
        }
      }

      // Jika kode cocok namun santri sudah tertaut ke akun wali lain -> tetap wajib persetujuan Admin
      const { data: pendingConflictReq, error: pendErr } = await adminClient
        .from('pengajuan_wali_santri')
        .insert({
          wali_user_id: callerProfile.id,
          santri_id: santriRow.id,
          nomor_induk_input: santriRow.nomor_induk,
          metode_verifikasi: 'kode_verifikasi',
          kode_terverifikasi: true,
          status: 'menunggu',
          catatan_wali: catatanWali,
        })
        .select('*')
        .single();

      if (pendErr) {
        res.status(500).json({ error: pendErr.message });
        return;
      }

      res.status(202).json({
        status: 'menunggu',
        linked: false,
        request: { ...pendingConflictReq, santri: null },
        message:
          'Kode verifikasi cocok, namun santri ini sebelumnya sudah terhubung dengan akun lain. Pengajuan disimpan dan menunggu persetujuan Admin.',
      });
      return;
    }

    // Jika tidak memasukkan kode verifikasi -> TIDAK BOLEH langsung menautkan; wajib simpan pengajuan 'menunggu'
    const { data: pendingReq, error: insReqErr } = await adminClient
      .from('pengajuan_wali_santri')
      .insert({
        wali_user_id: callerProfile.id,
        santri_id: santriRow.id,
        nomor_induk_input: santriRow.nomor_induk,
        metode_verifikasi: 'persetujuan_admin',
        kode_terverifikasi: false,
        status: 'menunggu',
        catatan_wali: catatanWali,
      })
      .select('*')
      .single();

    if (insReqErr || !pendingReq) {
      res.status(500).json({
        error: insReqErr?.message ?? 'Gagal mengirim pengajuan penautan santri.',
      });
      return;
    }

    res.status(201).json({
      status: 'menunggu',
      linked: false,
      request: { ...pendingReq, santri: null },
      message:
        'Pengajuan penautan santri telah disimpan dan sedang menunggu persetujuan Admin pondok.',
    });
  });

  // Admin: buat / perbarui kode verifikasi pondok untuk 1 santri
  router.post(
    '/admin/santri/:id/verification-code',
    async (req: Request, res: Response) => {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'Token autentikasi Admin dibutuhkan.' });
        return;
      }

      const env = getServerSupabaseEnv();
      const adminClient = createServerAdminClient();
      const anonClient = createServerAnonClient();
      if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
        res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
        return;
      }

      const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
      if (!tokenCheck.ok) {
        res.status(tokenCheck.status).json({ error: tokenCheck.error });
        return;
      }

      const { data: callerProfile } = await adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', tokenCheck.user.id)
        .maybeSingle();

      if (callerProfile?.role !== 'admin') {
        res.status(403).json({
          error: 'Akses ditolak: hanya Admin yang dapat menerbitkan kode verifikasi santri.',
        });
        return;
      }

      const santriId = Number(req.params.id);
      if (!Number.isInteger(santriId) || santriId <= 0) {
        res.status(400).json({ error: 'ID santri tidak valid.' });
        return;
      }

      const nextCode = generatePondokVerificationCode();
      const nowIso = new Date().toISOString();

      const { data: updatedSantri, error: upErr } = await adminClient
        .from('santri')
        .update({
          kode_verifikasi: nextCode,
          kode_verifikasi_dibuat_pada: nowIso,
        })
        .eq('id', santriId)
        .select('id, nomor_induk, nama_santri, kode_verifikasi, kode_verifikasi_dibuat_pada')
        .single();

      if (upErr || !updatedSantri) {
        res.status(500).json({
          error: upErr?.message ?? 'Gagal memperbarui kode verifikasi santri.',
        });
        return;
      }

      res.json(updatedSantri);
    }
  );

  // Admin: daftar permintaan hubungan wali-santri
  router.get('/admin/wali-requests', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi Admin dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('id, role')
      .eq('id', tokenCheck.user.id)
      .maybeSingle();

    if (callerProfile?.role !== 'admin') {
      res.status(403).json({
        error: 'Akses ditolak: hanya Admin yang dapat melihat daftar pengajuan wali.',
      });
      return;
    }

    const { data, error } = await adminClient
      .from('pengajuan_wali_santri')
      .select(
        '*, wali:profiles!pengajuan_wali_santri_wali_user_id_fkey(id, nama_lengkap, username, email, no_wa), santri:santri(id, nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali, wali_user_id)'
      )
      .order('created_at', { ascending: false });

    if (error) {
      res.status(500).json({
        error: `Gagal memuat daftar pengajuan wali-santri: ${error.message}`,
      });
      return;
    }

    const sorted = [...(data ?? [])].sort((a, b) => {
      if (a.status === 'menunggu' && b.status !== 'menunggu') return -1;
      if (a.status !== 'menunggu' && b.status === 'menunggu') return 1;
      return String(b.created_at).localeCompare(String(a.created_at));
    });

    res.json({ requests: sorted });
  });

  // Admin: setujui atau tolak permintaan hubungan wali-santri
  router.post(
    '/admin/wali-requests/:id/decision',
    async (req: Request, res: Response) => {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'Token autentikasi Admin dibutuhkan.' });
        return;
      }

      const env = getServerSupabaseEnv();
      const adminClient = createServerAdminClient();
      const anonClient = createServerAnonClient();
      if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
        res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
        return;
      }

      const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
      if (!tokenCheck.ok) {
        res.status(tokenCheck.status).json({ error: tokenCheck.error });
        return;
      }

      const { data: callerProfile } = await adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', tokenCheck.user.id)
        .maybeSingle();

      if (callerProfile?.role !== 'admin') {
        res.status(403).json({
          error: 'Akses ditolak: hanya Admin yang dapat memproses pengajuan wali.',
        });
        return;
      }

      const requestId = Number(req.params.id);
      const decision =
        req.body?.decision === 'disetujui'
          ? 'disetujui'
          : req.body?.decision === 'ditolak'
            ? 'ditolak'
            : null;
      const catatanAdmin = req.body?.catatan_admin
        ? String(req.body.catatan_admin).trim().slice(0, 300)
        : null;

      if (!Number.isInteger(requestId) || requestId <= 0 || !decision) {
        res.status(400).json({ error: 'ID pengajuan atau keputusan tidak valid.' });
        return;
      }

      const { data: reqRow, error: fetchErr } = await adminClient
        .from('pengajuan_wali_santri')
        .select('*')
        .eq('id', requestId)
        .maybeSingle();

      if (fetchErr || !reqRow) {
        res.status(404).json({ error: 'Data pengajuan penautan tidak ditemukan.' });
        return;
      }

      if (reqRow.status !== 'menunggu') {
        res.status(409).json({
          error: `Pengajuan ini sudah berstatus "${reqRow.status}" dan tidak dapat diproses ulang.`,
        });
        return;
      }

      const nowIso = new Date().toISOString();

      if (decision === 'disetujui') {
        if (!reqRow.santri_id) {
          res.status(400).json({
            error: 'Santri tujuan tidak ditemukan pada pengajuan ini.',
          });
          return;
        }

        const { error: linkErr } = await adminClient
          .from('santri')
          .update({ wali_user_id: reqRow.wali_user_id })
          .eq('id', reqRow.santri_id);

        if (linkErr) {
          res.status(500).json({
            error: `Gagal menautkan akun wali ke data santri: ${linkErr.message}`,
          });
          return;
        }
      }

      const { data: updatedReq, error: upReqErr } = await adminClient
        .from('pengajuan_wali_santri')
        .update({
          status: decision,
          catatan_admin:
            catatanAdmin ??
            (decision === 'disetujui'
              ? 'Disetujui oleh Staf Administrasi Pondok.'
              : 'Ditolak oleh Staf Administrasi Pondok.'),
          diproses_oleh: callerProfile.id,
          diproses_pada: nowIso,
        })
        .eq('id', requestId)
        .select(
          '*, wali:profiles!pengajuan_wali_santri_wali_user_id_fkey(id, nama_lengkap, username, email, no_wa), santri:santri(id, nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali, wali_user_id)'
        )
        .single();

      if (upReqErr || !updatedReq) {
        res.status(500).json({
          error: upReqErr?.message ?? 'Gagal memperbarui status pengajuan.',
        });
        return;
      }

      res.json({ request: updatedReq });
    }
  );

  // Cek status PIN Login Wali Santri yang sedang login
  router.get('/wali/pin-status', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token sesi diperlukan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({
        error: 'Layanan pemeriksaan PIN membutuhkan konfigurasi Supabase server yang aktif.',
      });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const [{ data: profile }, { data: authRes, error: authErr }, { count: linkedCount }] =
      await Promise.all([
        adminClient
          .from('profiles')
          .select('role, no_wa')
          .eq('id', tokenCheck.user.id)
          .maybeSingle(),
        adminClient.auth.admin.getUserById(tokenCheck.user.id),
        adminClient
          .from('santri')
          .select('id', { head: true, count: 'exact' })
          .eq('wali_user_id', tokenCheck.user.id),
      ]);

    if (authErr || !authRes?.user) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }

    const role = (profile?.role as string | undefined) ?? 'wali_santri';
    const meta = extractWaliPinMeta(
      (authRes.user.app_metadata ?? {}) as Record<string, unknown>
    );

    res.json({
      role,
      hasPin: role === 'wali_santri' ? meta.hasPin : true,
      linkedCount: linkedCount ?? 0,
      hasNoWa: Boolean(profile?.no_wa && String(profile.no_wa).trim()),
    });
  });

  // Lengkapi onboarding Wali Santri setelah login Google pertama kali:
  // isi data pribadi wali + pilih anak berdasarkan kelas + buat PIN 6 angka
  router.post('/wali/complete-onboarding', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi diperlukan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({
        error: 'Layanan aktivasi akun Wali membutuhkan konfigurasi Supabase server yang aktif.',
      });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const [{ data: profile }, { data: authRes, error: authErr }, { count: existingLinkedCount }] =
      await Promise.all([
        adminClient
          .from('profiles')
          .select('*')
          .eq('id', tokenCheck.user.id)
          .maybeSingle(),
        adminClient.auth.admin.getUserById(tokenCheck.user.id),
        adminClient
          .from('santri')
          .select('id', { head: true, count: 'exact' })
          .eq('wali_user_id', tokenCheck.user.id),
      ]);

    if (authErr || !authRes?.user || !profile) {
      res.status(404).json({ error: 'Profil Wali Santri belum ditemukan.' });
      return;
    }
    if (profile.role !== 'wali_santri') {
      res.status(403).json({
        error: 'Proses aktivasi anak & PIN hanya berlaku untuk akun Wali Santri.',
      });
      return;
    }

    const namaLengkap = String(req.body?.nama_lengkap ?? '').trim();
    const rawRequestedUsername = String(req.body?.username ?? '')
      .trim()
      .toLowerCase();
    const existingUsername =
      typeof profile.username === 'string'
        ? profile.username.trim().toLowerCase()
        : '';
    const noWa = String(req.body?.no_wa ?? '').trim();
    const emailInput = req.body?.email
      ? String(req.body.email).trim().toLowerCase()
      : null;
    const rawSantriId = req.body?.santri_id;
    const santriId =
      rawSantriId !== undefined && rawSantriId !== null && rawSantriId !== ''
        ? Number(rawSantriId)
        : null;
    const pin = String(req.body?.pin ?? '').trim();
    const confirmPin = String(req.body?.confirmPin ?? pin).trim();

    if (namaLengkap.length < 2) {
      res.status(400).json({ error: 'Nama lengkap wali wajib diisi (minimal 2 karakter).' });
      return;
    }
    if (
      rawRequestedUsername &&
      !/^[a-z0-9._-]{3,50}$/.test(rawRequestedUsername)
    ) {
      res.status(400).json({
        error:
          'Username wajib 3-50 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }
    const waDigits = noWa.replace(/\D/g, '');
    if (waDigits.length < 9 || waDigits.length > 16) {
      res.status(400).json({
        error: 'Masukkan nomor WhatsApp aktif yang valid (9-16 digit angka).',
      });
      return;
    }
    if (emailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) {
      res.status(400).json({ error: 'Format alamat email tidak valid.' });
      return;
    }

    const currentAppMeta = (authRes.user.app_metadata ?? {}) as Record<
      string,
      unknown
    >;
    const pinMeta = extractWaliPinMeta(currentAppMeta);

    if (!pinMeta.hasPin || pin) {
      if (!isValidSixDigitPin(pin)) {
        res.status(400).json({
          error: 'PIN keamanan harus berupa tepat 6 digit angka (0–9).',
        });
        return;
      }
      if (pin !== confirmPin) {
        res.status(400).json({ error: 'Konfirmasi PIN tidak cocok.' });
        return;
      }
      const pinUniqueCheck = await ensurePinIsUniqueForWali(
        adminClient,
        env.serviceRoleKey,
        pin,
        tokenCheck.user.id
      );
      if (!pinUniqueCheck.unique) {
        res.status(409).json({ error: pinUniqueCheck.error });
        return;
      }
    }

    let usernameInput = rawRequestedUsername || existingUsername;
    if (usernameInput && /^[a-z0-9._-]{3,50}$/.test(usernameInput)) {
      const { data: usernameConflict } = await adminClient
        .from('profiles')
        .select('id')
        .ilike('username', usernameInput)
        .neq('id', tokenCheck.user.id)
        .maybeSingle();

      if (usernameConflict) {
        if (rawRequestedUsername) {
          res.status(409).json({
            error: `Username "${usernameInput}" sudah dipakai akun lain. Silakan pilih username berbeda.`,
          });
          return;
        }
        usernameInput = await generateUniqueWaliUsername(
          adminClient,
          namaLengkap,
          tokenCheck.user.id
        );
      }
    } else {
      usernameInput = await generateUniqueWaliUsername(
        adminClient,
        namaLengkap,
        tokenCheck.user.id
      );
    }

    const hasLinkedAlready = (existingLinkedCount ?? 0) > 0;
    if (!hasLinkedAlready && (!santriId || !Number.isInteger(santriId) || santriId <= 0)) {
      res.status(400).json({
        error: 'Silakan pilih kelas dan nama putra Anda terlebih dahulu.',
      });
      return;
    }

    let linkedSantri: {
      id: number;
      nomor_induk: string;
      nama_santri: string;
      kelas: string;
    } | null = null;

    if (santriId && Number.isInteger(santriId) && santriId > 0) {
      const { data: santriRow, error: santriErr } = await adminClient
        .from('santri')
        .select('id, nomor_induk, nama_santri, kelas, wali_user_id, status_aktif')
        .eq('id', santriId)
        .maybeSingle();

      if (santriErr || !santriRow) {
        res.status(404).json({ error: 'Data santri yang dipilih tidak ditemukan.' });
        return;
      }
      if (santriRow.status_aktif !== 'aktif') {
        res.status(400).json({
          error: 'Santri yang dipilih berstatus tidak aktif.',
        });
        return;
      }
      if (santriRow.wali_user_id && santriRow.wali_user_id !== tokenCheck.user.id) {
        res.status(409).json({
          error: `Santri ${santriRow.nama_santri} (${santriRow.nomor_induk}) sudah terhubung ke akun wali lain. Pilih nama putra Anda atau hubungi Staf Administrasi.`,
        });
        return;
      }

      const outcome = await autoLinkSantriForWali(
        adminClient,
        tokenCheck.user.id,
        santriId
      );
      if (!outcome.linkedSantri) {
        res.status(409).json({
          error:
            outcome.linkNotice ??
            'Gagal menautkan santri ke akun wali. Silakan coba lagi.',
        });
        return;
      }
      linkedSantri = outcome.linkedSantri;
    }

    const profileUpdates: Record<string, string | null> = {
      nama_lengkap: namaLengkap,
      username: usernameInput,
      no_wa: noWa,
    };
    if (emailInput) {
      profileUpdates.email = emailInput;
    }

    const { data: updatedProfile, error: upProfErr } = await adminClient
      .from('profiles')
      .update(profileUpdates)
      .eq('id', tokenCheck.user.id)
      .select('*')
      .single();

    if (upProfErr || !updatedProfile) {
      res.status(500).json({
        error: upProfErr?.message ?? 'Gagal menyimpan data profil Wali Santri.',
      });
      return;
    }

    const nextAppMeta: Record<string, unknown> = {
      ...currentAppMeta,
      wali_onboarding_completed: true,
    };
    if (pin) {
      nextAppMeta.wali_pin_hash = hashWaliPin(pin);
      nextAppMeta.wali_pin_lookup = computePinLookupDigest(
        pin,
        env.serviceRoleKey
      );
      nextAppMeta.wali_pin_set_at = new Date().toISOString();
      nextAppMeta.wali_pin_failed_attempts = 0;
      nextAppMeta.wali_pin_locked_until = null;
    }

    const { error: metaErr } = await adminClient.auth.admin.updateUserById(
      tokenCheck.user.id,
      {
        app_metadata: nextAppMeta,
        user_metadata: {
          ...(authRes.user.user_metadata ?? {}),
          nama_lengkap: namaLengkap,
          username: usernameInput,
          no_wa: noWa,
        },
      }
    );

    if (metaErr) {
      res.status(500).json({
        error: `Gagal menyimpan PIN keamanan akun: ${metaErr.message}`,
      });
      return;
    }

    res.json({
      ok: true,
      hasPin: true,
      user: {
        ...updatedProfile,
        has_pin: true,
      },
      linkedSantri,
    });
  });

  // Pendaftaran mandiri Wali Santri tanpa password (langsung memilih kelas/anak + PIN 6 angka seperti mobile banking)
  router.post('/wali/register-pin', async (req: Request, res: Response) => {
    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({
        error: 'Layanan pendaftaran PIN Wali membutuhkan konfigurasi Supabase server yang aktif.',
      });
      return;
    }

    const needsAdmin = await isFirstAdminSetupNeeded(adminClient);
    if (needsAdmin) {
      res.status(403).json({
        error: 'Belum ada Admin Pondok aktif. Pendaftaran Wali dibuka setelah Admin pertama siap.',
      });
      return;
    }

    const namaLengkap = String(req.body?.nama_lengkap ?? '').trim();
    const requestedUsername = String(req.body?.username ?? '')
      .trim()
      .toLowerCase();
    const emailInput = String(req.body?.email ?? '').trim().toLowerCase();
    const noWa = String(req.body?.no_wa ?? '').trim();
    const santriId = Number(req.body?.santri_id);
    const pin = String(req.body?.pin ?? '').trim();
    const confirmPin = String(req.body?.confirmPin ?? pin).trim();

    if (namaLengkap.length < 2) {
      res.status(400).json({ error: 'Nama lengkap wali wajib diisi (minimal 2 karakter).' });
      return;
    }
    if (requestedUsername && !/^[a-z0-9._-]{3,50}$/.test(requestedUsername)) {
      res.status(400).json({
        error:
          'Username wajib 3-50 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }
    if (emailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) {
      res.status(400).json({ error: 'Format alamat email tidak valid.' });
      return;
    }
    const waDigits = noWa.replace(/\D/g, '');
    if (waDigits.length < 9 || waDigits.length > 16) {
      res.status(400).json({
        error: 'Nomor WhatsApp aktif wajib diisi (9-16 digit angka).',
      });
      return;
    }
    if (!Number.isInteger(santriId) || santriId <= 0) {
      res.status(400).json({
        error: 'Pilih kelas dan nama putra Anda terlebih dahulu.',
      });
      return;
    }
    if (!isValidSixDigitPin(pin)) {
      res.status(400).json({
        error: 'PIN keamanan harus berupa tepat 6 digit angka (0–9).',
      });
      return;
    }
    if (pin !== confirmPin) {
      res.status(400).json({ error: 'Konfirmasi PIN tidak cocok.' });
      return;
    }

    const pinUniqueCheck = await ensurePinIsUniqueForWali(
      adminClient,
      env.serviceRoleKey,
      pin
    );
    if (!pinUniqueCheck.unique) {
      res.status(409).json({ error: pinUniqueCheck.error });
      return;
    }

    const { data: santriRow, error: santriErr } = await adminClient
      .from('santri')
      .select('id, nomor_induk, nama_santri, kelas, wali_user_id, status_aktif')
      .eq('id', santriId)
      .maybeSingle();

    if (santriErr || !santriRow || santriRow.status_aktif !== 'aktif') {
      res.status(404).json({ error: 'Data santri aktif tidak ditemukan.' });
      return;
    }
    if (santriRow.wali_user_id) {
      res.status(409).json({
        error: `Santri ${santriRow.nama_santri} (${santriRow.nomor_induk}) sudah terhubung ke akun wali lain.`,
      });
      return;
    }

    let username = requestedUsername;
    if (username) {
      const { data: existingUsername } = await adminClient
        .from('profiles')
        .select('id')
        .ilike('username', username)
        .maybeSingle();
      if (existingUsername) {
        res.status(409).json({
          error: `Username "${username}" sudah dipakai. Silakan gunakan username lain.`,
        });
        return;
      }
    } else {
      username = await generateUniqueWaliUsername(adminClient, namaLengkap);
    }

    const finalEmail = emailInput || buildSyntheticSipondokEmail(username);
    if (emailInput) {
      const { data: existingEmail } = await adminClient
        .from('profiles')
        .select('id')
        .ilike('email', finalEmail)
        .maybeSingle();
      if (existingEmail) {
        res.status(409).json({
          error: `Email "${finalEmail}" sudah terdaftar. Silakan masuk menggunakan Google atau PIN Login Anda.`,
        });
        return;
      }
    }

    const { data: createdAuth, error: createErr } =
      await adminClient.auth.admin.createUser({
        email: finalEmail,
        password: crypto.randomBytes(32).toString('hex'),
        email_confirm: true,
        user_metadata: {
          nama_lengkap: namaLengkap,
          username,
          no_wa: noWa,
        },
        app_metadata: {
          wali_pin_hash: hashWaliPin(pin),
          wali_pin_lookup: computePinLookupDigest(pin, env.serviceRoleKey),
          wali_pin_set_at: new Date().toISOString(),
          wali_pin_failed_attempts: 0,
          wali_pin_locked_until: null,
          wali_onboarding_completed: true,
        },
      });

    if (createErr || !createdAuth.user) {
      const msg = createErr?.message ?? 'Gagal mendaftarkan akun Wali Santri.';
      res.status(/already|registered|exists/i.test(msg) ? 409 : 400).json({
        error: /already|registered|exists/i.test(msg)
          ? `Email "${finalEmail}" sudah terdaftar di sistem. Silakan masuk menggunakan Google atau PIN Login Anda.`
          : msg,
      });
      return;
    }

    const { data: insertedProfile, error: profErr } = await adminClient
      .from('profiles')
      .upsert(
        {
          id: createdAuth.user.id,
          nama_lengkap: namaLengkap,
          username,
          email: finalEmail,
          no_wa: noWa,
          role: 'wali_santri',
          jabatan: 'Wali Santri',
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (profErr || !insertedProfile) {
      res.status(500).json({
        error: profErr?.message ?? 'Gagal menyimpan profil Wali Santri.',
      });
      return;
    }

    const linkOutcome = await autoLinkSantriForWali(
      adminClient,
      String(insertedProfile.id),
      santriId
    );

    const { data: linkData, error: linkErr } =
      await adminClient.auth.admin.generateLink({
        type: 'magiclink',
        email: finalEmail,
      });
    const hashedToken = linkData?.properties?.hashed_token;
    if (linkErr || !hashedToken) {
      res.status(500).json({
        error: linkErr?.message ?? 'Akun dibuat, gagal menerbitkan sesi login PIN.',
      });
      return;
    }

    const { data: otpData, error: otpErr } = await anonClient.auth.verifyOtp({
      type: 'magiclink',
      token_hash: hashedToken,
    });

    if (otpErr || !otpData.session) {
      res.status(500).json({
        error: otpErr?.message ?? 'Gagal memverifikasi sesi login awal.',
      });
      return;
    }

    res.status(201).json({
      session: {
        access_token: otpData.session.access_token,
        refresh_token: otpData.session.refresh_token,
      },
      user: {
        ...insertedProfile,
        has_pin: true,
      },
      hasPin: true,
      linkedSantri: linkOutcome.linkedSantri,
    });
  });

  // Buat, ubah, atau reset PIN 6 angka milik Wali Santri (tersimpan sebagai hash scrypt di app_metadata)
  router.post('/wali/set-pin', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi diperlukan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({
        error: 'Layanan pengaturan PIN membutuhkan konfigurasi Supabase server yang aktif.',
      });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const pin = String(req.body?.pin ?? '').trim();
    const confirmPin = String(req.body?.confirmPin ?? pin).trim();
    const currentPin = String(req.body?.currentPin ?? '').trim();
    const mode = String(req.body?.mode ?? 'initial') as
      | 'initial'
      | 'change'
      | 'reset_verified';

    if (!isValidSixDigitPin(pin)) {
      res.status(400).json({ error: 'PIN harus berupa tepat 6 digit angka (0–9).' });
      return;
    }
    if (pin !== confirmPin) {
      res.status(400).json({ error: 'Konfirmasi PIN tidak cocok dengan PIN baru.' });
      return;
    }

    const [{ data: profile }, { data: authRes, error: authErr }] =
      await Promise.all([
        adminClient
          .from('profiles')
          .select('id, role')
          .eq('id', tokenCheck.user.id)
          .maybeSingle(),
        adminClient.auth.admin.getUserById(tokenCheck.user.id),
      ]);

    if (authErr || !authRes?.user || !profile) {
      res.status(404).json({ error: 'Profil Wali Santri belum lengkap.' });
      return;
    }
    if (profile.role !== 'wali_santri') {
      res.status(403).json({
        error: 'Pengaturan PIN login hanya berlaku untuk akun Wali Santri.',
      });
      return;
    }

    const currentAppMeta = (authRes.user.app_metadata ?? {}) as Record<
      string,
      unknown
    >;
    const pinMeta = extractWaliPinMeta(currentAppMeta);

    if (pinMeta.hasPin) {
      if (mode === 'change') {
        if (!verifyWaliPinHash(currentPin, pinMeta.pinHash)) {
          res.status(401).json({
            error: 'PIN saat ini tidak sesuai.',
          });
          return;
        }
      } else if (mode === 'reset_verified') {
        const claims = inspectAccessTokenClaims(token);
        const tokenAgeMs = claims.iatMs ? Date.now() - claims.iatMs : Infinity;
        if (tokenAgeMs > 15 * 60 * 1000) {
          res.status(401).json({
            error:
              'Sesi verifikasi sudah melebihi 15 menit. Silakan verifikasi ulang lewat Google atau Password untuk mengatur PIN baru.',
          });
          return;
        }
      } else {
        res.status(409).json({
          error: 'PIN akun ini sudah aktif. Gunakan fitur Ubah PIN atau Lupa PIN.',
        });
        return;
      }
    }

    const pinUniqueCheck = await ensurePinIsUniqueForWali(
      adminClient,
      env.serviceRoleKey,
      pin,
      tokenCheck.user.id
    );
    if (!pinUniqueCheck.unique) {
      res.status(409).json({ error: pinUniqueCheck.error });
      return;
    }

    const { error: upErr } = await adminClient.auth.admin.updateUserById(
      tokenCheck.user.id,
      {
        app_metadata: {
          ...currentAppMeta,
          wali_pin_hash: hashWaliPin(pin),
          wali_pin_lookup: computePinLookupDigest(pin, env.serviceRoleKey),
          wali_pin_set_at: new Date().toISOString(),
          wali_pin_failed_attempts: 0,
          wali_pin_locked_until: null,
        },
      }
    );

    if (upErr) {
      res.status(500).json({ error: `Gagal menyimpan PIN: ${upErr.message}` });
      return;
    }

    res.json({ ok: true, hasPin: true });
  });

  // Login langsung Wali Santri menggunakan PIN 6 angka (tanpa perlu username/password; identifier opsional untuk kompatibilitas)
  router.post('/wali/login-pin', async (req: Request, res: Response) => {
    const clientIp = getClientIp(req);
    const now = Date.now();
    const ipRate = pinLoginIpFailures.get(clientIp);
    if (ipRate?.lockedUntilMs && ipRate.lockedUntilMs > now) {
      const waitMinutes = Math.max(
        1,
        Math.ceil((ipRate.lockedUntilMs - now) / 60000)
      );
      res.status(429).json({
        error: `Terlalu banyak percobaan PIN salah. Silakan coba lagi dalam ${waitMinutes} menit atau gunakan Lupa PIN.`,
      });
      return;
    }

    const rawIdentifier = String(
      req.body?.identifier ?? req.body?.username ?? ''
    ).trim();
    const pin = String(req.body?.pin ?? '').trim();

    if (!isValidSixDigitPin(pin)) {
      res.status(400).json({
        error: 'Masukkan PIN Login berupa tepat 6 digit angka (0–9).',
      });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({
        error: 'Layanan login PIN membutuhkan konfigurasi Supabase server yang aktif.',
      });
      return;
    }

    let targetProfile: Record<string, unknown> | null = null;
    let authUser: MatchedAuthUser | null = null;

    if (rawIdentifier) {
      const cleanIdentifier = rawIdentifier.startsWith('@')
        ? rawIdentifier.slice(1).trim()
        : rawIdentifier;

      if (cleanIdentifier.includes('@')) {
        const { data } = await adminClient
          .from('profiles')
          .select('*')
          .ilike('email', cleanIdentifier)
          .maybeSingle();
        targetProfile = (data as Record<string, unknown> | null) ?? null;
      } else {
        const { data: byUsername } = await adminClient
          .from('profiles')
          .select('*')
          .ilike('username', cleanIdentifier)
          .maybeSingle();
        if (byUsername) {
          targetProfile = byUsername as Record<string, unknown>;
        } else {
          const { data: santriMatch } = await adminClient
            .from('santri')
            .select('wali_user_id')
            .ilike('nomor_induk', cleanIdentifier)
            .maybeSingle();
          if (santriMatch?.wali_user_id) {
            const { data: byWaliId } = await adminClient
              .from('profiles')
              .select('*')
              .eq('id', santriMatch.wali_user_id)
              .maybeSingle();
            targetProfile = (byWaliId as Record<string, unknown> | null) ?? null;
          }
        }
      }

      if (!targetProfile || targetProfile.role !== 'wali_santri') {
        const ipRes = recordPinIpFailure(clientIp, now);
        res.status(ipRes.locked ? 429 : 401).json({
          error: ipRes.locked
            ? 'Terlalu banyak percobaan PIN salah. Login PIN dikunci sementara selama 5 menit; silakan gunakan menu Lupa PIN.'
            : 'Akun Wali Santri atau PIN tidak cocok.',
        });
        return;
      }

      const { data: authRes, error: authErr } =
        await adminClient.auth.admin.getUserById(String(targetProfile.id));
      if (!authErr && authRes?.user) {
        authUser = {
          id: authRes.user.id,
          email: authRes.user.email,
          app_metadata: (authRes.user.app_metadata ?? {}) as Record<string, unknown>,
          user_metadata: (authRes.user.user_metadata ?? {}) as Record<
            string,
            unknown
          >,
        };
      }
    } else {
      const matchedUsers = await findWaliUsersByPin(
        adminClient,
        env.serviceRoleKey,
        pin
      );

      if (matchedUsers.length === 0) {
        const ipRes = recordPinIpFailure(clientIp, now);
        res.status(ipRes.locked ? 429 : 401).json({
          error: ipRes.locked
            ? 'Terlalu banyak percobaan PIN salah. Login PIN dikunci sementara 5 menit; silakan gunakan Lupa PIN melalui Google.'
            : `PIN 6 angka tidak ditemukan atau salah. Sisa percobaan sebelum kunci sementara: ${ipRes.remainingAttempts} kali.`,
        });
        return;
      }

      if (matchedUsers.length > 1) {
        res.status(409).json({
          error:
            'Terdapat lebih dari satu akun lama dengan kombinasi PIN ini. Silakan masuk menggunakan tombol "Masuk dengan Google" atau menu "Lupa PIN" untuk membuat PIN unik.',
        });
        return;
      }

      authUser = matchedUsers[0]!;
      const { data: prof } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();
      targetProfile = (prof as Record<string, unknown> | null) ?? null;
    }

    if (
      !targetProfile ||
      targetProfile.role !== 'wali_santri' ||
      !authUser ||
      !authUser.email
    ) {
      const ipRes = recordPinIpFailure(clientIp, now);
      res.status(ipRes.locked ? 429 : 401).json({
        error: ipRes.locked
          ? 'Terlalu banyak percobaan PIN salah. Login PIN dikunci sementara 5 menit.'
          : 'PIN 6 angka tidak ditemukan atau belum terdaftar pada akun Wali Santri.',
      });
      return;
    }

    const userId = authUser.id;
    const currentAppMeta = (authUser.app_metadata ?? {}) as Record<
      string,
      unknown
    >;
    const pinMeta = extractWaliPinMeta(currentAppMeta);

    if (!pinMeta.hasPin || !pinMeta.pinHash) {
      res.status(403).json({
        needsPinSetup: true,
        error:
          'Akun ini belum memiliki PIN login. Silakan masuk terlebih dahulu menggunakan Google untuk melengkapi data dan membuat PIN 6 angka.',
      });
      return;
    }

    if (pinMeta.lockedUntilMs && pinMeta.lockedUntilMs > Date.now()) {
      const waitMinutes = Math.max(
        1,
        Math.ceil((pinMeta.lockedUntilMs - Date.now()) / 60000)
      );
      res.status(429).json({
        error: `Terlalu banyak percobaan PIN salah. Silakan coba lagi dalam ${waitMinutes} menit atau gunakan Lupa PIN.`,
      });
      return;
    }

    if (!verifyWaliPinHash(pin, pinMeta.pinHash)) {
      const nextAttempts = pinMeta.failedAttempts + 1;
      const shouldLock = nextAttempts >= 5;
      await adminClient.auth.admin.updateUserById(userId, {
        app_metadata: {
          ...currentAppMeta,
          wali_pin_failed_attempts: shouldLock ? 0 : nextAttempts,
          wali_pin_locked_until: shouldLock
            ? Date.now() + 5 * 60 * 1000
            : null,
        },
      });
      const ipRes = recordPinIpFailure(clientIp, now);
      res.status(shouldLock || ipRes.locked ? 429 : 401).json({
        error:
          shouldLock || ipRes.locked
            ? 'Salah memasukkan PIN 5 kali. Login PIN dikunci 5 menit; silakan gunakan menu Lupa PIN.'
            : `PIN salah. Sisa percobaan sebelum kunci sementara: ${5 - nextAttempts} kali.`,
      });
      return;
    }

    pinLoginIpFailures.delete(clientIp);
    const expectedLookup = computePinLookupDigest(pin, env.serviceRoleKey);
    const needsMetaSync =
      pinMeta.failedAttempts > 0 ||
      Boolean(pinMeta.lockedUntilMs) ||
      currentAppMeta.wali_pin_lookup !== expectedLookup;

    if (needsMetaSync) {
      await adminClient.auth.admin.updateUserById(userId, {
        app_metadata: {
          ...currentAppMeta,
          wali_pin_lookup: expectedLookup,
          wali_pin_failed_attempts: 0,
          wali_pin_locked_until: null,
        },
      });
    }

    const { data: linkData, error: linkErr } =
      await adminClient.auth.admin.generateLink({
        type: 'magiclink',
        email: authUser.email,
      });

    const hashedToken = linkData?.properties?.hashed_token;
    if (linkErr || !hashedToken) {
      res.status(500).json({
        error:
          linkErr?.message ??
          'Gagal menerbitkan sesi login PIN untuk akun Wali Santri.',
      });
      return;
    }

    const { data: otpData, error: otpErr } = await anonClient.auth.verifyOtp({
      type: 'magiclink',
      token_hash: hashedToken,
    });

    if (otpErr || !otpData.session) {
      res.status(500).json({
        error:
          otpErr?.message ??
          'Gagal memverifikasi sesi login PIN. Silakan coba lagi.',
      });
      return;
    }

    res.json({
      session: {
        access_token: otpData.session.access_token,
        refresh_token: otpData.session.refresh_token,
      },
      user: {
        ...targetProfile,
        has_pin: true,
      },
      hasPin: true,
    });
  });

  // Reset PIN Wali Santri oleh Admin Pondok (memaksa wali membuat PIN baru saat login berikutnya)
  router.post(
    '/admin/users/:userId/reset-pin',
    async (req: Request, res: Response) => {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'Token autentikasi Admin dibutuhkan.' });
        return;
      }

      const env = getServerSupabaseEnv();
      const adminClient = createServerAdminClient();
      const anonClient = createServerAnonClient();
      if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
        res.status(503).json({
          error: 'SUPABASE_SERVICE_ROLE_KEY belum aktif pada server.',
        });
        return;
      }

      const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
      if (!tokenCheck.ok) {
        res.status(tokenCheck.status).json({ error: tokenCheck.error });
        return;
      }

      const { data: callerProfile } = await adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', tokenCheck.user.id)
        .maybeSingle();

      if (!callerProfile || callerProfile.role !== 'admin') {
        res.status(403).json({
          error: 'Hanya Admin Pondok yang dapat mereset PIN akun Wali Santri.',
        });
        return;
      }

      const targetUserId = String(req.params.userId ?? '').trim();
      if (!targetUserId) {
        res.status(400).json({ error: 'ID akun wali tidak valid.' });
        return;
      }

      const [{ data: targetProfile }, { data: targetAuthRes, error: tErr }] =
        await Promise.all([
          adminClient
            .from('profiles')
            .select('id, nama_lengkap, role')
            .eq('id', targetUserId)
            .maybeSingle(),
          adminClient.auth.admin.getUserById(targetUserId),
        ]);

      if (tErr || !targetProfile || !targetAuthRes?.user) {
        res.status(404).json({ error: 'Akun Wali Santri tidak ditemukan.' });
        return;
      }
      if (targetProfile.role !== 'wali_santri') {
        res.status(400).json({
          error: 'Reset PIN hanya berlaku untuk akun dengan peran Wali Santri.',
        });
        return;
      }

      const currentAppMeta = (targetAuthRes.user.app_metadata ?? {}) as Record<
        string,
        unknown
      >;
      const { error: upErr } = await adminClient.auth.admin.updateUserById(
        targetUserId,
        {
          app_metadata: {
            ...currentAppMeta,
            wali_pin_hash: null,
            wali_pin_lookup: null,
            wali_pin_set_at: null,
            wali_pin_failed_attempts: 0,
            wali_pin_locked_until: null,
          },
        }
      );

      if (upErr) {
        res.status(500).json({ error: `Gagal mereset PIN: ${upErr.message}` });
        return;
      }

      res.json({
        ok: true,
        message: `PIN akun ${targetProfile.nama_lengkap} berhasil direset. Wali wajib membuat PIN baru saat masuk berikutnya.`,
      });
    }
  );

  // Pengisian DATA DEMO idempoten (khusus Admin aktif, tanpa mengubah schema atau tabel profiles)
  router.post('/seed-demo', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi Admin dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({
        error:
          'SUPABASE_SERVICE_ROLE_KEY belum aktif/valid pada server untuk menjalankan pengisian data demo.',
      });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({
        error: tokenCheck.error,
        technicalDetails: tokenCheck.technicalDetails,
      });
      return;
    }

    const { data: callerProfile, error: callerProfErr } = await adminClient
      .from('profiles')
      .select('id, role')
      .eq('id', tokenCheck.user.id)
      .maybeSingle();

    if (callerProfErr || callerProfile?.role !== 'admin') {
      res.status(403).json({
        error: 'Akses ditolak: hanya Staf Administrasi yang dapat mengisi data demo.',
      });
      return;
    }

    const adminId = callerProfile.id;
    const isoOffsetDate = (offsetDays: number): string => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() + offsetDays);
      return d.toISOString().slice(0, 10);
    };

    try {
      const counts = {
        santriInserted: 0,
        tunggakanInserted: 0,
        pembayaranInserted: 0,
        tabunganInserted: 0,
        logInserted: 0,
        pengumumanInserted: 0,
      };

      // 1. 5 Santri Demo (nomor_induk 20261001 - 20261005)
      const demoSantriSeeds = [
        {
          nomor_induk: '20261001',
          nama_santri: 'Ahmad Zaki Al-Faruq [DATA DEMO]',
          kelas: 'VII A Putra',
          nama_wali: 'Bpk. Hendra Wijaya (DATA DEMO)',
          no_wa_wali: '081234561001',
        },
        {
          nomor_induk: '20261002',
          nama_santri: 'Muhammad Yusuf Hakim [DATA DEMO]',
          kelas: 'VII B Putra',
          nama_wali: 'Ibu Siti Aminah (DATA DEMO)',
          no_wa_wali: '081234561002',
        },
        {
          nomor_induk: '20261003',
          nama_santri: 'Abdurrahman Faiz [DATA DEMO]',
          kelas: 'VIII A Putra',
          nama_wali: 'Bpk. Ridwan Kamiluddin (DATA DEMO)',
          no_wa_wali: '081234561003',
        },
        {
          nomor_induk: '20261004',
          nama_santri: 'Luqmanul Hakim [DATA DEMO]',
          kelas: 'VIII B Putra',
          nama_wali: 'Bpk. Ahmad Fauzan (DATA DEMO)',
          no_wa_wali: '081234561004',
        },
        {
          nomor_induk: '20261005',
          nama_santri: 'Salman Al-Farisi [DATA DEMO]',
          kelas: 'IX A Putra',
          nama_wali: 'Ibu Nurhayati (DATA DEMO)',
          no_wa_wali: '081234561005',
        },
      ];

      const demoNomorIndukList = demoSantriSeeds.map((s) => s.nomor_induk);
      const { data: existingSantriRows, error: exSantriErr } = await adminClient
        .from('santri')
        .select('id, nomor_induk')
        .in('nomor_induk', demoNomorIndukList);

      if (exSantriErr) {
        throw new Error(`Gagal memeriksa tabel santri: ${exSantriErr.message}`);
      }

      const santriIdByNis = new Map<string, number>();
      for (const row of existingSantriRows ?? []) {
        santriIdByNis.set(row.nomor_induk, Number(row.id));
      }

      const missingSantri = demoSantriSeeds.filter(
        (s) => !santriIdByNis.has(s.nomor_induk)
      );

      if (missingSantri.length > 0) {
        const { data: insertedSantri, error: insSantriErr } = await adminClient
          .from('santri')
          .insert(
            missingSantri.map((s) => ({
              ...s,
              wali_user_id: null,
              saldo_tabungan: 0,
              status_aktif: 'aktif',
              foto_santri: null,
            }))
          )
          .select('id, nomor_induk');

        if (insSantriErr) {
          throw new Error(`Gagal mengisi tabel santri: ${insSantriErr.message}`);
        }
        for (const row of insertedSantri ?? []) {
          santriIdByNis.set(row.nomor_induk, Number(row.id));
          counts.santriInserted += 1;
        }
      }

      const s1 = santriIdByNis.get('20261001')!;
      const s2 = santriIdByNis.get('20261002')!;
      const s3 = santriIdByNis.get('20261003')!;
      const s4 = santriIdByNis.get('20261004')!;
      const s5 = santriIdByNis.get('20261005')!;

      // 2. Data Tunggakan Demo
      const demoTunggakanSeeds: Array<{
        key: string;
        santri_id: number;
        jenis_tagihan: string;
        keterangan: string;
        nominal_tagihan: number;
        sisa_nominal: number;
        batas_pembayaran: string;
        status_lunas: string;
        status_pengiriman: string;
        terakhir_dikirim: string | null;
      }> = [
        {
          key: 't1',
          santri_id: s1,
          jenis_tagihan: 'Pembayaran 4 Bulanan',
          keterangan: 'DATA DEMO: Syahriah 4 Bulanan Periode I 2026',
          nominal_tagihan: 1200000,
          sisa_nominal: 0,
          batas_pembayaran: isoOffsetDate(-15),
          status_lunas: 'lunas',
          status_pengiriman: 'terkirim',
          terakhir_dikirim: isoOffsetDate(-10),
        },
        {
          key: 't2',
          santri_id: s2,
          jenis_tagihan: 'Pembayaran 4 Bulanan',
          keterangan: 'DATA DEMO: Syahriah 4 Bulanan Periode I 2026',
          nominal_tagihan: 1200000,
          sisa_nominal: 500000,
          batas_pembayaran: isoOffsetDate(7),
          status_lunas: 'sebagian',
          status_pengiriman: 'terkirim',
          terakhir_dikirim: isoOffsetDate(-3),
        },
        {
          key: 't3',
          santri_id: s3,
          jenis_tagihan: 'Daftar Ulang Tahunan',
          keterangan: 'DATA DEMO: Daftar Ulang Tahun Ajaran 2026/2027',
          nominal_tagihan: 1500000,
          sisa_nominal: 1500000,
          batas_pembayaran: isoOffsetDate(-5),
          status_lunas: 'belum_lunas',
          status_pengiriman: 'terkirim',
          terakhir_dikirim: isoOffsetDate(-2),
        },
        {
          key: 't4',
          santri_id: s4,
          jenis_tagihan: 'Kegiatan Panggung',
          keterangan: 'DATA DEMO: Panggung Gembira & Haflah Akhirussanah',
          nominal_tagihan: 450000,
          sisa_nominal: 450000,
          batas_pembayaran: isoOffsetDate(14),
          status_lunas: 'belum_lunas',
          status_pengiriman: 'belum_dikirim',
          terakhir_dikirim: null,
        },
        {
          key: 't5',
          santri_id: s5,
          jenis_tagihan: 'Ujian',
          keterangan: "DATA DEMO: Ujian Semester & Tahfidz Al-Qur'an",
          nominal_tagihan: 350000,
          sisa_nominal: 0,
          batas_pembayaran: isoOffsetDate(-8),
          status_lunas: 'lunas',
          status_pengiriman: 'terkirim',
          terakhir_dikirim: isoOffsetDate(-6),
        },
      ];

      const demoSantriIds = [s1, s2, s3, s4, s5];
      const { data: existingTunggakan, error: exTungErr } = await adminClient
        .from('data_tunggakan')
        .select('id, santri_id, keterangan')
        .in('santri_id', demoSantriIds);

      if (exTungErr) {
        throw new Error(`Gagal memeriksa tabel data_tunggakan: ${exTungErr.message}`);
      }

      const tunggakanIdByKey = new Map<string, number>();
      for (const seed of demoTunggakanSeeds) {
        const match = (existingTunggakan ?? []).find(
          (row) =>
            Number(row.santri_id) === seed.santri_id &&
            row.keterangan === seed.keterangan
        );
        if (match) {
          tunggakanIdByKey.set(seed.key, Number(match.id));
        } else {
          const { key: _key, ...insertRow } = seed;
          const { data: insRow, error: insTungErr } = await adminClient
            .from('data_tunggakan')
            .insert(insertRow)
            .select('id')
            .single();
          if (insTungErr || !insRow) {
            throw new Error(
              `Gagal mengisi tabel data_tunggakan: ${insTungErr?.message ?? 'unknown'}`
            );
          }
          tunggakanIdByKey.set(seed.key, Number(insRow.id));
          counts.tunggakanInserted += 1;
        }
      }

      const t1 = tunggakanIdByKey.get('t1')!;
      const t2 = tunggakanIdByKey.get('t2')!;
      const t3 = tunggakanIdByKey.get('t3')!;
      const t5 = tunggakanIdByKey.get('t5')!;

      // 3. Data Pembayaran Demo (idempoten via nomor_kuitansi)
      const demoPembayaranSeeds = [
        {
          nomor_kuitansi: 'KWT-DEMO-20261001-01',
          santri_id: s1,
          tunggakan_id: t1,
          jenis_pembayaran: 'DATA DEMO: Pembayaran 4 Bulanan (Lunas)',
          metode_pembayaran: 'Tunai',
          nominal: 1200000,
          tanggal_bayar: isoOffsetDate(-9),
          status_verifikasi: 'sah',
          alasan_penolakan: null,
          dicatat_oleh: adminId,
        },
        {
          nomor_kuitansi: 'VA-BSI-DEMO-20261002-01',
          santri_id: s2,
          tunggakan_id: t2,
          jenis_pembayaran: 'DATA DEMO: Pembayaran 4 Bulanan (Cicilan 1)',
          metode_pembayaran: 'Virtual Account BSI',
          nominal: 700000,
          tanggal_bayar: isoOffsetDate(-2),
          status_verifikasi: 'sah',
          alasan_penolakan: null,
          dicatat_oleh: adminId,
        },
        {
          nomor_kuitansi: 'KWT-DEMO-20261003-REJ',
          santri_id: s3,
          tunggakan_id: t3,
          jenis_pembayaran: 'DATA DEMO: Daftar Ulang Tahunan',
          metode_pembayaran: 'Virtual Account BSI',
          nominal: 500000,
          tanggal_bayar: isoOffsetDate(-1),
          status_verifikasi: 'ditolak',
          alasan_penolakan: 'DATA DEMO: Bukti transfer belum terbaca jelas',
          dicatat_oleh: adminId,
        },
        {
          nomor_kuitansi: 'VA-BSI-DEMO-20261005-01',
          santri_id: s5,
          tunggakan_id: t5,
          jenis_pembayaran: 'DATA DEMO: Ujian Semester & Tahfidz (Lunas)',
          metode_pembayaran: 'Virtual Account BSI',
          nominal: 350000,
          tanggal_bayar: isoOffsetDate(-5),
          status_verifikasi: 'sah',
          alasan_penolakan: null,
          dicatat_oleh: adminId,
        },
      ];

      const { data: existingPembayaran, error: exPayErr } = await adminClient
        .from('data_pembayaran')
        .select('nomor_kuitansi')
        .in(
          'nomor_kuitansi',
          demoPembayaranSeeds.map((p) => p.nomor_kuitansi)
        );

      if (exPayErr) {
        throw new Error(`Gagal memeriksa tabel data_pembayaran: ${exPayErr.message}`);
      }

      const existingKuitansi = new Set(
        (existingPembayaran ?? []).map((r) => r.nomor_kuitansi)
      );
      const missingPembayaran = demoPembayaranSeeds.filter(
        (p) => !existingKuitansi.has(p.nomor_kuitansi)
      );

      if (missingPembayaran.length > 0) {
        const { error: insPayErr } = await adminClient
          .from('data_pembayaran')
          .insert(missingPembayaran);
        if (insPayErr) {
          throw new Error(`Gagal mengisi tabel data_pembayaran: ${insPayErr.message}`);
        }
        counts.pembayaranInserted += missingPembayaran.length;
      }

      // 4. Data Tabungan Demo
      const demoTabunganSeeds = [
        {
          santri_id: s1,
          jenis_transaksi: 'setoran',
          nominal: 500000,
          saldo_sebelumnya: 0,
          saldo_baru: 500000,
          tanggal_transaksi: isoOffsetDate(-14),
          keterangan: 'DATA DEMO: Setoran awal tabungan santri [20261001]',
          dicatat_oleh: adminId,
        },
        {
          santri_id: s1,
          jenis_transaksi: 'penarikan',
          nominal: 150000,
          saldo_sebelumnya: 500000,
          saldo_baru: 350000,
          tanggal_transaksi: isoOffsetDate(-4),
          keterangan: 'DATA DEMO: Penarikan uang saku bulanan [20261001]',
          dicatat_oleh: adminId,
        },
        {
          santri_id: s2,
          jenis_transaksi: 'setoran',
          nominal: 400000,
          saldo_sebelumnya: 0,
          saldo_baru: 400000,
          tanggal_transaksi: isoOffsetDate(-12),
          keterangan: 'DATA DEMO: Setoran tabungan wali santri [20261002]',
          dicatat_oleh: adminId,
        },
        {
          santri_id: s3,
          jenis_transaksi: 'setoran',
          nominal: 300000,
          saldo_sebelumnya: 0,
          saldo_baru: 300000,
          tanggal_transaksi: isoOffsetDate(-11),
          keterangan: 'DATA DEMO: Setoran tabungan awal [20261003]',
          dicatat_oleh: adminId,
        },
        {
          santri_id: s3,
          jenis_transaksi: 'penarikan',
          nominal: 100000,
          saldo_sebelumnya: 300000,
          saldo_baru: 200000,
          tanggal_transaksi: isoOffsetDate(-3),
          keterangan: 'DATA DEMO: Penarikan kebutuhan kitab & alat tulis [20261003]',
          dicatat_oleh: adminId,
        },
        {
          santri_id: s4,
          jenis_transaksi: 'setoran',
          nominal: 250000,
          saldo_sebelumnya: 0,
          saldo_baru: 250000,
          tanggal_transaksi: isoOffsetDate(-7),
          keterangan: 'DATA DEMO: Setoran tabungan santri [20261004]',
          dicatat_oleh: adminId,
        },
        {
          santri_id: s5,
          jenis_transaksi: 'setoran',
          nominal: 600000,
          saldo_sebelumnya: 0,
          saldo_baru: 600000,
          tanggal_transaksi: isoOffsetDate(-9),
          keterangan: 'DATA DEMO: Setoran awal tabungan santri [20261005]',
          dicatat_oleh: adminId,
        },
        {
          santri_id: s5,
          jenis_transaksi: 'penarikan',
          nominal: 100000,
          saldo_sebelumnya: 600000,
          saldo_baru: 500000,
          tanggal_transaksi: isoOffsetDate(-1),
          keterangan: 'DATA DEMO: Penarikan perlengkapan asrama [20261005]',
          dicatat_oleh: adminId,
        },
      ];

      const { data: existingTabungan, error: exTabErr } = await adminClient
        .from('data_tabungan')
        .select('santri_id, keterangan')
        .in('santri_id', demoSantriIds);

      if (exTabErr) {
        throw new Error(`Gagal memeriksa tabel data_tabungan: ${exTabErr.message}`);
      }

      const missingTabungan = demoTabunganSeeds.filter(
        (seed) =>
          !(existingTabungan ?? []).some(
            (row) =>
              Number(row.santri_id) === seed.santri_id &&
              row.keterangan === seed.keterangan
          )
      );

      if (missingTabungan.length > 0) {
        const { error: insTabErr } = await adminClient
          .from('data_tabungan')
          .insert(missingTabungan);
        if (insTabErr) {
          throw new Error(`Gagal mengisi tabel data_tabungan: ${insTabErr.message}`);
        }
        counts.tabunganInserted += missingTabungan.length;
      }

      // Sinkronkan saldo_tabungan pada 5 santri demo dari ledger data_tabungan
      const { data: allDemoLedger } = await adminClient
        .from('data_tabungan')
        .select('santri_id, jenis_transaksi, nominal')
        .in('santri_id', demoSantriIds);

      for (const sid of demoSantriIds) {
        const saldo = (allDemoLedger ?? [])
          .filter((r) => Number(r.santri_id) === sid)
          .reduce(
            (sum, r) =>
              r.jenis_transaksi === 'setoran'
                ? sum + Number(r.nominal)
                : sum - Number(r.nominal),
            0
          );
        await adminClient
          .from('santri')
          .update({ saldo_tabungan: Math.max(0, saldo) })
          .eq('id', sid);
      }

      // 5. Log Pengiriman Tunggakan Demo
      const demoLogsSeeds = [
        {
          tunggakan_id: t1,
          santri_id: s1,
          no_wa_tujuan: '081234561001',
          tipe_pesan: 'informasi_bulanan',
          isi_pesan:
            "DATA DEMO: Assalamu'alaikum Bpk. Hendra Wijaya, informasi tagihan Ahmad Zaki Al-Faruq (Pembayaran 4 Bulanan) sebesar Rp1.200.000.",
          status_kirim: 'terkirim',
          catatan_error: null,
          dikirim_pada: isoOffsetDate(-10),
        },
        {
          tunggakan_id: t2,
          santri_id: s2,
          no_wa_tujuan: '081234561002',
          tipe_pesan: 'informasi_bulanan',
          isi_pesan:
            "DATA DEMO: Assalamu'alaikum Ibu Siti Aminah, sisa tagihan Muhammad Yusuf Hakim (Pembayaran 4 Bulanan) adalah Rp500.000.",
          status_kirim: 'terkirim',
          catatan_error: null,
          dikirim_pada: isoOffsetDate(-3),
        },
        {
          tunggakan_id: t3,
          santri_id: s3,
          no_wa_tujuan: '081234561003',
          tipe_pesan: 'pengingat_otomatis',
          isi_pesan:
            "DATA DEMO: Assalamu'alaikum Bpk. Ridwan Kamiluddin, pengingat tagihan Daftar Ulang Abdurrahman Faiz sebesar Rp1.500.000 telah melewati batas pembayaran.",
          status_kirim: 'terkirim',
          catatan_error: null,
          dikirim_pada: isoOffsetDate(-2),
        },
        {
          tunggakan_id: t5,
          santri_id: s5,
          no_wa_tujuan: '081234561005',
          tipe_pesan: 'informasi_bulanan',
          isi_pesan:
            "DATA DEMO: Assalamu'alaikum Ibu Nurhayati, tagihan Ujian Salman Al-Farisi sebesar Rp350.000 telah tercatat.",
          status_kirim: 'terkirim',
          catatan_error: null,
          dikirim_pada: isoOffsetDate(-6),
        },
      ];

      const { data: existingLogs, error: exLogErr } = await adminClient
        .from('log_pengiriman_tunggakan')
        .select('tunggakan_id, isi_pesan')
        .in('santri_id', demoSantriIds);

      if (exLogErr) {
        throw new Error(
          `Gagal memeriksa tabel log_pengiriman_tunggakan: ${exLogErr.message}`
        );
      }

      const missingLogs = demoLogsSeeds.filter(
        (seed) =>
          !(existingLogs ?? []).some(
            (row) =>
              Number(row.tunggakan_id) === seed.tunggakan_id &&
              row.isi_pesan === seed.isi_pesan
          )
      );

      if (missingLogs.length > 0) {
        const { error: insLogErr } = await adminClient
          .from('log_pengiriman_tunggakan')
          .insert(missingLogs);
        if (insLogErr) {
          throw new Error(
            `Gagal mengisi tabel log_pengiriman_tunggakan: ${insLogErr.message}`
          );
        }
        counts.logInserted += missingLogs.length;
      }

      // 6. Pengumuman Demo
      const demoPengumumanSeeds = [
        {
          tanggal: isoOffsetDate(-4),
          judul: 'DATA DEMO: Jadwal Pembayaran Syahriah 4 Bulanan Semester Ini',
          isi: "DATA DEMO: Diberitahukan kepada seluruh wali santri Pondok Pesantren Ulumul Qur'an Putra bahwa pembayaran Syahriah dapat dilakukan melalui Virtual Account BSI maupun tunai di kantor administrasi pondok.",
          kategori: 'Pembayaran',
          created_by: adminId,
        },
        {
          tanggal: isoOffsetDate(-2),
          judul: 'DATA DEMO: Persiapan Ujian Tahfidz & Evaluasi Tengah Semester',
          isi: 'DATA DEMO: Pelaksanaan ujian tahfidz dan evaluasi belajar santri akan dilaksanakan pada pekan mendatang. Mohon doa dan dukungan wali santri agar ananda diberikan kelancaran.',
          kategori: 'Kegiatan',
          created_by: adminId,
        },
        {
          tanggal: isoOffsetDate(0),
          judul: 'DATA DEMO: Layanan Jam Operasional Kantor Bendahara Pondok',
          isi: 'DATA DEMO: Pelayanan transaksi tabungan santri dan konfirmasi kuitansi pembayaran tunai dibuka setiap hari Sabtu–Kamis pukul 08.00–14.00 WIB.',
          kategori: 'Informasi',
          created_by: adminId,
        },
      ];

      const { data: existingPengumuman, error: exPengErr } = await adminClient
        .from('pengumuman')
        .select('judul')
        .in(
          'judul',
          demoPengumumanSeeds.map((p) => p.judul)
        );

      if (exPengErr) {
        throw new Error(`Gagal memeriksa tabel pengumuman: ${exPengErr.message}`);
      }

      const existingTitles = new Set(
        (existingPengumuman ?? []).map((r) => r.judul)
      );
      const missingPengumuman = demoPengumumanSeeds.filter(
        (p) => !existingTitles.has(p.judul)
      );

      if (missingPengumuman.length > 0) {
        const { error: insPengErr } = await adminClient
          .from('pengumuman')
          .insert(missingPengumuman);
        if (insPengErr) {
          throw new Error(`Gagal mengisi tabel pengumuman: ${insPengErr.message}`);
        }
        counts.pengumumanInserted += missingPengumuman.length;
      }

      res.status(200).json({
        ok: true,
        counts,
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gagal mengisi data demo ke database Supabase.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // Revisi Pembayaran: Rekening BSI, Pengajuan Wali + Bukti Transfer, Verifikasi Admin
  // --------------------------------------------------------------------------

  // Ambil informasi rekening BSI resmi yang dikelola Admin (Admin & Wali terautentikasi)
  router.get('/payment-settings', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const { data, error } = await adminClient
      .from('pengaturan_rekening_pondok')
      .select('nama_bank, nomor_rekening, atas_nama, keterangan, updated_at')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      if (isMissingRelationOrFunctionError(error)) {
        res.json({
          ...DEFAULT_BSI_SETTING,
          migrationRequired: true,
        });
        return;
      }
      res.status(500).json({
        error: `Gagal memuat informasi rekening BSI: ${error.message}`,
      });
      return;
    }

    res.json({
      nama_bank: data?.nama_bank ?? DEFAULT_BSI_SETTING.nama_bank,
      nomor_rekening: data?.nomor_rekening ?? DEFAULT_BSI_SETTING.nomor_rekening,
      atas_nama: data?.atas_nama ?? DEFAULT_BSI_SETTING.atas_nama,
      keterangan: data?.keterangan ?? DEFAULT_BSI_SETTING.keterangan,
      updated_at: data?.updated_at ?? null,
      migrationRequired: false,
    });
  });

  // Simpan pembaruan informasi rekening BSI (khusus Admin)
  router.put('/admin/payment-settings', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi Admin dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('id, role')
      .eq('id', tokenCheck.user.id)
      .maybeSingle();

    if (!callerProfile || callerProfile.role !== 'admin') {
      res.status(403).json({
        error: 'Akses ditolak: hanya Admin Pondok yang dapat mengubah rekening BSI.',
      });
      return;
    }

    const namaBank =
      String(req.body?.nama_bank ?? '').trim() || DEFAULT_BSI_SETTING.nama_bank;
    const nomorRekening = String(req.body?.nomor_rekening ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    const atasNama = String(req.body?.atas_nama ?? '').trim();
    const keterangan = String(req.body?.keterangan ?? '').trim();

    if (nomorRekening.replace(/\D/g, '').length < 6) {
      res.status(400).json({
        error: 'Nomor rekening BSI wajib diisi minimal 6 digit angka.',
      });
      return;
    }
    if (atasNama.length < 3) {
      res.status(400).json({
        error: 'Nama pemilik rekening (atas nama) wajib diisi minimal 3 karakter.',
      });
      return;
    }

    const { data: saved, error } = await adminClient
      .from('pengaturan_rekening_pondok')
      .upsert(
        {
          id: 1,
          nama_bank: namaBank.slice(0, 120),
          nomor_rekening: nomorRekening.slice(0, 60),
          atas_nama: atasNama.slice(0, 150),
          keterangan: keterangan.slice(0, 400),
          updated_by: callerProfile.id,
        },
        { onConflict: 'id' }
      )
      .select('nama_bank, nomor_rekening, atas_nama, keterangan, updated_at')
      .single();

    if (error) {
      if (isMissingRelationOrFunctionError(error)) {
        res.status(503).json({
          error:
            'Tabel pengaturan_rekening_pondok belum dibuat di Supabase. Jalankan file migrasi supabase/migrations/202612150001_payment_verification_and_bsi.sql di SQL Editor Supabase terlebih dahulu.',
        });
        return;
      }
      res.status(500).json({
        error: `Gagal menyimpan rekening BSI: ${error.message}`,
      });
      return;
    }

    res.json({
      ...saved,
      migrationRequired: false,
    });
  });

  // Pengajuan pembayaran oleh Wali Santri (status selalu 'menunggu_verifikasi', tidak pernah langsung 'sah')
  router.post('/wali/pembayaran', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi Wali Santri dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const { data: callerProfile, error: profErr } = await adminClient
      .from('profiles')
      .select('id, role, nama_lengkap')
      .eq('id', tokenCheck.user.id)
      .maybeSingle();

    if (profErr || !callerProfile) {
      res.status(403).json({
        error: 'Profil akun Anda tidak ditemukan di database.',
      });
      return;
    }

    if (callerProfile.role !== 'wali_santri') {
      res.status(403).json({
        error:
          'Endpoint ini khusus untuk pengajuan pembayaran oleh Wali Santri.',
      });
      return;
    }

    const santriId = Number(req.body?.santri_id);
    const tunggakanId = Number(req.body?.tunggakan_id);
    const metodeRaw = String(req.body?.metode_pembayaran ?? '').trim();
    const nominal = Number(req.body?.nominal);
    const tanggalBayarRaw = String(req.body?.tanggal_bayar ?? '')
      .trim()
      .slice(0, 10);
    const tanggalBayar = /^\d{4}-\d{2}-\d{2}$/.test(tanggalBayarRaw)
      ? tanggalBayarRaw
      : new Date().toISOString().slice(0, 10);
    const catatanWali = req.body?.catatan_wali
      ? String(req.body.catatan_wali).trim().slice(0, 300)
      : null;

    if (!Number.isInteger(santriId) || santriId <= 0) {
      res.status(400).json({ error: 'ID santri tidak valid.' });
      return;
    }
    if (!Number.isInteger(tunggakanId) || tunggakanId <= 0) {
      res.status(400).json({ error: 'Tagihan tunggakan wajib dipilih.' });
      return;
    }
    if (metodeRaw !== 'Tunai' && metodeRaw !== 'Transfer BSI') {
      res.status(400).json({
        error:
          'Metode pembayaran Wali hanya mendukung "Tunai" atau "Transfer BSI".',
      });
      return;
    }

    const { data: santriRow, error: santriErr } = await adminClient
      .from('santri')
      .select('id, nomor_induk, nama_santri, kelas, wali_user_id')
      .eq('id', santriId)
      .maybeSingle();

    if (santriErr || !santriRow) {
      res.status(404).json({ error: 'Data santri tidak ditemukan.' });
      return;
    }

    if (santriRow.wali_user_id !== callerProfile.id) {
      res.status(403).json({
        error:
          'Akses ditolak: Anda hanya dapat mengirim pembayaran untuk putra yang terhubung dengan akun Anda.',
      });
      return;
    }

    const { data: tunggakanRow, error: tungErr } = await adminClient
      .from('data_tunggakan')
      .select('id, santri_id, jenis_tagihan, nominal_tagihan, sisa_nominal, status_lunas')
      .eq('id', tunggakanId)
      .maybeSingle();

    if (tungErr || !tunggakanRow) {
      res.status(404).json({ error: 'Data tagihan tidak ditemukan.' });
      return;
    }

    if (Number(tunggakanRow.santri_id) !== santriId) {
      res.status(400).json({
        error: 'Tagihan yang dipilih bukan milik santri tersebut.',
      });
      return;
    }

    const { data: pendingRows, error: pendErr } = await adminClient
      .from('data_pembayaran')
      .select('nominal')
      .eq('tunggakan_id', tunggakanId)
      .eq('status_verifikasi', 'menunggu_verifikasi');

    if (pendErr) {
      res.status(500).json({
        error: `Gagal memeriksa antrean pembayaran tagihan: ${pendErr.message}`,
      });
      return;
    }

    const pendingTotal = (pendingRows ?? []).reduce(
      (sum, row) => sum + Number(row.nominal ?? 0),
      0
    );
    const validation = validatePaymentNominalAgainstRemaining({
      nominal,
      sisaNominal: Number(tunggakanRow.sisa_nominal ?? 0),
      pendingNominal: pendingTotal,
    });

    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    let parsedProof: {
      buffer: Buffer;
      mimeType: string;
      ext: string;
    } | null = null;

    if (metodeRaw === 'Transfer BSI') {
      if (!req.body?.proof) {
        res.status(400).json({
          error:
            'Bukti transfer wajib diunggah untuk pembayaran melalui Transfer BSI.',
        });
        return;
      }
      const checked = parseProofUploadPayload(req.body.proof);
      if (!checked.ok) {
        res.status(400).json({ error: checked.error });
        return;
      }
      parsedProof = {
        buffer: checked.buffer,
        mimeType: checked.mimeType,
        ext: checked.ext,
      };
    } else if (req.body?.proof) {
      const checked = parseProofUploadPayload(req.body.proof);
      if (!checked.ok) {
        res.status(400).json({ error: checked.error });
        return;
      }
      parsedProof = {
        buffer: checked.buffer,
        mimeType: checked.mimeType,
        ext: checked.ext,
      };
    }

    let uploadedProofPath: string | null = null;
    if (parsedProof) {
      await ensureBuktiTransferBucket(adminClient);
      const storagePath = `wali/${callerProfile.id}/${Date.now()}-${crypto.randomUUID()}.${parsedProof.ext}`;
      const { error: uploadErr } = await adminClient.storage
        .from(BUKTI_TRANSFER_BUCKET)
        .upload(storagePath, parsedProof.buffer, {
          contentType: parsedProof.mimeType,
          upsert: false,
        });

      if (uploadErr) {
        res.status(500).json({
          error: `Gagal mengunggah bukti transfer: ${uploadErr.message}`,
        });
        return;
      }
      uploadedProofPath = storagePath;
    }

    const { data: rpcResult, error: rpcErr } = await adminClient.rpc(
      'submit_wali_pembayaran',
      {
        p_wali_user_id: callerProfile.id,
        p_santri_id: santriId,
        p_tunggakan_id: tunggakanId,
        p_metode_pembayaran: metodeRaw,
        p_nominal: nominal,
        p_tanggal_bayar: tanggalBayar,
        p_bukti_transfer: uploadedProofPath,
        p_catatan_wali: catatanWali,
      }
    );

    if (rpcErr || !rpcResult) {
      if (uploadedProofPath) {
        await adminClient.storage
          .from(BUKTI_TRANSFER_BUCKET)
          .remove([uploadedProofPath])
          .catch(() => undefined);
      }

      if (isMissingRelationOrFunctionError(rpcErr)) {
        res.status(503).json({
          error:
            'Fungsi database submit_wali_pembayaran belum tersedia di Supabase. Jalankan file migrasi supabase/migrations/202612150001_payment_verification_and_bsi.sql melalui SQL Editor Supabase terlebih dahulu.',
        });
        return;
      }

      const msg = rpcErr?.message ?? 'Gagal menyimpan pengajuan pembayaran.';
      const isValidationErr =
        /melebihi|wajib|tidak valid|lunas|ditolak/i.test(msg);
      res.status(isValidationErr ? 400 : 500).json({ error: msg });
      return;
    }

    res.status(201).json(rpcResult);
  });

  // Verifikasi pembayaran oleh Admin (Setujui -> 'sah' + potong sisa tagihan, atau Tolak -> 'ditolak')
  router.post(
    '/admin/pembayaran/:id/verify',
    async (req: Request, res: Response) => {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'Token autentikasi Admin dibutuhkan.' });
        return;
      }

      const env = getServerSupabaseEnv();
      const adminClient = createServerAdminClient();
      const anonClient = createServerAnonClient();
      if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
        res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
        return;
      }

      const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
      if (!tokenCheck.ok) {
        res.status(tokenCheck.status).json({ error: tokenCheck.error });
        return;
      }

      const { data: callerProfile } = await adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', tokenCheck.user.id)
        .maybeSingle();

      if (!callerProfile || callerProfile.role !== 'admin') {
        res.status(403).json({
          error:
            'Akses ditolak: hanya Admin Pondok yang dapat menyetujui atau menolak pembayaran.',
        });
        return;
      }

      const paymentId = Number(req.params.id);
      const decision = String(req.body?.decision ?? '').trim();
      const alasanPenolakan = req.body?.alasan_penolakan
        ? String(req.body.alasan_penolakan).trim().slice(0, 400)
        : null;

      if (!Number.isInteger(paymentId) || paymentId <= 0) {
        res.status(400).json({ error: 'ID pembayaran tidak valid.' });
        return;
      }

      if (decision !== 'sah' && decision !== 'ditolak') {
        res.status(400).json({
          error: 'Keputusan verifikasi harus berupa "sah" atau "ditolak".',
        });
        return;
      }

      if (decision === 'ditolak' && (!alasanPenolakan || alasanPenolakan.length < 3)) {
        res.status(400).json({
          error: 'Alasan penolakan wajib diisi minimal 3 karakter.',
        });
        return;
      }

      const { data: verifiedRow, error: rpcErr } = await adminClient.rpc(
        'verify_pembayaran',
        {
          p_pembayaran_id: paymentId,
          p_decision: decision,
          p_alasan_penolakan: alasanPenolakan,
          p_admin_user_id: callerProfile.id,
        }
      );

      if (rpcErr || !verifiedRow) {
        if (isMissingRelationOrFunctionError(rpcErr)) {
          res.status(503).json({
            error:
              'Fungsi database verify_pembayaran belum tersedia di Supabase. Jalankan file migrasi supabase/migrations/202612150001_payment_verification_and_bsi.sql di SQL Editor Supabase terlebih dahulu.',
          });
          return;
        }
        const msg = rpcErr?.message ?? 'Gagal memproses verifikasi pembayaran.';
        const isClientErr =
          /sudah diverifikasi|melebihi|wajib|lunas|tidak ditemukan|tidak valid/i.test(
            msg
          );
        res.status(isClientErr ? 400 : 500).json({ error: msg });
        return;
      }

      res.json(verifiedRow);
    }
  );

  // Terbitkan signed URL singkat (10 menit) untuk melihat bukti transfer (Admin atau Wali pemilik santri)
  router.get('/pembayaran/:id/proof-url', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const paymentId = Number(req.params.id);
    if (!Number.isInteger(paymentId) || paymentId <= 0) {
      res.status(400).json({ error: 'ID pembayaran tidak valid.' });
      return;
    }

    const [{ data: callerProfile }, { data: payRow, error: payErr }] =
      await Promise.all([
        adminClient
          .from('profiles')
          .select('id, role')
          .eq('id', tokenCheck.user.id)
          .maybeSingle(),
        adminClient
          .from('data_pembayaran')
          .select('id, santri_id, bukti_transfer, santri:santri(wali_user_id)')
          .eq('id', paymentId)
          .maybeSingle(),
      ]);

    if (!callerProfile) {
      res.status(403).json({ error: 'Profil pengguna tidak ditemukan.' });
      return;
    }

    if (payErr) {
      if (isMissingRelationOrFunctionError(payErr) || /bukti_transfer/i.test(payErr.message)) {
        res.status(404).json({
          error: 'Kolom bukti transfer belum tersedia pada database.',
        });
        return;
      }
      res.status(500).json({ error: payErr.message });
      return;
    }

    if (!payRow) {
      res.status(404).json({ error: 'Data pembayaran tidak ditemukan.' });
      return;
    }

    const santriRel = payRow.santri as unknown as { wali_user_id?: string | null } | null;
    const isAdmin = callerProfile.role === 'admin';
    const isOwnerWali =
      callerProfile.role === 'wali_santri' &&
      santriRel?.wali_user_id === callerProfile.id;

    if (!isAdmin && !isOwnerWali) {
      res.status(403).json({
        error: 'Akses ditolak: Anda tidak berhak melihat bukti transfer ini.',
      });
      return;
    }

    const proofPath =
      typeof payRow.bukti_transfer === 'string'
        ? payRow.bukti_transfer.trim()
        : '';
    if (!proofPath) {
      res.status(404).json({
        error: 'Transaksi ini tidak memiliki lampiran bukti transfer.',
      });
      return;
    }

    const { data: signedData, error: signErr } = await adminClient.storage
      .from(BUKTI_TRANSFER_BUCKET)
      .createSignedUrl(proofPath, 600);

    if (signErr || !signedData?.signedUrl) {
      res.status(500).json({
        error:
          signErr?.message ??
          'Gagal membuat tautan pratinjau bukti transfer.',
      });
      return;
    }

    res.json({
      signedUrl: signedData.signedUrl,
      path: proofPath,
    });
  });

  // Muat daftar notifikasi terisolasi per peran & kepemilikan anak, beserta status sudah dibaca
  router.get('/notifications', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi dibutuhkan.' });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const { data: callerProfile, error: profErr } = await adminClient
      .from('profiles')
      .select('id, role')
      .eq('id', tokenCheck.user.id)
      .maybeSingle();

    if (profErr || !callerProfile) {
      res.status(403).json({ error: 'Profil pengguna tidak ditemukan.' });
      return;
    }

    // Baca daftar ID notifikasi yang sudah ditandai dibaca oleh pengguna ini saja
    let readIds: string[] = [];
    let migrationRequired = false;
    const { data: readRows, error: readErr } = await adminClient
      .from('notifikasi_dibaca')
      .select('notification_id')
      .eq('user_id', callerProfile.id)
      .order('read_at', { ascending: false })
      .limit(500);

    if (readErr) {
      if (isMissingRelationOrFunctionError(readErr)) {
        migrationRequired = true;
        const { data: authMetaRes } = await adminClient.auth.admin
          .getUserById(callerProfile.id)
          .catch(() => ({ data: null }));
        const rawMetaIds = (
          authMetaRes?.user?.app_metadata as Record<string, unknown> | undefined
        )?.notif_read_ids;
        if (Array.isArray(rawMetaIds)) {
          readIds = rawMetaIds.filter(
            (x): x is string => typeof x === 'string' && x.trim().length > 0
          );
        }
      } else {
        res.status(500).json({
          error: `Gagal memuat status baca notifikasi: ${readErr.message}`,
        });
        return;
      }
    } else {
      readIds = (readRows ?? []).map((r) => String(r.notification_id));
    }

    const nowIso = new Date().toISOString();

    if (callerProfile.role === 'admin') {
      const [annRes, tagRes, payRes, reqRes, waliProfilesRes] =
        await Promise.all([
          adminClient
            .from('pengumuman')
            .select('id, tanggal, judul, isi, kategori, created_at')
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(15),
          adminClient
            .from('data_tunggakan')
            .select(
              'id, santri_id, jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal, batas_pembayaran, status_lunas, status_pengiriman, terakhir_dikirim, created_at, updated_at, santri:santri(nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali, status_aktif)'
            )
            .neq('status_lunas', 'lunas')
            .order('updated_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(40),
          adminClient
            .from('data_pembayaran')
            .select(
              'id, nomor_kuitansi, santri_id, tunggakan_id, jenis_pembayaran, metode_pembayaran, nominal, tanggal_bayar, status_verifikasi, alasan_penolakan, dicatat_oleh, created_at, santri:santri(nomor_induk, nama_santri, kelas)'
            )
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(30),
          adminClient
            .from('pengajuan_wali_santri')
            .select(
              'id, wali_user_id, santri_id, nomor_induk_input, metode_verifikasi, kode_terverifikasi, status, catatan_wali, catatan_admin, diproses_oleh, diproses_pada, created_at, updated_at, wali:profiles!pengajuan_wali_santri_wali_user_id_fkey(id, nama_lengkap, username, email, no_wa), santri:santri(id, nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali, wali_user_id)'
            )
            .eq('status', 'menunggu')
            .order('created_at', { ascending: false })
            .limit(20),
          adminClient
            .from('profiles')
            .select('id, nama_lengkap, username, no_wa, role, created_at')
            .eq('role', 'wali_santri')
            .order('created_at', { ascending: false })
            .limit(15),
        ]);

      const mappedAnn: PengumumanPondok[] = (annRes.data ?? []).map((row) => ({
        id: String(row.id),
        tanggal: String(row.tanggal ?? '').slice(0, 10),
        judul: String(row.judul ?? ''),
        isi: String(row.isi ?? ''),
        kategori: (row.kategori ?? 'Informasi') as PengumumanPondok['kategori'],
        created_at:
          typeof row.created_at === 'string' ? row.created_at : undefined,
      }));

      const mappedTag: TunggakanRow[] = (tagRes.data ?? []).map((row) => {
        const s = row.santri as unknown as {
          nomor_induk?: string;
          nama_santri?: string;
          kelas?: string;
          nama_wali?: string;
          no_wa_wali?: string;
          status_aktif?: StatusAktifSantri;
        } | null;
        return {
          id: Number(row.id),
          santri_id: Number(row.santri_id),
          jenis_tagihan: row.jenis_tagihan as JenisTagihan,
          keterangan: String(row.keterangan ?? ''),
          nominal_tagihan: Number(row.nominal_tagihan ?? 0),
          sisa_nominal: Number(row.sisa_nominal ?? 0),
          batas_pembayaran: String(row.batas_pembayaran ?? '').slice(0, 10),
          status_lunas: row.status_lunas as StatusLunas,
          status_pengiriman: row.status_pengiriman as StatusPengiriman,
          terakhir_dikirim: row.terakhir_dikirim
            ? String(row.terakhir_dikirim).slice(0, 10)
            : null,
          nomor_induk: s?.nomor_induk ?? '',
          nama_santri: s?.nama_santri ?? `Santri #${row.santri_id}`,
          kelas: s?.kelas ?? '',
          nama_wali: s?.nama_wali ?? '',
          no_wa_wali: s?.no_wa_wali ?? '',
          status_aktif: s?.status_aktif ?? 'aktif',
          created_at:
            typeof row.created_at === 'string' ? row.created_at : undefined,
          updated_at:
            typeof row.updated_at === 'string' ? row.updated_at : undefined,
        };
      });

      const mappedPay: PembayaranRow[] = (payRes.data ?? []).map((row) => {
        const s = row.santri as unknown as {
          nomor_induk?: string;
          nama_santri?: string;
          kelas?: string;
        } | null;
        return {
          id: Number(row.id),
          nomor_kuitansi: String(row.nomor_kuitansi ?? ''),
          santri_id: Number(row.santri_id),
          tunggakan_id: row.tunggakan_id ? Number(row.tunggakan_id) : null,
          jenis_pembayaran: String(row.jenis_pembayaran ?? ''),
          metode_pembayaran: row.metode_pembayaran as MetodePembayaran,
          nominal: Number(row.nominal ?? 0),
          tanggal_bayar: String(row.tanggal_bayar ?? '').slice(0, 10),
          status_verifikasi: row.status_verifikasi as StatusVerifikasi,
          alasan_penolakan: row.alasan_penolakan
            ? String(row.alasan_penolakan)
            : null,
          dicatat_oleh: String(row.dicatat_oleh ?? ''),
          nomor_induk: s?.nomor_induk ?? '',
          nama_santri: s?.nama_santri ?? `Santri #${row.santri_id}`,
          kelas: s?.kelas ?? '',
          created_at: String(row.created_at ?? ''),
        };
      });

      const adminItems = buildAdminPriorityNotifications({
        tunggakan: mappedTag,
        pembayaran: mappedPay,
        pengumuman: mappedAnn,
        waliRequests: (reqRes.data ?? []) as unknown as WaliLinkRequest[],
        waliProfiles: (waliProfilesRes.data ?? []).map((w) => ({
          id: String(w.id),
          nama_lengkap: String(w.nama_lengkap ?? ''),
          username: String(w.username ?? ''),
          no_wa: (w.no_wa as string | null) ?? null,
          role: 'wali_santri' as const,
          created_at:
            typeof w.created_at === 'string' ? w.created_at : undefined,
        })),
      });

      res.json({
        role: 'admin',
        items: mapAdminNotifsToUnified(adminItems),
        readIds,
        migrationRequired,
        serverTime: nowIso,
      });
      return;
    }

    if (callerProfile.role === 'wali_santri') {
      // PRIVASI KETAT:
      // 1. Jangan pernah membaca pengajuan_wali_santri atau akun wali lain.
      // 2. Hanya ambil santri milik callerProfile.id (wali_user_id = callerProfile.id).
      const [annRes, santriRes] = await Promise.all([
        adminClient
          .from('pengumuman')
          .select('id, tanggal, judul, isi, kategori, created_at')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(15),
        adminClient
          .from('santri')
          .select('id, nama_santri, nomor_induk, kelas')
          .eq('wali_user_id', callerProfile.id),
      ]);

      const mappedAnn: PengumumanPondok[] = (annRes.data ?? []).map((row) => ({
        id: String(row.id),
        tanggal: String(row.tanggal ?? '').slice(0, 10),
        judul: String(row.judul ?? ''),
        isi: String(row.isi ?? ''),
        kategori: (row.kategori ?? 'Informasi') as PengumumanPondok['kategori'],
        created_at:
          typeof row.created_at === 'string' ? row.created_at : undefined,
      }));

      const ownedSantri = (santriRes.data ?? []).map((s) => ({
        id: Number(s.id),
        nama_santri: String(s.nama_santri ?? ''),
        nomor_induk: String(s.nomor_induk ?? ''),
        kelas: String(s.kelas ?? ''),
      }));
      const ownedIds = ownedSantri.map((s) => s.id);
      const santriMap = new Map(ownedSantri.map((s) => [s.id, s]));

      let mappedTag: TunggakanRow[] = [];
      let mappedPay: PembayaranRow[] = [];
      let mappedTab: TabunganTxRow[] = [];

      if (ownedIds.length > 0) {
        const [tagRes, payRes, tabRes] = await Promise.all([
          adminClient
            .from('data_tunggakan')
            .select(
              'id, santri_id, jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal, batas_pembayaran, status_lunas, status_pengiriman, terakhir_dikirim, created_at, updated_at'
            )
            .in('santri_id', ownedIds)
            .neq('status_lunas', 'lunas')
            .order('updated_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(20),
          adminClient
            .from('data_pembayaran')
            .select(
              'id, nomor_kuitansi, santri_id, tunggakan_id, jenis_pembayaran, metode_pembayaran, nominal, tanggal_bayar, status_verifikasi, alasan_penolakan, diverifikasi_pada, dicatat_oleh, created_at'
            )
            .in('santri_id', ownedIds)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(20),
          adminClient
            .from('data_tabungan')
            .select(
              'id, santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh, created_at'
            )
            .in('santri_id', ownedIds)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(12),
        ]);

        mappedTag = (tagRes.data ?? []).map((row) => {
          const info = santriMap.get(Number(row.santri_id));
          return {
            id: Number(row.id),
            santri_id: Number(row.santri_id),
            jenis_tagihan: row.jenis_tagihan as JenisTagihan,
            keterangan: String(row.keterangan ?? ''),
            nominal_tagihan: Number(row.nominal_tagihan ?? 0),
            sisa_nominal: Number(row.sisa_nominal ?? 0),
            batas_pembayaran: String(row.batas_pembayaran ?? '').slice(0, 10),
            status_lunas: row.status_lunas as StatusLunas,
            status_pengiriman: row.status_pengiriman as StatusPengiriman,
            terakhir_dikirim: row.terakhir_dikirim
              ? String(row.terakhir_dikirim).slice(0, 10)
              : null,
            nomor_induk: info?.nomor_induk ?? '',
            nama_santri: info?.nama_santri ?? `Santri #${row.santri_id}`,
            kelas: info?.kelas ?? '',
            created_at:
              typeof row.created_at === 'string' ? row.created_at : undefined,
            updated_at:
              typeof row.updated_at === 'string' ? row.updated_at : undefined,
          };
        });

        mappedPay = (payRes.data ?? []).map((row) => {
          const info = santriMap.get(Number(row.santri_id));
          return {
            id: Number(row.id),
            nomor_kuitansi: String(row.nomor_kuitansi ?? ''),
            santri_id: Number(row.santri_id),
            tunggakan_id: row.tunggakan_id ? Number(row.tunggakan_id) : null,
            jenis_pembayaran: String(row.jenis_pembayaran ?? ''),
            metode_pembayaran: row.metode_pembayaran as MetodePembayaran,
            nominal: Number(row.nominal ?? 0),
            tanggal_bayar: String(row.tanggal_bayar ?? '').slice(0, 10),
            status_verifikasi: row.status_verifikasi as StatusVerifikasi,
            alasan_penolakan: row.alasan_penolakan
              ? String(row.alasan_penolakan)
              : null,
            diverifikasi_pada:
              typeof row.diverifikasi_pada === 'string'
                ? row.diverifikasi_pada
                : null,
            dicatat_oleh: String(row.dicatat_oleh ?? ''),
            nomor_induk: info?.nomor_induk ?? '',
            nama_santri: info?.nama_santri ?? `Santri #${row.santri_id}`,
            kelas: info?.kelas ?? '',
            created_at: String(row.created_at ?? ''),
          };
        });

        mappedTab = (tabRes.data ?? []).map((row) => {
          const info = santriMap.get(Number(row.santri_id));
          return {
            id: Number(row.id),
            santri_id: Number(row.santri_id),
            jenis_transaksi: row.jenis_transaksi as JenisTransaksiTabungan,
            nominal: Number(row.nominal ?? 0),
            saldo_sebelumnya: Number(row.saldo_sebelumnya ?? 0),
            saldo_baru: Number(row.saldo_baru ?? 0),
            tanggal_transaksi: String(row.tanggal_transaksi ?? '').slice(0, 10),
            keterangan: row.keterangan ? String(row.keterangan) : null,
            dicatat_oleh: String(row.dicatat_oleh ?? ''),
            nomor_induk: info?.nomor_induk ?? '',
            nama_santri: info?.nama_santri ?? `Santri #${row.santri_id}`,
            kelas: info?.kelas ?? '',
            created_at:
              typeof row.created_at === 'string' ? row.created_at : undefined,
          };
        });
      }

      const waliItems = buildWaliLoginNotifications({
        pengumuman: mappedAnn,
        tunggakan: mappedTag,
        pembayaran: mappedPay,
        tabungan: mappedTab,
      });

      res.json({
        role: 'wali_santri',
        items: mapWaliNotifsToUnified(waliItems),
        readIds,
        migrationRequired,
        serverTime: nowIso,
      });
      return;
    }

    res.status(403).json({ error: 'Peran pengguna tidak valid.' });
  });

  // Tandai notifikasi sebagai sudah dibaca per user (persisten di PostgreSQL)
  router.post('/notifications/read', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Token autentikasi dibutuhkan.' });
      return;
    }

    const parsedIds = validateNotificationIdsPayload(req.body?.notificationIds);
    if (!parsedIds.ok) {
      res.status(400).json({ error: parsedIds.error });
      return;
    }

    const env = getServerSupabaseEnv();
    const adminClient = createServerAdminClient();
    const anonClient = createServerAnonClient();
    if (!adminClient || !anonClient || !env.serviceRoleMeta.validForServerBypass) {
      res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
      return;
    }

    const tokenCheck = await verifySupabaseAccessToken(token, anonClient, env);
    if (!tokenCheck.ok) {
      res.status(tokenCheck.status).json({ error: tokenCheck.error });
      return;
    }

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('id, role')
      .eq('id', tokenCheck.user.id)
      .maybeSingle();

    if (!callerProfile) {
      res.status(403).json({ error: 'Profil pengguna tidak ditemukan.' });
      return;
    }

    const rows = parsedIds.ids.map((notificationId) => ({
      user_id: callerProfile.id,
      notification_id: notificationId,
    }));

    const { error: upsertErr } = await adminClient
      .from('notifikasi_dibaca')
      .upsert(rows, {
        onConflict: 'user_id,notification_id',
        ignoreDuplicates: true,
      });

    if (upsertErr) {
      if (isMissingRelationOrFunctionError(upsertErr)) {
        // Fallback aman di metadata Auth user bila migrasi SQL tabel notifikasi_dibaca belum dijalankan
        const { data: authMetaRes } = await adminClient.auth.admin
          .getUserById(callerProfile.id)
          .catch(() => ({ data: null }));
        const currentMeta =
          (authMetaRes?.user?.app_metadata as Record<string, unknown> | undefined) ??
          {};
        const prevIds = Array.isArray(currentMeta.notif_read_ids)
          ? currentMeta.notif_read_ids.filter(
              (x): x is string => typeof x === 'string' && x.trim().length > 0
            )
          : [];
        const mergedIds = Array.from(
          new Set([...parsedIds.ids, ...prevIds])
        ).slice(0, 300);

        const { error: metaUpdateErr } = await adminClient.auth.admin
          .updateUserById(callerProfile.id, {
            app_metadata: {
              ...currentMeta,
              notif_read_ids: mergedIds,
            },
          })
          .catch((e) => ({ error: e as { message?: string } }));

        res.json({
          ok: true,
          persisted: !metaUpdateErr,
          migrationRequired: true,
          markedCount: parsedIds.ids.length,
          readIds: mergedIds,
        });
        return;
      }

      res.status(500).json({
        error: `Gagal menyimpan status baca notifikasi: ${upsertErr.message}`,
      });
      return;
    }

    res.json({
      ok: true,
      persisted: true,
      migrationRequired: false,
      markedCount: parsedIds.ids.length,
    });
  });

  // Integrasi WhatsApp Business Platform Cloud API (Admin)
  router.use('/admin/whatsapp', createWhatsAppAdminRouter(verifySupabaseAccessToken));

  return router;
}

export function validateNotificationIdsPayload(raw: unknown):
  | { ok: true; ids: string[] }
  | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'Daftar ID notifikasi wajib berupa array.' };
  }
  const unique = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length >= 1 && trimmed.length <= 128) {
      unique.add(trimmed);
    }
    if (unique.size >= 200) break;
  }
  if (unique.size === 0) {
    return {
      ok: false,
      error: 'Minimal satu ID notifikasi yang valid diperlukan.',
    };
  }
  return { ok: true, ids: Array.from(unique) };
}

