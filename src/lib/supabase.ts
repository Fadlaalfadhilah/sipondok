import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseClientConfigCheck {
  ok: boolean;
  url: string;
  anonKey: string;
  rawUrlPresent: boolean;
  rawKeyPresent: boolean;
  urlValid: boolean;
  keyValid: boolean;
  isForbiddenSecretKey: boolean;
  error: string | null;
  urlError: string | null;
  keyError: string | null;
}

function cleanEnvValue(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .replace(/^(?:VITE_)?SUPABASE_(?:URL|ANON_KEY)\s*=\s*/i, '')
    .trim()
    .replace(/^[`'"\u201C\u201D\u2018\u2019]+|[`'"\u201C\u201D\u2018\u2019]+$/g, '')
    .trim();
}

function normalizeCandidateSupabaseUrl(value: string): string {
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
  const candidate = normalizeCandidateSupabaseUrl(value);
  if (!candidate) return false;
  try {
    const parsed = new URL(candidate);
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

export function normalizeSupabaseProjectUrl(value: string): string {
  const candidate = normalizeCandidateSupabaseUrl(value);
  try {
    const parsed = new URL(candidate);
    if (/^\/rest\/v1\/?$/i.test(parsed.pathname)) {
      return parsed.origin;
    }
    return candidate.replace(/\/+$/, '');
  } catch {
    return candidate;
  }
}

export function extractSupabaseHostFromUrl(value: string): string {
  if (!value) return '-';
  try {
    return new URL(value).host;
  } catch {
    return '-';
  }
}

function decodeBase64UrlToString(segment: string): string {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(
    normalized.length + ((4 - (normalized.length % 4)) % 4),
    '='
  );
  if (typeof globalThis.atob === 'function') {
    return globalThis.atob(padded);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function detectServiceRoleKey(key: string): boolean {
  if (!key) return false;
  const trimmed = key.trim();
  if (/^sb_secret_/i.test(trimmed)) {
    return true;
  }
  const parts = trimmed.split('.');
  if (parts.length === 3 && parts[1]) {
    try {
      const jsonText = decodeBase64UrlToString(parts[1]);
      const payload = JSON.parse(jsonText) as { role?: unknown };
      if (payload && payload.role === 'service_role') {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export function maskSupabaseKey(key: string): string {
  const trimmed = cleanEnvValue(key);
  if (!trimmed) return 'Belum diisi';
  if (trimmed.length <= 14) {
    return `${trimmed.slice(0, 4)}••••`;
  }
  return `${trimmed.slice(0, 12)}••••${trimmed.slice(-4)}`;
}

export function validateSupabaseClientConfig(
  rawUrlInput: unknown,
  rawAnonKeyInput: unknown
): SupabaseClientConfigCheck {
  const rawUrl = cleanEnvValue(rawUrlInput);
  const rawAnonKey = cleanEnvValue(rawAnonKeyInput);
  const rawUrlPresent = Boolean(rawUrl);
  const rawKeyPresent = Boolean(rawAnonKey);

  if (!rawUrl && !rawAnonKey) {
    return {
      ok: false,
      url: '',
      anonKey: '',
      rawUrlPresent: false,
      rawKeyPresent: false,
      urlValid: false,
      keyValid: false,
      isForbiddenSecretKey: false,
      error: null,
      urlError: 'VITE_SUPABASE_URL belum diisi.',
      keyError: 'VITE_SUPABASE_ANON_KEY belum diisi.',
    };
  }

  const urlValid = isValidSupabaseHttpUrl(rawUrl);
  const anonLooksLikeUrl = isValidSupabaseHttpUrl(rawAnonKey);
  const anonHasWhitespace = /\s/.test(rawAnonKey);
  const isForbiddenSecretKey = detectServiceRoleKey(rawAnonKey);
  const keyValid =
    Boolean(rawAnonKey) &&
    !anonLooksLikeUrl &&
    !anonHasWhitespace &&
    !isForbiddenSecretKey;

  if (!urlValid && anonLooksLikeUrl) {
    const msg =
      'Nilai VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY tertukar. Pastikan VITE_SUPABASE_URL berisi URL project (https://xxxx.supabase.co tanpa /rest/v1/) dan VITE_SUPABASE_ANON_KEY berisi anon/publishable key.';
    return {
      ok: false,
      url: '',
      anonKey: '',
      rawUrlPresent,
      rawKeyPresent,
      urlValid: false,
      keyValid: false,
      isForbiddenSecretKey: false,
      error: msg,
      urlError: 'VITE_SUPABASE_URL berisi key, bukan URL project Supabase.',
      keyError: 'VITE_SUPABASE_ANON_KEY berisi URL, bukan publishable/anon key.',
    };
  }

  if (isForbiddenSecretKey) {
    const msg =
      'VITE_SUPABASE_ANON_KEY tidak boleh menggunakan service_role atau secret key! Segera ganti dengan Publishable Key / Anon Key agar aman di frontend.';
    return {
      ok: false,
      url: urlValid ? normalizeSupabaseProjectUrl(rawUrl) : '',
      anonKey: '',
      rawUrlPresent,
      rawKeyPresent,
      urlValid,
      keyValid: false,
      isForbiddenSecretKey: true,
      error: msg,
      urlError: urlValid
        ? null
        : rawUrl
          ? 'VITE_SUPABASE_URL tidak valid.'
          : 'VITE_SUPABASE_URL belum diisi.',
      keyError: msg,
    };
  }

  if (!urlValid) {
    const safePreview =
      rawUrl.length > 48 ? `${rawUrl.slice(0, 45)}...` : rawUrl;
    let msg =
      'VITE_SUPABASE_URL belum diisi di Environment Variables / Secrets.';
    if (rawUrl) {
      if (/^postgres(?:ql)?:\/\//i.test(rawUrl)) {
        msg =
          'VITE_SUPABASE_URL tidak valid karena berisi Connection String PostgreSQL (postgresql://...). Salin "Project URL" (https://xxxx.supabase.co) dari Supabase → Project Settings → Data API.';
      } else if (/^[a-z0-9]{15,30}$/i.test(rawUrl)) {
        msg = `VITE_SUPABASE_URL tidak valid karena hanya berisi Project ID ("${rawUrl}"). Ubah menjadi "https://${rawUrl}.supabase.co".`;
      } else if (/[<>]|your-project-ref|project-ref/i.test(rawUrl)) {
        msg = `VITE_SUPABASE_URL tidak valid karena masih berupa placeholder ("${safePreview}"). Ganti dengan Project URL asli dari Supabase.`;
      } else {
        msg = `VITE_SUPABASE_URL tidak valid (nilai terbaca: "${safePreview}"). Harus berupa URL HTTP/HTTPS yang benar (contoh: https://xxxx.supabase.co).`;
      }
    }
    return {
      ok: false,
      url: '',
      anonKey: keyValid ? rawAnonKey : '',
      rawUrlPresent,
      rawKeyPresent,
      urlValid: false,
      keyValid,
      isForbiddenSecretKey: false,
      error: msg,
      urlError: msg,
      keyError: rawAnonKey
        ? anonLooksLikeUrl
          ? 'VITE_SUPABASE_ANON_KEY tidak valid karena berisi URL.'
          : null
        : 'VITE_SUPABASE_ANON_KEY belum diisi.',
    };
  }

  if (!rawAnonKey) {
    const msg =
      'VITE_SUPABASE_ANON_KEY belum diisi di Secrets Google AI Studio / .env.';
    return {
      ok: false,
      url: normalizeSupabaseProjectUrl(rawUrl),
      anonKey: '',
      rawUrlPresent,
      rawKeyPresent,
      urlValid: true,
      keyValid: false,
      isForbiddenSecretKey: false,
      error: msg,
      urlError: null,
      keyError: msg,
    };
  }

  if (anonLooksLikeUrl) {
    const msg =
      'VITE_SUPABASE_ANON_KEY tidak valid karena berisi URL, bukan anon/publishable key Supabase.';
    return {
      ok: false,
      url: normalizeSupabaseProjectUrl(rawUrl),
      anonKey: '',
      rawUrlPresent,
      rawKeyPresent,
      urlValid: true,
      keyValid: false,
      isForbiddenSecretKey: false,
      error: msg,
      urlError: null,
      keyError: msg,
    };
  }

  if (anonHasWhitespace) {
    const msg =
      'VITE_SUPABASE_ANON_KEY mengandung spasi atau baris baru akibat copy-paste. Salin ulang Publishable / Anon Key tanpa spasi.';
    return {
      ok: false,
      url: normalizeSupabaseProjectUrl(rawUrl),
      anonKey: '',
      rawUrlPresent,
      rawKeyPresent,
      urlValid: true,
      keyValid: false,
      isForbiddenSecretKey: false,
      error: msg,
      urlError: null,
      keyError: msg,
    };
  }

  return {
    ok: true,
    url: normalizeSupabaseProjectUrl(rawUrl),
    anonKey: rawAnonKey,
    rawUrlPresent,
    rawKeyPresent,
    urlValid: true,
    keyValid: true,
    isForbiddenSecretKey: false,
    error: null,
    urlError: null,
    keyError: null,
  };
}

const runtimePublicConfig = (
  globalThis as {
    __SIPONDOK_PUBLIC_CONFIG__?: { url?: unknown; anonKey?: unknown };
  }
).__SIPONDOK_PUBLIC_CONFIG__;

const viteUrlValue = cleanEnvValue(
  (import.meta as ImportMeta & { env?: Record<string, unknown> }).env
    ?.VITE_SUPABASE_URL
);
const viteAnonKeyValue = cleanEnvValue(
  (import.meta as ImportMeta & { env?: Record<string, unknown> }).env
    ?.VITE_SUPABASE_ANON_KEY
);
const runtimeUrlValue = cleanEnvValue(runtimePublicConfig?.url);
const runtimeAnonKeyValue = cleanEnvValue(runtimePublicConfig?.anonKey);

const selectedRawUrl = isValidSupabaseHttpUrl(viteUrlValue)
  ? viteUrlValue
  : isValidSupabaseHttpUrl(runtimeUrlValue)
    ? runtimeUrlValue
    : viteUrlValue || runtimeUrlValue;

const selectedRawAnonKey =
  viteAnonKeyValue &&
  !isValidSupabaseHttpUrl(viteAnonKeyValue) &&
  !detectServiceRoleKey(viteAnonKeyValue)
    ? viteAnonKeyValue
    : runtimeAnonKeyValue &&
        !isValidSupabaseHttpUrl(runtimeAnonKeyValue) &&
        !detectServiceRoleKey(runtimeAnonKeyValue)
      ? runtimeAnonKeyValue
      : viteAnonKeyValue || runtimeAnonKeyValue;

const configCheck = validateSupabaseClientConfig(
  selectedRawUrl,
  selectedRawAnonKey
);

let clientInstance: SupabaseClient | null = null;
let runtimeInitError: string | null = configCheck.error;

if (configCheck.ok) {
  try {
    clientInstance = createClient(configCheck.url, configCheck.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  } catch (err) {
    clientInstance = null;
    runtimeInitError =
      err instanceof Error
        ? err.message
        : 'Gagal menginisialisasi klien Supabase.';
  }
}

export const supabaseUrl = configCheck.url;
export const supabaseHost = extractSupabaseHostFromUrl(configCheck.url);
export const supabaseKeyMasked = configCheck.isForbiddenSecretKey
  ? 'DITOLAK (service_role / secret key)'
  : configCheck.keyValid
    ? maskSupabaseKey(configCheck.anonKey)
    : configCheck.rawKeyPresent
      ? 'Format key tidak valid'
      : 'Belum diisi';
export const supabaseConfigCheck = {
  ok: configCheck.ok && Boolean(clientInstance),
  rawUrlPresent: configCheck.rawUrlPresent,
  rawKeyPresent: configCheck.rawKeyPresent,
  urlValid: configCheck.urlValid,
  keyValid: configCheck.keyValid,
  isForbiddenSecretKey: configCheck.isForbiddenSecretKey,
  urlError: configCheck.urlError,
  keyError: configCheck.keyError,
};
export const supabaseConfigError = runtimeInitError;
export const isSupabaseConfigured = Boolean(clientInstance);
export const supabase: SupabaseClient | null = clientInstance;

export async function probeSupabaseAuthGateway(): Promise<{
  ok: boolean;
  httpStatus: number | null;
  error?: string;
}> {
  if (!configCheck.ok || !configCheck.url || !configCheck.anonKey) {
    return {
      ok: false,
      httpStatus: null,
      error:
        runtimeInitError ??
        'VITE_SUPABASE_URL atau VITE_SUPABASE_ANON_KEY belum valid.',
    };
  }

  try {
    const headers: Record<string, string> = {
      apikey: configCheck.anonKey,
    };
    if (!/^sb_(?:publishable|secret)_/i.test(configCheck.anonKey)) {
      headers.Authorization = `Bearer ${configCheck.anonKey}`;
    }
    const response = await fetch(`${configCheck.url}/auth/v1/settings`, {
      method: 'GET',
      headers,
    });

    if (response.ok) {
      return { ok: true, httpStatus: response.status };
    }

    const bodyText = await response.text().catch(() => '');
    return {
      ok: false,
      httpStatus: response.status,
      error:
        response.status === 401 || response.status === 403
          ? 'API key ditolak oleh Supabase (HTTP ' +
            response.status +
            '). Pastikan VITE_SUPABASE_ANON_KEY sesuai dengan project URL.'
          : bodyText || `Gateway Supabase mengembalikan status HTTP ${response.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: null,
      error:
        err instanceof Error
          ? err.message
          : 'Gagal menghubungi endpoint Supabase.',
    };
  }
}

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      supabaseConfigError ??
        'Konfigurasi Supabase belum diisi. Lengkapi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY melalui Secrets Google AI Studio atau file .env lalu muat ulang aplikasi.'
    );
  }
  return supabase;
}
