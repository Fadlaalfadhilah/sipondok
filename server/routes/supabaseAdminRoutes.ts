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

interface DecodedTokenClaims {
  issHost: string | null;
  expMs: number | null;
  sub: string | null;
}

function inspectAccessTokenClaims(token: string): DecodedTokenClaims {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) {
    return { issHost: null, expMs: null, sub: null };
  }
  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      '='
    );
    const payload = JSON.parse(
      Buffer.from(padded, 'base64').toString('utf8')
    ) as { iss?: unknown; exp?: unknown; sub?: unknown };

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
    const sub = typeof payload.sub === 'string' ? payload.sub : null;

    return { issHost, expMs, sub };
  } catch {
    return { issHost: null, expMs: null, sub: null };
  }
}

async function verifySupabaseAccessToken(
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

    if (
      adminClient &&
      profile.role === 'wali_santri' &&
      authData.user.user_metadata?.santri_id
    ) {
      await autoLinkSantriForWali(
        adminClient,
        authData.user.id,
        authData.user.user_metadata.santri_id
      ).catch(() => undefined);
    }

    res.json({
      session: {
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token,
      },
      user: profile,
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
    const password = String(req.body?.password ?? '');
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
        error: `Username "${username}" sudah terdaftar. Gunakan username lain.`,
      });
      return;
    }

    const finalEmail = emailInput || buildSyntheticSipondokEmail(username);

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

    res.status(201).json({ user: newProfile });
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

      res.json({
        user: resolvedProfile,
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

    res.status(201).json({
      user: insertedProfile,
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

  return router;
}
