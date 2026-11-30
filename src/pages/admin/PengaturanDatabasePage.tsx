import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FolderArchive,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { supabaseServerApi } from '../../services/supabaseApi';
import type { SupabaseStatus } from '../../types/sipondok';

interface PengaturanDatabasePageProps {
  onStatusChange?: (status: SupabaseStatus) => void;
}

const REQUIRED_TABLES = [
  'profiles',
  'santri',
  'data_tunggakan',
  'data_pembayaran',
  'data_tabungan',
  'log_pengiriman_tunggakan',
  'pengumuman',
];

export function PengaturanDatabasePage({
  onStatusChange,
}: PengaturanDatabasePageProps) {
  const [status, setStatus] = useState<SupabaseStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  async function loadStatus() {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await supabaseServerApi.getStatus();
      setStatus(res);
      onStatusChange?.(res);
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
    void loadStatus();
  }, []);

  const allTablesReady =
    Boolean(status?.connected) && (status?.missingTables.length ?? 1) === 0;

  return (
    <div className="min-w-0 space-y-6">
      {/* Status Koneksi Supabase */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400">
              <Database className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Status Layanan Supabase (PostgreSQL, Auth &amp; Storage)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aplikasi terhubung langsung menggunakan{' '}
                <code className="font-mono">@supabase/supabase-js</code> dengan Row Level Security (RLS).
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
            <span>Periksa Ulang</span>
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

        {status && (
          <div className="mt-4 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Koneksi Project
                </p>
                {status.configured && status.connected ? (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Terhubung</span>
                  </p>
                ) : (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      {status.configured ? 'Periksa Migrasi SQL' : 'Belum Dikonfigurasi'}
                    </span>
                  </p>
                )}
                <p className="mt-1 font-mono text-[11px] text-slate-600 truncate dark:text-slate-300">
                  {status.config.supabaseHost}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Kunci API Lingkungan (<code className="font-mono">.env</code>)
                </p>
                <div className="mt-1.5 space-y-1 text-xs">
                  <p className="flex items-center gap-1.5">
                    {status.config.hasAnonKey ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                    )}
                    <span className="font-mono">VITE_SUPABASE_ANON_KEY</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    {status.config.hasServiceRoleKey ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                    )}
                    <span className="font-mono">SUPABASE_SERVICE_ROLE_KEY</span>
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Storage Foto (<code className="font-mono">avatars</code>)
                </p>
                {status.avatarsBucketReady ? (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <FolderArchive className="h-4 w-4 shrink-0" />
                    <span>Bucket Privat Siap</span>
                  </p>
                ) : (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      {status.config.hasServiceRoleKey
                        ? 'Bucket avatars belum dibuat'
                        : 'Butuh Service Role untuk cek bucket'}
                    </span>
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Foto profil user &amp; santri maks. 5 MB.
                </p>
              </div>
            </div>

            {status.error && (
              <div
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <span className="font-semibold">Informasi Status:</span>{' '}
                {status.error}
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-slate-700 mb-2 dark:text-slate-300">
                Pemeriksaan 7 Tabel Utama PostgreSQL (
                <code className="font-mono">
                  supabase/migrations/202611300001_sipondok_schema.sql
                </code>
                )
              </p>
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
                {REQUIRED_TABLES.map((tbl) => {
                  const ok = status.tablesFound.includes(tbl);
                  return (
                    <div
                      key={tbl}
                      className={`flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-mono ${
                        ok
                          ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {ok ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                      )}
                      <span className="truncate">{tbl}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Keamanan Environment Variables */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-2.5 border-b border-slate-200 pb-4 dark:border-slate-800">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Konfigurasi Variabel Lingkungan (<code className="font-mono">.env</code>)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Kunci <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> hanya dibaca di sisi server Node.js (<code className="font-mono">server/</code>) dan tidak pernah dikirim ke browser.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <p>
            Pastikan file <code className="font-mono">.env</code> di root proyek memuat nilai dari menu{' '}
            <strong>Project Settings → API</strong> di Dashboard Supabase Anda:
          </p>
          <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
{`VITE_SUPABASE_URL=https://PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...anon-key...

SUPABASE_URL=https://PROJECT-REF.supabase.co
SUPABASE_ANON_KEY=eyJ...anon-key...
SUPABASE_SERVICE_ROLE_KEY=eyJ...service-role-key...`}
          </pre>
          {allTablesReady && (
            <p className="text-emerald-700 font-medium dark:text-emerald-400">
              Seluruh tabel inti PostgreSQL terdeteksi aktif dan siap digunakan oleh Admin maupun Wali Santri.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
