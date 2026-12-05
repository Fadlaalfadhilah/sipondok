import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const REQUIRED_SUPABASE_TABLES = [
  'profiles',
  'santri',
  'data_tunggakan',
  'data_pembayaran',
  'data_tabungan',
  'log_pengiriman_tunggakan',
  'pengumuman',
] as const;

function cleanEnvValue(value: string | undefined): string {
  if (!value) return '';
  return value
    .trim()
    .replace(/^(?:VITE_)?SUPABASE_(?:URL|ANON_KEY|SERVICE_ROLE_KEY)\s*=\s*/i, '')
    .trim()
    .replace(/^[`'"\u201C\u201D\u2018\u2019]+|[`'"\u201C\u201D\u2018\u2019]+$/g, '')
    .trim();
}

function normalizeCandidateUrl(value: string): string {
  const cleaned = cleanEnvValue(value);
  if (!cleaned) return '';
  if (
    !/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(cleaned) &&
    /^[a-z0-9-]+\.supabase\.(?:co|in|net)(?:\/.*)?$/i.test(cleaned)
  ) {
    return `https://${cleaned}`;
  }
  return cleaned;
}

export function isValidSupabaseHttpUrl(value: string): boolean {
  const normalized = normalizeCandidateUrl(value);
  if (!normalized) return false;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host) return false;
    if (host.includes('your-project-ref') || host === 'project-ref.supabase.co') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeProjectUrl(value: string): string {
  const normalized = normalizeCandidateUrl(value);
  try {
    const parsed = new URL(normalized);
    if (/^\/rest\/v1\/?$/i.test(parsed.pathname)) {
      return parsed.origin;
    }
    return normalized.replace(/\/+$/, '');
  } catch {
    return normalized;
  }
}

export type ServiceRoleKeyKind =
  | 'sb_secret'
  | 'jwt_service_role'
  | 'anon_jwt_wrong'
  | 'publishable_key_wrong'
  | 'project_mismatch'
  | 'missing'
  | 'unknown';

function decodeJwtPayloadUnsafe(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      '='
    );
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as Record<
      string,
      unknown
    >;
  } catch {
    return null;
  }
}

function isServerSecretKey(key: string): boolean {
  if (!key) return false;
  if (/^sb_secret_/i.test(key)) return true;
  const payload = decodeJwtPayloadUnsafe(key);
  return payload?.role === 'service_role';
}

export function inspectServiceRoleKey(
  serviceRoleKey: string,
  projectUrl: string
): {
  kind: ServiceRoleKeyKind;
  validForServerBypass: boolean;
  error: string | null;
} {
  const trimmed = cleanEnvValue(serviceRoleKey);
  const host = extractSupabaseHost(projectUrl);
  const projectRef = host.endsWith('.supabase.co') ? host.split('.')[0] : null;

  if (!trimmed) {
    return {
      kind: 'missing',
      validForServerBypass: false,
      error: 'SUPABASE_SERVICE_ROLE_KEY belum diisi di Environment Variables / Secrets server.',
    };
  }

  if (/^sb_publishable_/i.test(trimmed)) {
    return {
      kind: 'publishable_key_wrong',
      validForServerBypass: false,
      error: `SUPABASE_SERVICE_ROLE_KEY berisi Publishable Key (sb_publishable_...), bukan Secret / Service Role Key milik ${host}. Perbarui Secret SUPABASE_SERVICE_ROLE_KEY.`,
    };
  }

  if (/^sb_secret_/i.test(trimmed)) {
    return {
      kind: 'sb_secret',
      validForServerBypass: true,
      error: null,
    };
  }

  const jwt = decodeJwtPayloadUnsafe(trimmed);
  if (jwt) {
    const role = typeof jwt.role === 'string' ? jwt.role : '';
    const ref = typeof jwt.ref === 'string' ? jwt.ref : null;
    if (role && role !== 'service_role') {
      return {
        kind: 'anon_jwt_wrong',
        validForServerBypass: false,
        error: `SUPABASE_SERVICE_ROLE_KEY memiliki peran "${role}" (bukan "service_role"), sehingga ditolak backend. Perbarui Secret SUPABASE_SERVICE_ROLE_KEY.`,
      };
    }
    if (projectRef && ref && ref !== projectRef) {
      return {
        kind: 'project_mismatch',
        validForServerBypass: false,
        error: `SUPABASE_SERVICE_ROLE_KEY berasal dari project lama "${ref}", sedangkan aplikasi aktif di "${projectRef}". Diblokir — perbarui Secret SUPABASE_SERVICE_ROLE_KEY dari project ${projectRef}.`,
      };
    }
    if (role === 'service_role') {
      return {
        kind: 'jwt_service_role',
        validForServerBypass: true,
        error: null,
      };
    }
  }

  return {
    kind: 'unknown',
    validForServerBypass: true,
    error: null,
  };
}

