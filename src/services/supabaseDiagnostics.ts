import {
  probeSupabaseAuthGateway,
  supabase,
  supabaseConfigCheck,
  supabaseConfigError,
  supabaseHost,
  supabaseKeyMasked,
  supabaseUrl,
} from '../lib/supabase';
import type {
  ClientSupabaseDiagnostics,
  ClientTableProbe,
} from '../types/sipondok';

export interface RequiredTableSpec {
  table: string;
  purpose: string;
  keyColumns: string;
}

export const REQUIRED_SIPONDOK_TABLE_SPECS: readonly RequiredTableSpec[] = [
  {
    table: 'profiles',
    purpose: 'Profil pengguna Admin & Wali Santri (terhubung 1:1 ke auth.users)',
    keyColumns:
      'id (uuid PK), nama_lengkap, username (unique), email, no_wa, role, jabatan, foto_profil',
  },
  {
    table: 'santri',
    purpose: 'Master data santri & tautan akun wali (wali_user_id)',
    keyColumns:
      'id (PK), nomor_induk (unique), nama_santri, kelas, nama_wali, no_wa_wali, wali_user_id (FK -> profiles), saldo_tabungan, status_aktif, foto_santri',
  },
  {
    table: 'data_tunggakan',
    purpose: 'Daftar tagihan & status pelunasan/pengiriman santri',
    keyColumns:
      'id (PK), santri_id (FK -> santri), jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal, batas_pembayaran, status_lunas, status_pengiriman',
  },
  {
    table: 'data_pembayaran',
    purpose: 'Riwayat transaksi pembayaran Tunai & Virtual Account BSI',
    keyColumns:
      'id (PK), nomor_kuitansi (unique), santri_id (FK -> santri), tunggakan_id (FK -> data_tunggakan), metode_pembayaran, nominal, tanggal_bayar, status_verifikasi, dicatat_oleh (FK -> profiles)',
  },
  {
    table: 'data_tabungan',
    purpose: 'Buku besar (ledger) mutasi setoran & penarikan tabungan santri',
    keyColumns:
      'id (PK), santri_id (FK -> santri), jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh (FK -> profiles)',
  },
  {
    table: 'log_pengiriman_tunggakan',
    purpose: 'Catatan riwayat pengiriman notifikasi WhatsApp tagihan santri',
    keyColumns:
      'id (PK), tunggakan_id (FK -> data_tunggakan), santri_id (FK -> santri), no_wa_tujuan, tipe_pesan, isi_pesan, status_kirim, dikirim_pada',
  },
  {
    table: 'pengumuman',
    purpose: 'Informasi & pengumuman resmi pesantren untuk Admin dan Wali',
    keyColumns:
      'id (PK), tanggal, judul, isi, kategori, created_by (FK -> profiles)',
  },
] as const;

function buildPendingTables(detail: string): ClientTableProbe[] {
  return REQUIRED_SIPONDOK_TABLE_SPECS.map((spec) => ({
    table: spec.table,
    status: 'error',
    detail,
    purpose: spec.purpose,
    keyColumns: spec.keyColumns,
  }));
}

