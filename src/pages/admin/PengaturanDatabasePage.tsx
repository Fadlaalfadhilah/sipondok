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
      {/* Status Koneksi Supabase (5 Indikator + Pemeriksaan 7 Tabel) */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400">
              <Database className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Status Koneksi Supabase (Frontend Client Diagnostics)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pengujian langsung dari browser menggunakan{' '}
                <code className="font-mono">@supabase/supabase-js</code> dengan{' '}
                <code className="font-mono">VITE_SUPABASE_URL</code> dan{' '}
                <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Menguji...' : 'Periksa Ulang'}</span>
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {errorMsg}
          </div>
        )}

        {diag && (
          <div className="mt-4 space-y-5">
            {/* 5 Kartu Status Wajib */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              {/* 1. Status Konfigurasi URL */}
              <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>1. Status Konfigurasi URL</span>
                </p>
                {diag.urlStatus.ok ? (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Valid &amp; Terpasang</span>
                  </p>
                ) : (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      {diag.urlStatus.configured ? 'URL Tidak Valid' : 'Belum Diisi'}
                    </span>
                  </p>
                )}
                <p className="mt-1 font-mono text-[11px] leading-snug text-slate-600 break-words dark:text-slate-300">
                  {diag.urlStatus.ok ? diag.urlStatus.host : diag.urlStatus.message}
                </p>
              </div>

              {/* 2. Status Konfigurasi Key */}
              <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>2. Status Konfigurasi Key</span>
                </p>
                {diag.keyStatus.ok ? (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Publishable / Anon Key Siap</span>
                  </p>
                ) : (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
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
                <p className="mt-1 font-mono text-[11px] leading-snug text-slate-600 break-words dark:text-slate-300">
                  {diag.keyStatus.maskedKey}
                </p>
              </div>

              {/* 3. Status Koneksi Supabase */}
              <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>3. Status Koneksi Supabase</span>
                </p>
                {diag.connectionStatus.ok ? (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Terhubung</span>
                  </p>
                ) : (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>Gagal Terhubung</span>
                  </p>
                )}
                <p className="mt-1 text-[11px] leading-snug text-slate-600 break-words dark:text-slate-300">
                  {diag.connectionStatus.message}
                </p>
              </div>

              {/* 4. Status Autentikasi */}
              <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>4. Status Autentikasi</span>
                </p>
                {diag.authStatus.ok ? (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      {diag.authStatus.authenticated
                        ? 'Sesi Login Aktif'
                        : 'Layanan Auth Aktif'}
                    </span>
                  </p>
                ) : (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>Belum Tersedia</span>
                  </p>
                )}
                <p className="mt-1 text-[11px] leading-snug text-slate-600 break-words dark:text-slate-300">
                  {diag.authStatus.message}
                </p>
              </div>

              {/* 5. Status Akses Database */}
              <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 sm:col-span-2 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Table2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>5. Status Akses Database</span>
                </p>
                {diag.allRequiredTablesExist ? (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>7/7 Tabel SIPONDOK Tersedia &amp; Siap</span>
                  </p>
                ) : diag.connectionStatus.ok ? (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      {diag.databaseStatus.readyCount}/
                      {diag.databaseStatus.tables.length} Tabel Tersedia (Menunggu
                      Konfirmasi Schema)
                    </span>
                  </p>
                ) : (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>Database Belum Dapat Diakses</span>
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                  {diag.databaseStatus.message}
                </p>
              </div>
            </div>

            {/* Banner Error / Solusi */}
            {activeAlertMessage && (
              <div
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-950 space-y-1 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <p>
                  <span className="font-semibold">Diagnosa:</span>{' '}
                  {activeAlertMessage}
                </p>
                {activeSolution && (
                  <p className="text-amber-900 dark:text-amber-300">
                    <span className="font-semibold">Solusi:</span> {activeSolution}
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
                <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 space-y-1 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <p className="font-semibold">
                    Status Sinkronisasi Backend Express:
                  </p>
                  {serverHostMismatch && (
                    <p>
                      Host backend saat ini{' '}
                      <code className="font-mono">
                        {serverStatus.config.supabaseHost}
                      </code>
                      , sedangkan frontend terhubung ke{' '}
                      <code className="font-mono">{diag.urlStatus.host}</code>.
                    </p>
                  )}
                  {serverStatus.configSync?.urlMismatch && (
                    <p>
                      Variabel <code className="font-mono">SUPABASE_URL</code>{' '}
                      lama berbeda dengan{' '}
                      <code className="font-mono">VITE_SUPABASE_URL</code> baru.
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
                        <code className="font-mono font-semibold">
                          {serverStatus.configSync.secretsToUpdate.join(', ')}
                        </code>
                      </p>
                    )}
                </div>
              )}

            {/* Pemeriksaan 7 Tabel Inti */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Pemeriksaan 7 Tabel Wajib Database PostgreSQL
                </p>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pemeriksaan read-only (tidak membuat tabel otomatis)
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                {diag.databaseStatus.tables.map((tbl) => {
                  const ok =
                    tbl.status === 'ready' || tbl.status === 'rls_protected';
                  return (
                    <div
                      key={tbl.table}
                      title={tbl.detail}
                      className={`flex min-w-0 flex-col gap-0.5 rounded-lg border px-3 py-2 text-xs ${
                        ok
                          ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-mono font-medium">
                        {ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        )}
                        <span className="truncate">{tbl.table}</span>
                      </div>
                      <span className="pl-5.5 text-[10px] opacity-80 leading-tight break-words">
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
      </section>

      {/* Laporan Struktur Database yang Dibutuhkan */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-2.5 border-b border-slate-200 pb-4 dark:border-slate-800">
          <Table2
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Laporan Struktur Database yang Dibutuhkan SIPONDOK
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Jika tabel pada project Supabase baru belum tersedia, perubahan skema
              hanya dijalankan setelah konfirmasi Anda melalui skrip{' '}
              <code className="font-mono">
                supabase/migrations/202611300001_sipondok_schema.sql
              </code>
              .
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">Nama Tabel</th>
                <th className="py-2 pr-3 font-medium">Fungsi Utama</th>
                <th className="py-2 pr-3 font-medium">Kolom &amp; Relasi Kunci</th>
                <th className="py-2 font-medium">Status Saat Ini</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(diag?.databaseStatus.tables ?? []).map((tbl) => {
                const ok =
                  tbl.status === 'ready' || tbl.status === 'rls_protected';
                return (
                  <tr key={tbl.table} className="align-top">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {tbl.table}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                      {tbl.purpose}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {tbl.keyColumns}
                    </td>
                    <td className="py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          ok
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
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

      {/* Panduan Pengisian Secrets Google AI Studio */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-2.5 border-b border-slate-200 pb-4 dark:border-slate-800">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pengaturan Environment Variables (Secrets Google AI Studio)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Frontend hanya menggunakan URL dan Publishable/Anon Key. Jangan
              pernah memasukkan <code className="font-mono">service_role</code>{' '}
              ke variabel dengan awalan <code className="font-mono">VITE_</code>.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <p>
            Buka menu <strong>Project Settings → API</strong> di Dashboard
            Supabase baru Anda, lalu masukkan dua variabel berikut ke{' '}
            <strong>Secrets / Environment Variables</strong> di Google AI Studio:
          </p>
          <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
{`# Tahap 1 (Frontend - Wajib)
VITE_SUPABASE_URL=https://PROJECT-REF-BARU.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_... (atau Anon Public Key)

# Tahap Lanjutan (Server-side saja, JANGAN pakai awalan VITE_)
SUPABASE_URL=https://PROJECT-REF-BARU.supabase.co
SUPABASE_ANON_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=eyJ...service-role-key...`}
          </pre>
          {diag?.allRequiredTablesExist && (
            <p className="text-emerald-700 font-medium dark:text-emerald-400">
              Koneksi frontend dan seluruh 7 tabel inti PostgreSQL terdeteksi
              aktif pada {diag.urlStatus.host}.
            </p>
          )}
        </div>
      </section>

      {/* Pengisian Data Demo Pengujian (Idempoten, khusus Admin) */}
      {diag?.allRequiredTablesExist && (
        <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex min-w-0 items-start gap-2.5">
              <Sparkles
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Isi Data Contoh Pengujian (DATA DEMO)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Mengisi 5 santri (<code className="font-mono">20261001</code>–
                  <code className="font-mono">20261005</code>), tunggakan,
                  pembayaran, mutasi tabungan, log pengiriman, dan pengumuman
                  tanpa mengubah tabel <code className="font-mono">profiles</code>{' '}
                  atau skema database. Aman dijalankan ulang tanpa duplikasi.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleSeedDemo()}
              disabled={seedingDemo}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-900 disabled:opacity-50 dark:bg-emerald-700 dark:hover:bg-emerald-600"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {seedingDemo ? 'Mengisi Data Demo...' : 'Isi Data Demo Sekarang'}
              </span>
            </button>
          </div>

          {seedSummary && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{seedSummary}</span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
