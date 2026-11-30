import type { AuthUser, DbUserRole, SupabaseStatus } from '../types/sipondok';

async function requestJson<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(`/api/supabase${path}`, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Permintaan server gagal (${res.status})`);
  }
  return data;
}

export const supabaseServerApi = {
  getStatus: () => requestJson<SupabaseStatus>('/status'),

  login: (payload: { identifier: string; password: string }) =>
    requestJson<{
      session: { access_token: string; refresh_token: string };
      user: AuthUser;
    }>('/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  setupFirstAdmin: (payload: {
    nama_lengkap: string;
    username: string;
    email?: string;
    no_wa?: string;
    password: string;
  }) =>
    requestJson<{
      session: { access_token: string; refresh_token: string } | null;
      user: AuthUser;
    }>('/setup-first-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createUser: (
    accessToken: string,
    payload: {
      nama_lengkap: string;
      username: string;
      email?: string;
      no_wa?: string;
      password: string;
      role: DbUserRole;
      jabatan?: string;
      santri_id?: number;
    }
  ) =>
    requestJson<{ user: AuthUser }>('/users', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),
};
