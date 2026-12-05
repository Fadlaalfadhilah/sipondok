import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  KeyRound,
  Link2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Table2,
  UserCheck,
} from 'lucide-react';
import { useToast } from '../../components/ui/ToastProvider';
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import { runFrontendSupabaseDiagnostics } from '../../services/supabaseDiagnostics';
import type {
  ClientSupabaseDiagnostics,
  SupabaseStatus,
} from '../../types/sipondok';

interface PengaturanDatabasePageProps {
  initialDiagnostics?: ClientSupabaseDiagnostics | null;
  onStatusChange?: (status: SupabaseStatus) => void;
  onDiagnosticsChange?: (diagnostics: ClientSupabaseDiagnostics) => void;
}

export function PengaturanDatabasePage({
  initialDiagnostics = null,
  onStatusChange,
  onDiagnosticsChange,
}: PengaturanDatabasePageProps) {
  const { showToast } = useToast();
  const [diag, setDiag] = useState<ClientSupabaseDiagnostics | null>(
    initialDiagnostics
  );
  const [serverStatus, setServerStatus] = useState<SupabaseStatus | null>(null);
  const [loading, setLoading] = useState(!initialDiagnostics);
  const [errorMsg, setErrorMsg] = useState('');
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [seedSummary, setSeedSummary] = useState('');

  async function handleSeedDemo() {
    if (!supabase) {
      setErrorMsg('Konfigurasi klien Supabase belum lengkap.');
      return;
    }
    setSeedingDemo(true);
    setErrorMsg('');
    setSeedSummary('');
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error(
          'Sesi login Admin tidak ditemukan. Silakan login ulang terlebih dahulu.'
        );
      }
      const res = await supabaseServerApi.seedDemo(session.access_token);
      const c = res.counts;
      const totalInserted =
        c.santriInserted +
        c.tunggakanInserted +
        c.pembayaranInserted +
        c.tabunganInserted +
        c.logInserted +
        c.pengumumanInserted;
      const summaryText =
        totalInserted > 0
          ? `Berhasil menambahkan ${c.santriInserted} santri, ${c.tunggakanInserted} tunggakan, ${c.pembayaranInserted} pembayaran, ${c.tabunganInserted} mutasi tabungan, ${c.logInserted} log pengiriman, dan ${c.pengumumanInserted} pengumuman DATA DEMO.`
          : 'Seluruh data demo (santri 20261001–20261005 dan transaksi terkait) sudah tersedia di database (tidak ada duplikasi).';
      setSeedSummary(summaryText);
      showToast({
        variant: 'success',
        title: 'Data Demo Siap',
        message: summaryText,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengisi data demo ke database Supabase.';
      setErrorMsg(msg);
      showToast({
        variant: 'error',
        title: 'Gagal Mengisi Data Demo',
        message: msg,
      });
    } finally {
      setSeedingDemo(false);
    }
  }

  async function loadStatus() {
    setLoading(true);
    setErrorMsg('');
    try {
      const [clientResult, srvResult] = await Promise.all([
        runFrontendSupabaseDiagnostics(),
        supabaseServerApi.getStatus().catch(() => null),
      ]);
      setDiag(clientResult);
      onDiagnosticsChange?.(clientResult);
      if (srvResult) {
        setServerStatus(srvResult);
        onStatusChange?.(srvResult);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memeriksa status koneksi Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!initialDiagnostics) {
      void loadStatus();
    } else {
      void supabaseServerApi
        .getStatus()
        .then((srvResult) => {
          setServerStatus(srvResult);
          onStatusChange?.(srvResult);
        })
        .catch(() => undefined);
    }
  }, []);

  const serverHostMismatch =
    Boolean(diag?.urlStatus.ok) &&
    Boolean(serverStatus?.configured) &&
    serverStatus?.config.supabaseHost !== '-' &&
    serverStatus?.config.supabaseHost !== diag?.urlStatus.host;

  const activeAlertMessage =
    !diag?.urlStatus.ok || !diag?.keyStatus.ok
      ? diag?.connectionStatus.message
      : !diag?.connectionStatus.ok
        ? diag.connectionStatus.message
        : !diag?.authStatus.ok
          ? diag.authStatus.message
          : !diag?.allRequiredTablesExist
            ? diag.databaseStatus.message
            : null;

  const activeSolution =
    diag?.connectionStatus.solution ??
    diag?.authStatus.solution ??
    diag?.databaseStatus.solution;

  return (
    <div className="min-w-0 space-y-6">
      {/* 1. Status Koneksi Supabase (5 Indikator + Pemeriksaan 7 Tabel) */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div aria-hidden="true" className="pondok-accent-line h-1 w-full" />
        <div className="p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/45 bg-[#123D32] text-[#F8F5ED] shadow-xs">
                <Database className="h-5 w-5 text-[#C6A66B]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#762F3B] dark:text-[#E89AA6]">
                  Diagnostik Infrastruktur
                </p>
                <h2 className="text-base font-bold text-[#252822] dark:text-[#F8F5ED]">
                  Status Koneksi Supabase (Frontend Client Diagnostics)
                </h2>
                <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  Pengujian langsung dari browser menggunakan{' '}
                  <code className="rounded bg-[#F2ECE0] px-1.5 py-0.5 text-[11px] font-semibold text-[#123D32] dark:bg-[#16473A] dark:text-[#F8F5ED]">
                    @supabase/supabase-js
                  </code>{' '}
                  dengan{' '}
                  <code className="rounded bg-[#F2ECE0] px-1.5 py-0.5 text-[11px] font-semibold text-[#123D32] dark:bg-[#16473A] dark:text-[#F8F5ED]">
                    VITE_SUPABASE_URL
                  </code>{' '}
                  dan{' '}
                  <code className="rounded bg-[#F2ECE0] px-1.5 py-0.5 text-[11px] font-semibold text-[#123D32] dark:bg-[#16473A] dark:text-[#F8F5ED]">
                    VITE_SUPABASE_ANON_KEY
                  </code>
                  .
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void loadStatus()}
              disabled={loading}
              className="luxury-btn-outline inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#123D32] dark:text-[#C6A66B] ${
                  loading ? 'animate-spin' : ''
                }`}
              />
              <span>{loading ? 'Menguji...' : 'Periksa Ulang'}</span>
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-[#762F3B]/35 bg-[#FDF5F6] px-4 py-3 text-xs font-medium text-[#762F3B] dark:border-[#E89AA6]/35 dark:bg-[#762F3B]/25 dark:text-[#F4D0D6]"
            >
              {errorMsg}
            </div>
          )}

          {diag && (
            <div className="mt-5 space-y-5">
              {/* 5 Kartu Status Wajib */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                {/* 1. Status Konfigurasi URL */}
                <div className="luxury-surface-soft min-w-0 rounded-xl p-4">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[#5A5C52] dark:text-[#C9C2B0]">
                    <Link2 className="h-3.5 w-3.5 shrink-0 text-[#C6A66B]" aria-hidden="true" />
                    <span>1. Status Konfigurasi URL</span>
                  </p>
                  {diag.urlStatus.ok ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#123D32] dark:text-[#9ED8BE]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Valid &amp; Terpasang</span>
                    </p>
                  ) : (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#762F3B] dark:text-[#E89AA6]">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>
                        {diag.urlStatus.configured ? 'URL Tidak Valid' : 'Belum Diisi'}
                      </span>
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] leading-snug text-[#5A5C52] break-words dark:text-[#C9C2B0]">
                    {diag.urlStatus.ok ? diag.urlStatus.host : diag.urlStatus.message}
                  </p>
                </div>

                {/* 2. Status Konfigurasi Key */}
                <div className="luxury-surface-soft min-w-0 rounded-xl p-4">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[#5A5C52] dark:text-[#C9C2B0]">
                    <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#C6A66B]" aria-hidden="true" />
                    <span>2. Status Konfigurasi Key</span>
                  </p>
                  {diag.keyStatus.ok ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#123D32] dark:text-[#9ED8BE]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Publishable / Anon Key Siap</span>
                    </p>
                  ) : (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#762F3B] dark:text-[#E89AA6]">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>
                        {diag.keyStatus.isForbiddenSecret
                          ? 'Ditolak (Service Role)'
                          : diag.keyStatus.configured
                            ? 'Key Tidak Valid'
                            : 'Belum Diisi'}
                      </span>
                    </p>
                  )}
                  <p className="tabular-nums mt-1.5 text-[11px] leading-snug text-[#5A5C52] break-words dark:text-[#C9C2B0]">
                    {diag.keyStatus.maskedKey}
                  </p>
                </div>

                {/* 3. Status Koneksi Supabase */}
                <div className="luxury-surface-soft min-w-0 rounded-xl p-4">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[#5A5C52] dark:text-[#C9C2B0]">
                    <Database className="h-3.5 w-3.5 shrink-0 text-[#C6A66B]" aria-hidden="true" />
                    <span>3. Status Koneksi Supabase</span>
                  </p>
                  {diag.connectionStatus.ok ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#123D32] dark:text-[#9ED8BE]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Terhubung</span>
                    </p>
                  ) : (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#9A742E] dark:text-[#E5C98B]">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>Gagal Terhubung</span>
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] leading-snug text-[#5A5C52] break-words dark:text-[#C9C2B0]">
                    {diag.connectionStatus.message}
                  </p>
                </div>

                {/* 4. Status Autentikasi */}
                <div className="luxury-surface-soft min-w-0 rounded-xl p-4">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[#5A5C52] dark:text-[#C9C2B0]">
                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#C6A66B]" aria-hidden="true" />
                    <span>4. Status Autentikasi</span>
                  </p>
                  {diag.authStatus.ok ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#123D32] dark:text-[#9ED8BE]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        {diag.authStatus.authenticated
                          ? 'Sesi Login Aktif'
                          : 'Layanan Auth Aktif'}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#9A742E] dark:text-[#E5C98B]">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>Belum Tersedia</span>
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] leading-snug text-[#5A5C52] break-words dark:text-[#C9C2B0]">
                    {diag.authStatus.message}
                  </p>
                </div>

                {/* 5. Status Akses Database */}
                <div className="luxury-surface-soft min-w-0 rounded-xl p-4 sm:col-span-2">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[#5A5C52] dark:text-[#C9C2B0]">
                    <Table2 className="h-3.5 w-3.5 shrink-0 text-[#C6A66B]" aria-hidden="true" />
                    <span>5. Status Akses Database</span>
                  </p>
                  {diag.allRequiredTablesExist ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#123D32] dark:text-[#9ED8BE]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span className="tabular-nums">
                        7/7 Tabel SIPONDOK Tersedia &amp; Siap
                      </span>
                    </p>
                  ) : diag.connectionStatus.ok ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#9A742E] dark:text-[#E5C98B]">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span className="tabular-nums">
                        {diag.databaseStatus.readyCount}/
                        {diag.databaseStatus.tables.length} Tabel Tersedia (Menunggu
                        Konfirmasi Schema)
                      </span>
                    </p>
                  ) : (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#762F3B] dark:text-[#E89AA6]">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>Database Belum Dapat Diakses</span>
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                    {diag.databaseStatus.message}
                  </p>
                </div>
              </div>

              {/* Banner Error / Solusi */}
              {activeAlertMessage && (
                <div
                  role="alert"
                  className="space-y-1.5 rounded-xl border border-[#C6A66B]/50 bg-[#FBF6EA] px-4 py-3 text-xs text-[#5C4317] dark:border-[#C6A66B]/40 dark:bg-[#194B3C]/75 dark:text-[#F4E3BD]"
                >
                  <p>
                    <span className="font-bold">Diagnosa:</span>{' '}
                    {activeAlertMessage}
                  </p>
                  {activeSolution && (
                    <p className="opacity-90">
                      <span className="font-bold">Solusi:</span> {activeSolution}
                    </p>
                  )}
                </div>
              )}

              {/* Info sinkronisasi server-side (hanya tampil bila ada error sinkronisasi nyata) */}
              {(serverHostMismatch ||
                serverStatus?.configSync?.urlMismatch ||
                serverStatus?.configSync?.serviceRoleError ||
                (serverStatus?.configSync &&
                  !serverStatus.configSync.anonGatewayOk)) &&
                serverStatus && (
                  <div className="space-y-1.5 rounded-xl border border-[#762F3B]/35 bg-[#FDF5F6] px-4 py-3 text-xs text-[#5C232D] dark:border-[#E89AA6]/35 dark:bg-[#762F3B]/20 dark:text-[#F4D0D6]">
                    <p className="font-bold">
                      Status Sinkronisasi Backend Express:
                    </p>
                    {serverHostMismatch && (
                      <p>
                        Host backend saat ini{' '}
                        <code className="font-semibold">
                          {serverStatus.config.supabaseHost}
                        </code>
                        , sedangkan frontend terhubung ke{' '}
                        <code className="font-semibold">{diag.urlStatus.host}</code>.
                      </p>
                    )}
                    {serverStatus.configSync?.urlMismatch && (
                      <p>
                        Variabel <code className="font-semibold">SUPABASE_URL</code>{' '}
                        lama berbeda dengan{' '}
                        <code className="font-semibold">VITE_SUPABASE_URL</code> baru.
                        Server otomatis menyelaraskan dengan konfigurasi frontend
                        yang aktif.
                      </p>
                    )}
                    {serverStatus.configSync?.anonGatewayError && (
                      <p>
                        Auth Gateway Server:{' '}
                        {serverStatus.configSync.anonGatewayError}
                      </p>
                    )}
                    {serverStatus.configSync?.serviceRoleError && (
                      <p>{serverStatus.configSync.serviceRoleError}</p>
                    )}
                    {serverStatus.configSync?.secretsToUpdate &&
                      serverStatus.configSync.secretsToUpdate.length > 0 && (
                        <p>
                          Secret yang perlu diperbarui:{' '}
                          <code className="font-bold">
                            {serverStatus.configSync.secretsToUpdate.join(', ')}
                          </code>
                        </p>
                      )}
                  </div>
                )}

              {/* Pemeriksaan 7 Tabel Inti */}
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#252822] dark:text-[#F8F5ED]">
                    Pemeriksaan 7 Tabel Wajib Database PostgreSQL
                  </p>
                  <span className="text-[11px] italic text-[#5A5C52] dark:text-[#C9C2B0]">
                    Pemeriksaan read-only (tidak membuat tabel otomatis)
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                  {diag.databaseStatus.tables.map((tbl) => {
                    const ok =
                      tbl.status === 'ready' || tbl.status === 'rls_protected';
                    return (
                      <div
                        key={tbl.table}
                        title={tbl.detail}
                        className={`flex min-w-0 flex-col gap-0.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                          ok
                            ? 'border-[#123D32]/25 bg-[#EDF5F1] text-[#123D32] dark:border-[#9ED8BE]/30 dark:bg-[#194B3C]/70 dark:text-[#D9EFE4]'
                            : 'border-[#E5DCCB] bg-[#F2ECE0] text-[#5A5C52] dark:border-[#C6A66B]/25 dark:bg-[#16473A] dark:text-[#C9C2B0]'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-bold">
                          {ok ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#123D32] dark:text-[#9ED8BE]" />
                          ) : (
                            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#9A742E] dark:text-[#E5C98B]" />
                          )}
                          <span className="truncate">{tbl.table}</span>
                        </div>
                        <span className="pl-5.5 text-[11px] opacity-85 leading-tight break-words">
                          {tbl.status === 'ready'
                            ? 'Tersedia'
                            : tbl.status === 'rls_protected'
                              ? 'Tersedia (RLS aktif)'
                              : tbl.status === 'missing'
                                ? 'Belum tersedia'
                                : tbl.detail}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Laporan Struktur Database yang Dibutuhkan */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6">
        <div className="flex items-start gap-3 border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/40 bg-[#F2ECE0] text-[#123D32] dark:bg-[#16473A] dark:text-[#C6A66B]">
            <Table2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#252822] dark:text-[#F8F5ED]">
              Laporan Struktur Database yang Dibutuhkan SIPONDOK
            </h2>
            <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              Jika tabel pada project Supabase baru belum tersedia, perubahan skema
              hanya dijalankan setelah konfirmasi Anda melalui skrip{' '}
              <code className="rounded bg-[#F2ECE0] px-1.5 py-0.5 text-[11px] font-semibold text-[#123D32] dark:bg-[#16473A] dark:text-[#F8F5ED]">
                supabase/migrations/202611300001_sipondok_schema.sql
              </code>
              .
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/70 text-[#5A5C52] dark:border-[#C6A66B]/20 dark:bg-[#16473A]/70 dark:text-[#C9C2B0]">
                <th className="py-2.5 pl-3 pr-3 font-bold">Nama Tabel</th>
                <th className="py-2.5 pr-3 font-bold">Fungsi Utama</th>
                <th className="py-2.5 pr-3 font-bold">Kolom &amp; Relasi Kunci</th>
                <th className="py-2.5 pr-3 font-bold">Status Saat Ini</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
              {(diag?.databaseStatus.tables ?? []).map((tbl) => {
                const ok =
                  tbl.status === 'ready' || tbl.status === 'rls_protected';
                return (
                  <tr
                    key={tbl.table}
                    className="align-top transition-colors hover:bg-[#F8F5ED]/80 dark:hover:bg-[#16473A]/45"
                  >
                    <td className="py-3 pl-3 pr-3 font-bold text-[#123D32] dark:text-[#F8F5ED] whitespace-nowrap">
                      {tbl.table}
                    </td>
                    <td className="py-3 pr-3 text-[#252822] dark:text-[#E8E2D4]">
                      {tbl.purpose}
                    </td>
                    <td className="py-3 pr-3 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                      {tbl.keyColumns}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${
                          ok
                            ? 'border-[#123D32]/25 bg-[#EDF5F1] text-[#123D32] dark:border-[#9ED8BE]/30 dark:bg-[#194B3C] dark:text-[#9ED8BE]'
                            : 'border-[#C6A66B]/45 bg-[#FBF6EA] text-[#7A591B] dark:border-[#C6A66B]/40 dark:bg-[#194B3C] dark:text-[#E5C98B]'
                        }`}
                      >
                        {tbl.status === 'ready'
                          ? 'Tersedia'
                          : tbl.status === 'rls_protected'
                            ? 'Tersedia (RLS)'
                            : tbl.status === 'missing'
                              ? 'Belum Ada'
                              : 'Perlu Cek'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Panduan Pengisian Secrets Google AI Studio */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6">
        <div className="flex items-start gap-3 border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/40 bg-[#F2ECE0] text-[#123D32] dark:bg-[#16473A] dark:text-[#C6A66B]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#252822] dark:text-[#F8F5ED]">
              Pengaturan Environment Variables (Secrets Google AI Studio)
            </h2>
            <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              Frontend hanya menggunakan URL dan Publishable/Anon Key. Jangan
              pernah memasukkan{' '}
              <code className="rounded bg-[#F2ECE0] px-1.5 py-0.5 text-[11px] font-semibold text-[#762F3B] dark:bg-[#16473A] dark:text-[#E89AA6]">
                service_role
              </code>{' '}
              ke variabel dengan awalan{' '}
              <code className="rounded bg-[#F2ECE0] px-1.5 py-0.5 text-[11px] font-semibold text-[#762F3B] dark:bg-[#16473A] dark:text-[#E89AA6]">
                VITE_
              </code>
              .
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3 text-xs text-[#252822] dark:text-[#E8E2D4]">
          <p>
            Buka menu <strong>Project Settings → API</strong> di Dashboard
            Supabase baru Anda, lalu masukkan variabel berikut ke{' '}
            <strong>Secrets / Environment Variables</strong> di Google AI Studio:
          </p>
          <pre className="luxury-surface-soft overflow-x-auto rounded-xl p-4 text-xs leading-relaxed text-[#123D32] dark:text-[#F8F5ED]">
{`# Tahap 1 (Frontend - Wajib)
VITE_SUPABASE_URL=https://PROJECT-REF-BARU.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_... (atau Anon Public Key)

# Tahap Lanjutan (Server-side saja, JANGAN pakai awalan VITE_)
SUPABASE_URL=https://PROJECT-REF-BARU.supabase.co
SUPABASE_ANON_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=eyJ...service-role-key...`}
          </pre>
          {diag?.allRequiredTablesExist && (
            <p className="font-semibold text-[#123D32] dark:text-[#9ED8BE]">
              Koneksi frontend dan seluruh 7 tabel inti PostgreSQL terdeteksi
              aktif pada {diag.urlStatus.host}.
            </p>
          )}
        </div>
      </section>

      {/* 4. Pengisian Data Demo Pengujian (Idempoten, khusus Admin) */}
      {diag?.allRequiredTablesExist && (
        <section className="luxury-card min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/40 bg-[#123D32] text-[#C6A66B]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#252822] dark:text-[#F8F5ED]">
                  Isi Data Contoh Pengujian (DATA DEMO)
                </h2>
                <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  Mengisi 5 santri (<code className="tabular-nums font-semibold">20261001</code>–
                  <code className="tabular-nums font-semibold">20261005</code>), tunggakan,
                  pembayaran, mutasi tabungan, log pengiriman, dan pengumuman
                  tanpa mengubah tabel <code className="font-semibold">profiles</code>{' '}
                  atau skema database. Aman dijalankan ulang tanpa duplikasi.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleSeedDemo()}
              disabled={seedingDemo}
              className="luxury-btn-emerald inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C6A66B]" aria-hidden="true" />
              <span>
                {seedingDemo ? 'Mengisi Data Demo...' : 'Isi Data Demo Sekarang'}
              </span>
            </button>
          </div>

          {seedSummary && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#123D32]/25 bg-[#EDF5F1] px-4 py-3 text-xs font-medium text-[#123D32] dark:border-[#9ED8BE]/30 dark:bg-[#194B3C]/80 dark:text-[#D9EFE4]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{seedSummary}</span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
