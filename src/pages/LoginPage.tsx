import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ReceiptText,
  ShieldCheck,
  Sun,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useSipondokData } from '../context/SipondokDataContext';
import { useToast } from '../components/ui/ToastProvider';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { supabaseServerApi } from '../services/supabaseApi';
import type { SupabaseStatus } from '../types/sipondok';
import { PanduanXamppPage } from './admin/PanduanXamppPage';
import { PengaturanDatabasePage } from './admin/PengaturanDatabasePage';

type SetupView = 'login' | 'supabase-status' | 'supabase-guide';

export function LoginPage() {
  const { hydrateSupabaseSession, darkMode, toggleDarkMode } =
    useSipondokData();
  const { showToast } = useToast();

  const [view, setView] = useState<SetupView>('login');
  const [status, setStatus] = useState<SupabaseStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Login form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run Admin Setup form
  const [adminNama, setAdminNama] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminWa, setAdminWa] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function refreshStatus() {
    setLoadingStatus(true);
    try {
      const res = await supabaseServerApi.getStatus();
      setStatus(res);
    } catch {
      setStatus(null);
    } finally {
      setLoadingStatus(false);
    }
  }

  useEffect(() => {
    void refreshStatus();
  }, []);

  const supabaseReady =
    isSupabaseConfigured &&
    Boolean(status?.connected) &&
    (status?.missingTables.length ?? 1) === 0;

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    const trimmedId = identifier.trim();
    if (!trimmedId || !password) {
      setErrorMsg('Masukkan email/username dan password terlebih dahulu.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg(
        'Konfigurasi Supabase belum terpasang di .env. Lihat Status Supabase & Panduan Setup.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await supabaseServerApi.login({
        identifier: trimmedId,
        password,
      });
      await hydrateSupabaseSession({
        accessToken: res.session.access_token,
        refreshToken: res.session.refresh_token,
        profile: res.user,
      });
      showToast({
        variant: 'success',
        title: `Assalamu'alaikum, ${res.user.nama_lengkap}`,
        message: 'Berhasil masuk ke sistem SIPONDOK (Supabase).',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Login gagal. Periksa email/username dan password Anda.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetupAdmin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await supabaseServerApi.setupFirstAdmin({
        nama_lengkap: adminNama,
        username: adminUsername,
        email: adminEmail || undefined,
        no_wa: adminWa || undefined,
        password: adminPassword,
      });

      if (res.session) {
        await hydrateSupabaseSession({
          accessToken: res.session.access_token,
          refreshToken: res.session.refresh_token,
          profile: res.user,
        });
      }
      showToast({
        variant: 'success',
        title: 'Akun Admin Pertama Dibuat',
        message: `Selamat datang, ${res.user.nama_lengkap}.`,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal membuat akun admin pertama.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col dark:bg-[#09110e] dark:text-slate-100">
      {/* Header Top Bar */}
      <header className="border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-sm sm:px-8 dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-900 border border-amber-400/50 text-amber-300">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M12 3L4 8v12h16V8l-8-5z" />
                  <path d="M9 20v-6a3 3 0 0 1 6 0v6" />
                  <circle cx="12" cy="9.5" r="1.2" fill="currentColor" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  SIPONDOK
                </p>
                <p className="text-xs text-slate-500 truncate dark:text-slate-400">
                  Pondok Pesantren Ulumul Qur&apos;an Putra
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 sm:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setView('login')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                view === 'login'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Masuk Aplikasi
            </button>
            <button
              type="button"
              onClick={() => setView('supabase-status')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                view === 'supabase-status'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              <span>Status Supabase</span>
            </button>
            <button
              type="button"
              onClick={() => setView('supabase-guide')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                view === 'supabase-guide'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Panduan Setup</span>
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="hidden sm:inline-flex rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1 min-w-0 px-3.5 py-5 sm:px-6 sm:py-8 lg:py-10">
        {view === 'supabase-status' && (
          <div className="mx-auto max-w-4xl min-w-0">
            <PengaturanDatabasePage
              onStatusChange={(newStatus) => setStatus(newStatus)}
            />
          </div>
        )}

        {view === 'supabase-guide' && (
          <div className="mx-auto max-w-4xl min-w-0">
            <PanduanXamppPage />
          </div>
        )}

        {view === 'login' && (
          <div className="mx-auto grid max-w-6xl min-w-0 grid-cols-1 gap-6 lg:gap-8 lg:grid-cols-12 lg:items-center">
            {/* Left Showcase Panel */}
            <section className="relative min-w-0 overflow-hidden rounded-2xl border border-emerald-800/70 bg-[#022c22] p-5 sm:p-8 text-emerald-50 shadow-xl lg:col-span-7">
              <div
                aria-hidden="true"
                className="islamic-lattice-bg pointer-events-none absolute inset-0"
              />
              <div className="relative z-10 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-lg border border-amber-400/35 bg-emerald-900/75 px-3 py-1.5 text-xs font-medium text-amber-300">
                  <span>Platform Administrasi Digital Pesantren</span>
                </div>

                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl leading-snug">
                    Assalamu&apos;alaikum, Selamat Datang di SIPONDOK
                  </h1>
                  <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-emerald-100/85">
                    Sistem Informasi Administrasi Pondok Pesantren Ulumul Qur&apos;an Putra berbasis Supabase PostgreSQL untuk pencatatan pembayaran tunai, penyampaian informasi tunggakan, dan pengelolaan tabungan santri secara tertib dan aman.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-emerald-800/80 bg-emerald-900/55 p-3.5">
                    <ReceiptText className="h-4 w-4 text-amber-300" />
                    <p className="mt-2 text-xs font-semibold text-white">
                      Pembayaran &amp; Kuitansi
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-emerald-200/80">
                      Pencatatan tunai satu pintu melengkapi Virtual Account BSI.
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-800/80 bg-emerald-900/55 p-3.5">
                    <ShieldCheck className="h-4 w-4 text-amber-300" />
                    <p className="mt-2 text-xs font-semibold text-white">
                      Proteksi RLS Akun
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-emerald-200/80">
                      Wali santri hanya mengakses data putra yang tertaut ke akunnya.
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-800/80 bg-emerald-900/55 p-3.5">
                    <Wallet className="h-4 w-4 text-amber-300" />
                    <p className="mt-2 text-xs font-semibold text-white">
                      Tabungan Santri Akurat
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-emerald-200/80">
                      Saldo sinkron atomik dengan mutasi setoran &amp; penarikan.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Right Login / Setup Panel */}
            <div className="min-w-0 lg:col-span-5 space-y-4">
              {/* Status Koneksi Supabase */}
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                {loadingStatus ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Memeriksa koneksi database Supabase...
                  </p>
                ) : supabaseReady ? (
                  <div className="flex items-center justify-between gap-3">
                    <p className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Terhubung ke Supabase ({status?.config.supabaseHost})
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setView('supabase-status')}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      Detail
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-400">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>
                        {!isSupabaseConfigured
                          ? 'Supabase belum dikonfigurasi di .env'
                          : status?.connected
                            ? `${status.missingTables.length} tabel Supabase belum dimigrasi`
                            : 'Supabase belum terhubung'}
                      </span>
                    </p>
                    {status?.error && (
                      <p className="text-xs text-slate-600 break-words dark:text-slate-400">
                        {status.error}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setView('supabase-status')}
                        className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                      >
                        Status Supabase
                      </button>
                      <button
                        type="button"
                        onClick={() => setView('supabase-guide')}
                        className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Panduan Setup
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Form Bootstrap Admin Pertama atau Form Login */}
              {supabaseReady && status?.needsAdminSetup ? (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center gap-2.5 border-b border-slate-200 pb-4 dark:border-slate-800">
                    <UserPlus className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                    <div>
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        Buat Akun Admin Pertama
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Belum ada staf admin di tabel <code className="font-mono">profiles</code>. Daftarkan akun administrator pertama Anda.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleSetupAdmin} className="mt-4 space-y-4">
                    {errorMsg && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="setup-nama"
                        className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                      >
                        Nama Lengkap Staf Admin
                      </label>
                      <input
                        id="setup-nama"
                        type="text"
                        value={adminNama}
                        onChange={(e) => setAdminNama(e.target.value)}
                        placeholder="Contoh: Ust. Muhammad Riza Zikri"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="setup-user"
                          className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                        >
                          Username Login
                        </label>
                        <input
                          id="setup-user"
                          type="text"
                          value={adminUsername}
                          onChange={(e) => setAdminUsername(e.target.value)}
                          placeholder="admin.riza"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="setup-wa"
                          className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                        >
                          Nomor WhatsApp (Opsional)
                        </label>
                        <input
                          id="setup-wa"
                          type="text"
                          value={adminWa}
                          onChange={(e) => setAdminWa(e.target.value)}
                          placeholder="081234567890"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="setup-email"
                        className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                      >
                        Email Login (Opsional, otomatis dari username jika kosong)
                      </label>
                      <input
                        id="setup-email"
                        type="email"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        placeholder="admin@ulumulquran.sch.id"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setup-pass"
                        className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                      >
                        Password (minimal 6 karakter)
                      </label>
                      <input
                        id="setup-pass"
                        type="password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Masukkan password aman"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>
                        {submitting ? 'Menyimpan...' : 'Buat Akun Admin & Masuk'}
                      </span>
                    </button>
                  </form>
                </section>
              ) : (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-start gap-2.5 border-b border-slate-200 pb-4 dark:border-slate-800">
                    <Lock className="mt-0.5 h-5 w-5 text-emerald-700 shrink-0 dark:text-emerald-400" />
                    <div>
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        Login Akun SIPONDOK
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Masuk sebagai Staf Administrasi atau Wali Santri menggunakan akun Supabase Auth Anda.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleLogin} className="mt-4 space-y-4">
                    {errorMsg && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="login-username"
                        className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                      >
                        Email atau Username
                      </label>
                      <input
                        id="login-username"
                        type="text"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="Masukkan email atau username"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan password"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 pr-10 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={
                            showPassword ? 'Sembunyikan password' : 'Lihat password'
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || !supabaseReady}
                      className="w-full rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors"
                    >
                      {submitting ? 'Memeriksa Akun...' : 'Masuk ke SIPONDOK'}
                    </button>

                    {!supabaseReady && !loadingStatus && (
                      <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                        Tombol login aktif setelah konfigurasi <code className="font-mono">.env</code> dan migrasi tabel Supabase selesai.
                      </p>
                    )}
                  </form>
                </section>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
