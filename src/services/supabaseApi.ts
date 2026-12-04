import type {
  AuthUser,
  DbUserRole,
  SupabaseStatus,
  WaliLinkRequest,
} from '../types/sipondok';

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

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = (
    isJson ? await res.json().catch(() => ({})) : {}
  ) as {
    error?: string;
    technicalDetails?: string;
  } & T;
  if (!res.ok) {
    const baseMsg =
      data.error ||
      (!isJson && res.status === 404
        ? 'Endpoint backend /api/supabase belum aktif di server hosting (404). Pastikan fungsi serverless api/index.ts dan vercel.json ikut ter-deploy.'
        : `Permintaan server gagal (${res.status})`);
    const fullMsg =
      data.technicalDetails && !baseMsg.includes(data.technicalDetails)
        ? `${baseMsg} [Detail teknis: ${data.technicalDetails}]`
        : baseMsg;
    throw new Error(fullMsg);
  }
  return data;
}

export const supabaseServerApi = {
  getStatus: () => requestJson<SupabaseStatus>('/status'),

  login: (payload: { identifier: string; password: string }) =>
    requestJson<{
      session: { access_token: string; refresh_token: string };
      user: AuthUser | null;
      needsProfileCompletion?: boolean;
      authUser?: {
        id: string;
        email: string | null;
        user_metadata?: Record<string, unknown>;
      };
    }>('/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  completeFirstAdmin: (
    accessToken: string,
    payload: {
      nama_lengkap: string;
      username: string;
      no_wa?: string;
      jabatan?: string;
    }
  ) =>
    requestJson<{ user: AuthUser }>('/complete-first-admin', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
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
      requiresEmailConfirmation?: boolean;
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

  seedDemo: (accessToken: string) =>
    requestJson<{
      ok: boolean;
      counts: {
        santriInserted: number;
        tunggakanInserted: number;
        pembayaranInserted: number;
        tabunganInserted: number;
        logInserted: number;
        pengumumanInserted: number;
      };
    }>('/seed-demo', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }),

  validateWaliUsername: (username: string) =>
    requestJson<{ available: boolean; error?: string }>(
      '/wali/validate-username',
      {
        method: 'POST',
        body: JSON.stringify({ username }),
      }
    ),

  ensureWaliProfile: (
    accessToken: string,
    payload: {
      nama_lengkap?: string;
      username?: string;
      no_wa?: string;
    }
  ) =>
    requestJson<{ user: AuthUser }>('/wali/ensure-profile', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),

  getWaliLinkRequests: (accessToken: string) =>
    requestJson<{ requests: WaliLinkRequest[] }>('/wali/link-requests', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }),

  submitWaliLinkRequest: (
    accessToken: string,
    payload: {
      nomor_induk: string;
      kode_verifikasi?: string;
      catatan_wali?: string;
    }
  ) =>
    requestJson<{
      status: 'menunggu' | 'disetujui';
      linked: boolean;
      request: WaliLinkRequest;
      message: string;
    }>('/wali/link-request', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),

  generateSantriVerificationCode: (accessToken: string, santriId: number) =>
    requestJson<{
      id: number;
      nomor_induk: string;
      nama_santri: string;
      kode_verifikasi: string;
      kode_verifikasi_dibuat_pada: string;
    }>(`/admin/santri/${santriId}/verification-code`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }),

  getAdminWaliRequests: (accessToken: string) =>
    requestJson<{ requests: WaliLinkRequest[] }>('/admin/wali-requests', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }),

  decideWaliRequest: (
    accessToken: string,
    requestId: number,
    payload: {
      decision: 'disetujui' | 'ditolak';
      catatan_admin?: string;
    }
  ) =>
    requestJson<{ request: WaliLinkRequest }>(
      `/admin/wali-requests/${requestId}/decision`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload),
      }
    ),
};
