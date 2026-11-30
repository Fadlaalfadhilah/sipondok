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

export function getServerSupabaseEnv() {
  const url =
    process.env.SUPABASE_URL?.trim() ||
    process.env.VITE_SUPABASE_URL?.trim() ||
    '';
  const anonKey =
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
    '';
  // Service Role Key WAJIB hanya dari variabel non-VITE di server
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';

  return {
    url,
    anonKey,
    serviceRoleKey,
    configured: Boolean(url && anonKey),
    hasServiceRoleKey: Boolean(url && serviceRoleKey),
  };
}

export function createServerAnonClient(): SupabaseClient | null {
  const env = getServerSupabaseEnv();
  if (!env.url || !env.anonKey) return null;
  return createClient(env.url, env.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function createServerAdminClient(): SupabaseClient | null {
  const env = getServerSupabaseEnv();
  if (!env.url || !env.serviceRoleKey) return null;
  return createClient(env.url, env.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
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
