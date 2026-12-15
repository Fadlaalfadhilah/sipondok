import type {
  AuthUser,
  DbUserRole,
  GoogleAuthStatus,
  LogPengirimanRow,
  MetodePembayaran,
  NotificationFeedResponse,
  PembayaranRow,
  RekeningBsiSetting,
  SupabaseStatus,
  WaliLinkRequest,
  WaliSantriOption,
  WhatsAppEnqueueResponse,
  WhatsAppIntegrationStatus,
  WhatsAppProcessQueueResponse,
  WhatsAppRetryResponse,
  WhatsAppSettingsConfig,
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

export const googleAuthApi = {
  getStatus: async (origin?: string): Promise<GoogleAuthStatus> => {
    const qs = origin ? `?origin=${encodeURIComponent(origin)}` : '';
    const res = await fetch(`/api/auth/google/status${qs}`);
    if (!res.ok) {
      throw new Error('Gagal memeriksa status Login Google.');
    }
    return res.json() as Promise<GoogleAuthStatus>;
  },

  getAuthUrl: async (
    origin?: string
  ): Promise<{ url: string; redirectUri: string }> => {
    const qs = origin ? `?origin=${encodeURIComponent(origin)}` : '';
    const res = await fetch(`/api/auth/google/url${qs}`);
    const data = (await res.json().catch(() => ({}))) as {
      url?: string;
      redirectUri?: string;
      error?: string;
    };
    if (!res.ok || !data.url) {
      throw new Error(
        data.error || 'Gagal menyiapkan tautan autentikasi Google.'
      );
    }
    return { url: data.url, redirectUri: data.redirectUri || '' };
  },
};

export const supabaseServerApi = {
  getStatus: () => requestJson<SupabaseStatus>('/status'),

  login: (payload: { identifier: string; password: string }) =>
    requestJson<{
      session: { access_token: string; refresh_token: string };
      user: AuthUser | null;
      hasPin?: boolean;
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
      password?: string;
      pin?: string;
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

  getWaliSantriOptions: () =>
    requestJson<{ options: WaliSantriOption[] }>('/wali/santri-options'),

  ensureWaliProfile: (
    accessToken: string,
    payload: {
      nama_lengkap?: string;
      username?: string;
      no_wa?: string;
      santri_id?: number;
    }
  ) =>
    requestJson<{
      user: AuthUser;
      hasPin?: boolean;
      linkedSantri?: {
        id: number;
        nomor_induk: string;
        nama_santri: string;
        kelas: string;
      } | null;
      linkNotice?: string;
    }>('/wali/ensure-profile', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),

  getWaliPinStatus: (accessToken: string) =>
    requestJson<{
      role: string;
      hasPin: boolean;
      linkedCount?: number;
      hasNoWa?: boolean;
    }>('/wali/pin-status', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }),

  completeWaliOnboarding: (
    accessToken: string,
    payload: {
      nama_lengkap: string;
      username?: string;
      no_wa: string;
      email?: string;
      santri_id?: number;
      pin: string;
      confirmPin: string;
    }
  ) =>
    requestJson<{
      ok: boolean;
      hasPin: boolean;
      user: AuthUser;
      linkedSantri?: {
        id: number;
        nomor_induk: string;
        nama_santri: string;
        kelas: string;
      } | null;
    }>('/wali/complete-onboarding', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),

  registerWaliWithPin: (payload: {
    nama_lengkap: string;
    username?: string;
    email?: string;
    no_wa: string;
    santri_id: number;
    pin: string;
    confirmPin: string;
  }) =>
    requestJson<{
      session: { access_token: string; refresh_token: string };
      user: AuthUser;
      hasPin: boolean;
      linkedSantri?: {
        id: number;
        nomor_induk: string;
        nama_santri: string;
        kelas: string;
      } | null;
    }>('/wali/register-pin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  setWaliPin: (
    accessToken: string,
    payload: {
      pin: string;
      confirmPin: string;
      currentPin?: string;
      mode?: 'initial' | 'change' | 'reset_verified';
    }
  ) =>
    requestJson<{ ok: boolean; hasPin: boolean }>('/wali/set-pin', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),

  loginWithWaliPin: (payload: { pin: string; identifier?: string }) =>
    requestJson<{
      session: { access_token: string; refresh_token: string };
      user: AuthUser;
      hasPin: boolean;
    }>('/wali/login-pin', {
      method: 'POST',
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

  adminResetWaliPin: (accessToken: string, userId: string) =>
    requestJson<{ ok: boolean; message: string }>(
      `/admin/users/${encodeURIComponent(userId)}/reset-pin`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    ),

  getPaymentSettings: (accessToken: string) =>
    requestJson<RekeningBsiSetting>('/payment-settings', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }),

  updatePaymentSettings: (
    accessToken: string,
    payload: {
      nama_bank: string;
      nomor_rekening: string;
      atas_nama: string;
      keterangan: string;
    }
  ) =>
    requestJson<RekeningBsiSetting>('/admin/payment-settings', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),

  submitWaliPembayaran: (
    accessToken: string,
    payload: {
      santri_id: number;
      tunggakan_id: number;
      metode_pembayaran: Extract<MetodePembayaran, 'Tunai' | 'Transfer BSI'>;
      nominal: number;
      tanggal_bayar: string;
      catatan_wali?: string;
      proof?: {
        fileBase64: string;
        fileName?: string;
        mimeType?: string;
      } | null;
    }
  ) =>
    requestJson<PembayaranRow>('/wali/pembayaran', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),

  verifyPembayaran: (
    accessToken: string,
    pembayaranId: number,
    payload: {
      decision: 'sah' | 'ditolak';
      alasan_penolakan?: string;
    }
  ) =>
    requestJson<PembayaranRow>(`/admin/pembayaran/${pembayaranId}/verify`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),

  getPembayaranProofUrl: (accessToken: string, pembayaranId: number) =>
    requestJson<{ signedUrl: string; path: string }>(
      `/pembayaran/${pembayaranId}/proof-url`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    ),

  getNotifications: (accessToken: string) =>
    requestJson<NotificationFeedResponse>('/notifications', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }),

  markNotificationsRead: (accessToken: string, notificationIds: string[]) =>
    requestJson<{
      ok: boolean;
      persisted: boolean;
      migrationRequired?: boolean;
      markedCount: number;
      readIds?: string[];
    }>('/notifications/read', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ notificationIds }),
    }),

  getWhatsAppStatus: (accessToken: string, liveCheck = false) =>
    requestJson<WhatsAppIntegrationStatus>(
      `/admin/whatsapp/status${liveCheck ? '?live=1' : ''}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    ),

  updateWhatsAppSettings: (
    accessToken: string,
    payload: {
      template_name: string;
      template_language: string;
      catatan_kepatuhan: string;
      batch_size: number;
    }
  ) =>
    requestJson<WhatsAppSettingsConfig>('/admin/whatsapp/settings', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),

  enqueueWhatsAppReminders: (
    accessToken: string,
    payload: {
      tunggakan_ids: number[];
      tipe_pesan: 'informasi_bulanan' | 'pengingat_otomatis';
      opt_in_confirmed: boolean;
    }
  ) =>
    requestJson<WhatsAppEnqueueResponse>('/admin/whatsapp/enqueue', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    }),

  processWhatsAppQueue: (
    accessToken: string,
    payload?: { batch_id?: string; limit?: number }
  ) =>
    requestJson<WhatsAppProcessQueueResponse>(
      '/admin/whatsapp/process-queue',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload ?? {}),
      }
    ),

  getWhatsAppLogs: (
    accessToken: string,
    params?: { status?: string; limit?: number }
  ) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ logs: LogPengirimanRow[] }>(
      `/admin/whatsapp/logs${suffix}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
  },

  retryWhatsAppLog: (accessToken: string, logId: number) =>
    requestJson<WhatsAppRetryResponse>(`/admin/whatsapp/retry/${logId}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }),
};