export function getServerSupabaseEnv() {
  const viteUrlRaw = cleanEnvValue(process.env.VITE_SUPABASE_URL);
  const serverUrlRaw = cleanEnvValue(process.env.SUPABASE_URL);
  const viteAnonRaw = cleanEnvValue(process.env.VITE_SUPABASE_ANON_KEY);
  const serverAnonRaw = cleanEnvValue(process.env.SUPABASE_ANON_KEY);

  // Prioritaskan konfigurasi VITE_SUPABASE_* yang dipakai frontend saat valid agar token login browser
  // selalu diverifikasi terhadap project Supabase yang sama (menghindari override dari secret lama).
  const viteUrlValid = isValidSupabaseHttpUrl(viteUrlRaw);
  const serverUrlValid = isValidSupabaseHttpUrl(serverUrlRaw);
  const viteAnonLooksLikeUrl = isValidSupabaseHttpUrl(viteAnonRaw);
  const serverAnonLooksLikeUrl = isValidSupabaseHttpUrl(serverAnonRaw);

  const viteAnonIsSecret = isServerSecretKey(viteAnonRaw);
  const serverAnonIsSecret = isServerSecretKey(serverAnonRaw);

  const viteAnonValid = Boolean(viteAnonRaw) && !viteAnonLooksLikeUrl && !viteAnonIsSecret;
  const serverAnonValid = Boolean(serverAnonRaw) && !serverAnonLooksLikeUrl && !serverAnonIsSecret;

  const rawUrl = viteUrlValid ? viteUrlRaw : serverUrlValid ? serverUrlRaw : viteUrlRaw || serverUrlRaw;
  const rawAnonKey = viteAnonValid
    ? viteAnonRaw
    : serverAnonValid
      ? serverAnonRaw
      : viteAnonRaw || serverAnonRaw;

  // Service Role Key WAJIB hanya dari variabel non-VITE di server
  const serviceRoleKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);

  const urlValid = isValidSupabaseHttpUrl(rawUrl);
  const anonLooksLikeUrl = isValidSupabaseHttpUrl(rawAnonKey);
  const url = urlValid ? normalizeProjectUrl(rawUrl) : '';
  const anonKey =
    anonLooksLikeUrl || isServerSecretKey(rawAnonKey) ? '' : rawAnonKey;

  const normalizedViteUrl = viteUrlValid ? normalizeProjectUrl(viteUrlRaw) : '';
  const normalizedServerUrl = serverUrlValid
    ? normalizeProjectUrl(serverUrlRaw)
    : '';
  const urlMismatch = Boolean(
    normalizedViteUrl &&
      normalizedServerUrl &&
      normalizedViteUrl !== normalizedServerUrl
  );
  const anonKeyMismatch = Boolean(
    viteAnonValid && serverAnonValid && viteAnonRaw !== serverAnonRaw
  );

  const serviceRoleMeta = inspectServiceRoleKey(serviceRoleKey, url);

  let configError: string | null = null;
  if (!urlValid && anonLooksLikeUrl) {
    configError =
      'Nilai SUPABASE_URL / VITE_SUPABASE_URL dan ANON_KEY tertukar. Pastikan URL berisi https://xxxx.supabase.co dan ANON_KEY berisi kunci Supabase.';
  } else if (rawUrl && !urlValid) {
    configError =
      'URL Supabase tidak valid. Harus berupa URL HTTP/HTTPS yang benar (contoh: https://xxxx.supabase.co).';
  } else if (rawAnonKey && anonLooksLikeUrl) {
    configError =
      'SUPABASE_ANON_KEY / VITE_SUPABASE_ANON_KEY tidak valid karena berisi URL.';
  }

  const secretsToUpdate: string[] = [];
  if (!viteUrlValid) secretsToUpdate.push('VITE_SUPABASE_URL');
  if (urlMismatch || !serverUrlValid) secretsToUpdate.push('SUPABASE_URL');
  if (!viteAnonValid) secretsToUpdate.push('VITE_SUPABASE_ANON_KEY');
  if (anonKeyMismatch || !serverAnonValid) {
    secretsToUpdate.push('SUPABASE_ANON_KEY');
  }
  if (!serviceRoleMeta.validForServerBypass) {
    secretsToUpdate.push('SUPABASE_SERVICE_ROLE_KEY');
  }

  return {
    url,
    rawUrl,
    anonKey,
    serviceRoleKey,
    serviceRoleMeta,
    configured: Boolean(url && anonKey),
    hasServiceRoleKey: Boolean(url && serviceRoleKey),
    urlMismatch,
    anonKeyMismatch,
    secretsToUpdate,
    viteHost: normalizedViteUrl ? extractSupabaseHost(normalizedViteUrl) : '',
    serverEnvHost: normalizedServerUrl
      ? extractSupabaseHost(normalizedServerUrl)
      : '',
    configError,
  };
}

export function createServerAnonClient(): SupabaseClient | null {
  const env = getServerSupabaseEnv();
  if (!env.url || !env.anonKey) return null;
  try {
    return createClient(env.url, env.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  } catch {
    return null;
  }
}

export function createServerUserClient(
  accessToken: string
): SupabaseClient | null {
  const env = getServerSupabaseEnv();
  if (!env.url || !env.anonKey || !accessToken) return null;
  try {
    return createClient(env.url, env.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    });
  } catch {
    return null;
  }
}

export function createServerAdminClient(): SupabaseClient | null {
  const env = getServerSupabaseEnv();
  if (
    !env.url ||
    !env.serviceRoleKey ||
    !env.serviceRoleMeta.validForServerBypass
  ) {
    return null;
  }
  try {
    return createClient(env.url, env.serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  } catch {
    return null;
  }
}

export function extractSupabaseHost(rawUrl: string): string {
  if (!rawUrl) return '-';
  try {
    return new URL(rawUrl).host;
  } catch {
    return rawUrl;
  }
}

export function buildSyntheticSipondokEmail(username: string): string {
  const cleaned = username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  return `${cleaned || 'user'}@sipondok.local`;
}