export async function runFrontendSupabaseDiagnostics(): Promise<ClientSupabaseDiagnostics> {
  const checkedAt = new Date().toISOString();

  const urlStatus = {
    ok: supabaseConfigCheck.urlValid,
    configured: supabaseConfigCheck.rawUrlPresent,
    host: supabaseHost,
    normalizedUrl: supabaseUrl,
    message: supabaseConfigCheck.urlValid
      ? `URL valid (${supabaseHost})`
      : supabaseConfigCheck.urlError ??
        'VITE_SUPABASE_URL belum diisi di Secrets Google AI Studio.',
  };

  const keyStatus = {
    ok: supabaseConfigCheck.keyValid && !supabaseConfigCheck.isForbiddenSecretKey,
    configured: supabaseConfigCheck.rawKeyPresent,
    maskedKey: supabaseKeyMasked,
    isForbiddenSecret: supabaseConfigCheck.isForbiddenSecretKey,
    message: supabaseConfigCheck.isForbiddenSecretKey
      ? 'Ditolak: Jangan gunakan service_role / secret key di frontend!'
      : supabaseConfigCheck.keyValid
        ? `Key terpasang aman (${supabaseKeyMasked})`
        : supabaseConfigCheck.keyError ??
          'VITE_SUPABASE_ANON_KEY belum diisi di Secrets Google AI Studio.',
  };

  if (!urlStatus.ok || !keyStatus.ok || !supabase) {
    const solution = supabaseConfigCheck.isForbiddenSecretKey
      ? 'Buka menu Secrets di Google AI Studio dan ganti VITE_SUPABASE_ANON_KEY dengan Publishable / Anon Key dari Supabase Project Settings → API (bukan service_role/secret key).'
      : 'Buka menu Secrets di Google AI Studio, pastikan VITE_SUPABASE_URL berisi https://PROJECT-REF.supabase.co dan VITE_SUPABASE_ANON_KEY berisi Publishable/Anon Key (jangan tertukar), lalu muat ulang aplikasi.';

    return {
      checkedAt,
      urlStatus,
      keyStatus,
      connectionStatus: {
        ok: false,
        latencyMs: null,
        message:
          supabaseConfigError ??
          'Konfigurasi VITE_SUPABASE_URL atau VITE_SUPABASE_ANON_KEY belum lengkap.',
        solution,
      },
      authStatus: {
        ok: false,
        authenticated: false,
        userEmail: null,
        message: 'Layanan autentikasi belum dapat diuji sebelum URL dan Key valid.',
        solution,
      },
      databaseStatus: {
        ok: false,
        readyCount: 0,
        missingCount: REQUIRED_SIPONDOK_TABLE_SPECS.length,
        errorCount: 0,
        tables: buildPendingTables('Menunggu konfigurasi URL & Key yang valid'),
        message: 'Akses database belum dapat diuji sebelum koneksi Supabase siap.',
        solution,
      },
      overallConnected: false,
      allRequiredTablesExist: false,
    };
  }

  // 1. Uji jangkauan HTTP & validitas API key pada endpoint Supabase Auth
  const startedAt =
    typeof performance !== 'undefined' ? performance.now() : Date.now();
  const gatewayProbe = await probeSupabaseAuthGateway();
  const endedAt =
    typeof performance !== 'undefined' ? performance.now() : Date.now();
  const latencyMs = Math.max(1, Math.round(endedAt - startedAt));

  if (!gatewayProbe.ok) {
    const isRejectedKey =
      gatewayProbe.httpStatus === 401 || gatewayProbe.httpStatus === 403;
    const solution = isRejectedKey
      ? `Periksa kembali VITE_SUPABASE_ANON_KEY (dan SUPABASE_ANON_KEY) di Environment Variables Vercel / Secrets aplikasi, lalu samakan dengan Publishable key / Anon key milik project ${supabaseHost} di Supabase → Project Settings → API Keys (lalu Redeploy jika di Vercel).`
      : 'Pastikan VITE_SUPABASE_URL benar, project Supabase dalam keadaan aktif (tidak paused), dan koneksi internet Anda stabil.';

    return {
      checkedAt,
      urlStatus,
      keyStatus: isRejectedKey
        ? {
            ...keyStatus,
            ok: false,
            message: 'Key ditolak oleh server Supabase (HTTP 401/403).',
          }
        : keyStatus,
      connectionStatus: {
        ok: false,
        latencyMs,
        message: gatewayProbe.error ?? 'Gagal terhubung ke server Supabase.',
        solution,
      },
      authStatus: {
        ok: false,
        authenticated: false,
        userEmail: null,
        message: 'Endpoint Supabase Auth belum merespons dengan sukses.',
        solution,
      },
      databaseStatus: {
        ok: false,
        readyCount: 0,
        missingCount: REQUIRED_SIPONDOK_TABLE_SPECS.length,
        errorCount: REQUIRED_SIPONDOK_TABLE_SPECS.length,
        tables: buildPendingTables('Koneksi ke host Supabase gagal'),
        message: 'Database belum dapat dijangkau.',
        solution,
      },
      overallConnected: false,
      allRequiredTablesExist: false,
    };
  }

  // 2. Uji status sesi autentikasi melalui @supabase/supabase-js
  let authOk = true;
  let authenticated = false;
  let userEmail: string | null = null;
  let authMessage = 'Layanan Supabase Auth aktif (belum ada sesi login).';
  let authSolution: string | undefined;

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      authOk = false;
      authMessage = `Gagal membaca sesi Auth: ${error.message}`;
      authSolution =
        'Periksa pengaturan Authentication di Dashboard Supabase dan pastikan VITE_SUPABASE_ANON_KEY valid.';
    } else if (data.session?.user) {
      authenticated = true;
      userEmail = data.session.user.email ?? data.session.user.id;
      authMessage = `Terautentikasi sebagai ${userEmail}`;
    }
  } catch (err) {
    authOk = false;
    authMessage =
      err instanceof Error
        ? `Kesalahan layanan Auth: ${err.message}`
        : 'Gagal menguji layanan Supabase Auth.';
  }

  // 3. Uji akses database & ketersediaan 7 tabel inti secara read-only
  const tables: ClientTableProbe[] = [];
  let fatalApiError: string | null = null;

  for (const spec of REQUIRED_SIPONDOK_TABLE_SPECS) {
    try {
      const { error, status } = await supabase
        .from(spec.table)
        .select('*', { count: 'exact' })
        .limit(0);

      if (!error && status !== 404) {
        tables.push({
          table: spec.table,
          status: 'ready',
          detail: 'Tabel tersedia & dapat diakses',
          purpose: spec.purpose,
          keyColumns: spec.keyColumns,
        });
      } else if (
        error?.code === '42501' ||
        /permission denied|row-level security/i.test(error?.message ?? '')
      ) {
        tables.push({
          table: spec.table,
          status: 'rls_protected',
          detail: 'Tabel tersedia (terproteksi RLS)',
          purpose: spec.purpose,
          keyColumns: spec.keyColumns,
        });
      } else if (
        status === 404 ||
        error?.code === 'PGRST205' ||
        error?.code === '42P01' ||
        /could not find the table|does not exist|schema cache/i.test(
          error?.message ?? ''
        )
      ) {
        tables.push({
          table: spec.table,
          status: 'missing',
          detail: 'Tabel belum tersedia di database',
          purpose: spec.purpose,
          keyColumns: spec.keyColumns,
        });
      } else if (
        /invalid api key|jwt|unauthorized/i.test(error?.message ?? '')
      ) {
        const msg = error?.message || `HTTP ${status}`;
        fatalApiError = `Akses ditolak oleh API Supabase: ${msg}`;
        tables.push({
          table: spec.table,
          status: 'error',
          detail: msg,
          purpose: spec.purpose,
          keyColumns: spec.keyColumns,
        });
      } else {
        tables.push({
          table: spec.table,
          status: 'error',
          detail: error?.message || `HTTP ${status}`,
          purpose: spec.purpose,
          keyColumns: spec.keyColumns,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengakses endpoint PostgREST.';
      fatalApiError = msg;
      tables.push({
        table: spec.table,
        status: 'error',
        detail: msg,
        purpose: spec.purpose,
        keyColumns: spec.keyColumns,
      });
    }
  }

  const readyCount = tables.filter(
    (t) => t.status === 'ready' || t.status === 'rls_protected'
  ).length;
  const missingCount = tables.filter((t) => t.status === 'missing').length;
  const errorCount = tables.filter((t) => t.status === 'error').length;
  const allRequiredTablesExist =
    !fatalApiError &&
    missingCount === 0 &&
    errorCount === 0 &&
    readyCount === REQUIRED_SIPONDOK_TABLE_SPECS.length;

  let databaseMessage = '';
  let databaseSolution: string | undefined;

  if (fatalApiError) {
    databaseMessage = fatalApiError;
    databaseSolution =
      'Pastikan VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY cocok dengan project Supabase baru Anda dan layanan API Supabase aktif.';
  } else if (allRequiredTablesExist) {
    databaseMessage = `Seluruh ${readyCount} tabel inti SIPONDOK terdeteksi aktif di database.`;
  } else if (missingCount > 0) {
    databaseMessage = `Koneksi ke project Supabase berhasil, namun ${missingCount} dari ${REQUIRED_SIPONDOK_TABLE_SPECS.length} tabel belum tersedia.`;
    databaseSolution =
      'Periksa laporan struktur database di bawah ini, lalu konfirmasikan sebelum menjalankan skrip migrasi SQL di Supabase Dashboard.';
  } else {
    databaseMessage = `Terdapat ${errorCount} tabel mengalami kendala akses.`;
  }

  return {
    checkedAt,
    urlStatus,
    keyStatus,
    connectionStatus: {
      ok: !fatalApiError,
      latencyMs,
      message: fatalApiError
        ? fatalApiError
        : `Terhubung ke ${supabaseHost} (${latencyMs} ms)`,
      solution: fatalApiError ? databaseSolution : undefined,
    },
    authStatus: {
      ok: authOk,
      authenticated,
      userEmail,
      message: authMessage,
      solution: authSolution,
    },
    databaseStatus: {
      ok: !fatalApiError && errorCount === 0,
      readyCount,
      missingCount,
      errorCount,
      tables,
      message: databaseMessage,
      solution: databaseSolution,
    },
    overallConnected: !fatalApiError && authOk,
    allRequiredTablesExist,
  };
}
