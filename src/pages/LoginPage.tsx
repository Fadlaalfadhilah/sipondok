import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Moon,
  ReceiptText,
  ShieldCheck,
  Sun,
  UserCheck,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useSipondokData } from '../context/SipondokDataContext';
import { PondokPhoto } from '../components/ui/PondokPhoto';
import { SipondokLogo } from '../components/ui/SipondokLogo';
import { useToast } from '../components/ui/ToastProvider';
import { PONDOK_MEDIA } from '../constants/pondokMedia';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
  supabaseHost,
} from '../lib/supabase';
import { supabaseServerApi } from '../services/supabaseApi';
import { runFrontendSupabaseDiagnostics } from '../services/supabaseDiagnostics';
import type {
  ClientSupabaseDiagnostics,
  SupabaseStatus,
} from '../types/sipondok';
import { PanduanXamppPage } from './admin/PanduanXamppPage';
import { PengaturanDatabasePage } from './admin/PengaturanDatabasePage';

type SetupView = 'login' | 'supabase-status' | 'supabase-guide';
type AuthTab = 'login' | 'register-wali' | 'setup-admin';

export function LoginPage() {
  const {
    pendingAdminSetup,
    setPendingAdminSetup,
    hydrateSupabaseSession,
    logout,
    darkMode,
    toggleDarkMode,
  } = useSipondokData();
  const { showToast } = useToast();

  const [view, setView] = useState<SetupView>('login');
  const [authTab, setAuthTab] = useState<AuthTab>('login');
  const [status, setStatus] = useState<SupabaseStatus | null>(null);
  const [diag, setDiag] = useState<ClientSupabaseDiagnostics | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Login form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Self-Registration Wali Santri form
  const [waliNama, setWaliNama] = useState('');
  const [waliUsername, setWaliUsername] = useState('');
  const [waliEmail, setWaliEmail] = useState('');
  const [waliWa, setWaliWa] = useState('');
  const [waliPassword, setWaliPassword] = useState('');
  const [showWaliPassword, setShowWaliPassword] = useState(false);

  // First-run Admin Setup form (user belum punya akun Supabase Auth)
  const [adminNama, setAdminNama] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminWa, setAdminWa] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Complete-profile form (user SUDAH login Supabase Auth, profil admin belum lengkap)
  const [completeNama, setCompleteNama] = useState('');
  const [completeUsername, setCompleteUsername] = useState('');
  const [completeWa, setCompleteWa] = useState('');
  const [completeJabatan, setCompleteJabatan] = useState(
    'Kepala Tata Usaha & Bendahara Pondok'
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  async function refreshStatus() {
    setLoadingStatus(true);
    try {
      const [clientResult, srvResult] = await Promise.all([
        runFrontendSupabaseDiagnostics(),
        supabaseServerApi.getStatus().catch(() => null),
      ]);
      setDiag(clientResult);
      setStatus(srvResult);
    } catch {
      setDiag(null);
      setStatus(null);
    } finally {
      setLoadingStatus(false);
    }
  }

  useEffect(() => {
    void refreshStatus();
  }, []);

  useEffect(() => {
    if (pendingAdminSetup) {
      setCompleteNama(pendingAdminSetup.suggestedName || '');
      setCompleteUsername(pendingAdminSetup.suggestedUsername || '');
      setCompleteWa(pendingAdminSetup.existingNoWa || '');
      setErrorMsg('');
    }
  }, [pendingAdminSetup]);

  const serverMatchesFrontend =
    Boolean(status?.configured) &&
    Boolean(diag?.urlStatus.ok) &&
    status?.config.supabaseHost === diag?.urlStatus.host;

  const supabaseReady =
    isSupabaseConfigured &&
    Boolean(diag?.overallConnected) &&
    Boolean(diag?.allRequiredTablesExist);

  const showSetupAdminTab =
    supabaseReady && serverMatchesFrontend && Boolean(status?.needsAdminSetup);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const trimmedId = identifier.trim();
    if (!trimmedId || !password) {
      setErrorMsg('Masukkan email/username dan password terlebih dahulu.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg(
        supabaseConfigError ??
          'Konfigurasi Supabase belum terpasang di Secrets / .env. Lihat Status Supabase & Panduan Setup.'
      );
      return;
    }

    setSubmitting(true);
    try {
      if (trimmedId.includes('@')) {
        // Login langsung via Supabase Auth (email + password) untuk memperoleh session & access_token
        const { data: authData, error: authErr } =
          await supabase.auth.signInWithPassword({
            email: trimmedId,
            password,
          });

        if (authErr || !authData.session || !authData.user) {
          throw new Error(
            authErr?.message === 'Invalid login credentials'
              ? 'Email atau password tidak sesuai di Supabase Authentication.'
              : authErr?.message || 'Gagal masuk dengan Supabase Auth.'
          );
        }

        const accessToken = authData.session.access_token;
        const refreshToken = authData.session.refresh_token;

        const { data: profile, error: profErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', authData.user.id)
          .maybeSingle();

        const latestStatus =
          status ?? (await supabaseServerApi.getStatus().catch(() => null));
        const adminSetupNeeded = Boolean(latestStatus?.needsAdminSetup);

        if (
          profErr ||
          !profile ||
          (adminSetupNeeded && profile.role !== 'admin')
        ) {
          const email = authData.user.email ?? trimmedId;
          const prefix = email.split('@')[0] || 'wali';
          const meta = (authData.user.user_metadata ?? {}) as Record<
            string,
            unknown
          >;
          const metaNama =
            typeof meta.nama_lengkap === 'string' && meta.nama_lengkap.trim()
              ? meta.nama_lengkap.trim()
              : prefix;
          const metaUsername =
            typeof meta.username === 'string' && meta.username.trim()
              ? meta.username.trim().toLowerCase()
              : prefix.toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'user';
          const metaWa = typeof meta.no_wa === 'string' ? meta.no_wa : null;

          if (!adminSetupNeeded) {
            const ensured = await supabaseServerApi.ensureWaliProfile(
              accessToken,
              {
                nama_lengkap: metaNama,
                username: metaUsername,
                no_wa: metaWa ?? undefined,
              }
            );
            await hydrateSupabaseSession({
              accessToken,
              refreshToken,
              profile: ensured.user,
            });
            showToast({
              variant: 'success',
              title: `Assalamu'alaikum, ${ensured.user.nama_lengkap}`,
              message: 'Profil Wali Santri Anda siap. Silakan hubungkan data santri.',
            });
            return;
          }

          setPendingAdminSetup({
            userId: authData.user.id,
            email,
            accessToken,
            refreshToken,
            suggestedName: profile?.nama_lengkap || metaNama,
            suggestedUsername: profile?.username || metaUsername,
            existingNoWa: profile?.no_wa ?? metaWa,
          });
          showToast({
            variant: 'info',
            title: 'Autentikasi Supabase Berhasil',
            message:
              'Lengkapi profil admin pertama untuk membuka Dashboard Admin.',
          });
          return;
        }

        await hydrateSupabaseSession({
          accessToken,
          refreshToken,
          profile,
        });
        showToast({
          variant: 'success',
          title: `Assalamu'alaikum, ${profile.nama_lengkap}`,
          message: 'Berhasil masuk ke sistem SIPONDOK (Supabase).',
        });
        return;
      }

      // Username login (membutuhkan lookup username di backend yang terhubung ke project sama)
      if (!serverMatchesFrontend) {
        throw new Error(
          'Untuk login saat konfigurasi server-side belum sinkron, silakan masukkan alamat email akun Supabase Auth Anda.'
        );
      }

      const res = await supabaseServerApi.login({
        identifier: trimmedId,
        password,
      });

      await supabase.auth.setSession({
        access_token: res.session.access_token,
        refresh_token: res.session.refresh_token,
      });

      if (res.needsProfileCompletion || !res.user) {
        const latestStatus =
          status ?? (await supabaseServerApi.getStatus().catch(() => null));
        if (!latestStatus?.needsAdminSetup) {
          const meta = (res.authUser?.user_metadata ?? {}) as Record<
            string,
            unknown
          >;
          const ensured = await supabaseServerApi.ensureWaliProfile(
            res.session.access_token,
            {
              nama_lengkap:
                typeof meta.nama_lengkap === 'string' && meta.nama_lengkap.trim()
                  ? meta.nama_lengkap.trim()
                  : trimmedId,
              username: trimmedId.toLowerCase(),
              no_wa: typeof meta.no_wa === 'string' ? meta.no_wa : undefined,
            }
          );
          await hydrateSupabaseSession({
            accessToken: res.session.access_token,
            refreshToken: res.session.refresh_token,
            profile: ensured.user,
          });
          showToast({
            variant: 'success',
            title: `Assalamu'alaikum, ${ensured.user.nama_lengkap}`,
            message: 'Berhasil masuk ke portal Wali Santri SIPONDOK.',
          });
          return;
        }

        const email = res.authUser?.email ?? null;
        const prefix = email ? email.split('@')[0] : trimmedId;
        setPendingAdminSetup({
          userId: res.authUser?.id ?? '',
          email,
          accessToken: res.session.access_token,
          refreshToken: res.session.refresh_token,
          suggestedName: res.user?.nama_lengkap || prefix,
          suggestedUsername: res.user?.username || trimmedId.toLowerCase(),
          existingNoWa: res.user?.no_wa ?? null,
        });
        showToast({
          variant: 'info',
          title: 'Autentikasi Supabase Berhasil',
          message:
            'Lengkapi profil admin pertama untuk membuka Dashboard Admin.',
        });
        return;
      }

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

  async function handleCompleteAdminProfile(e: FormEvent) {
    e.preventDefault();
    if (!pendingAdminSetup || !supabase) return;
    setErrorMsg('');
    setInfoMsg('');
    setSubmitting(true);

    try {
      const { data: sessionRes, error: sessionErr } =
        await supabase.auth.getSession();

      let currentSession = sessionRes.session;
      const nowSec = Math.floor(Date.now() / 1000);
      const isExpiring =
        currentSession &&
        typeof currentSession.expires_at === 'number' &&
        currentSession.expires_at - 60 <= nowSec;

      if (!currentSession || isExpiring) {
        const { data: refreshed, error: refreshErr } =
          await supabase.auth.refreshSession(
            !currentSession && pendingAdminSetup.refreshToken
              ? { refresh_token: pendingAdminSetup.refreshToken }
              : undefined
          );
        if (refreshed.session) {
          currentSession = refreshed.session;
        } else if (!currentSession && refreshErr) {
          throw new Error(
            `Gagal menyegarkan sesi Supabase Auth (${refreshErr.message}). Silakan klik "Ganti Akun / Kembali ke Login" lalu masuk ulang.`
          );
        }
      }

      const activeAccessToken =
        currentSession?.access_token ?? pendingAdminSetup.accessToken;
      const activeRefreshToken =
        currentSession?.refresh_token ?? pendingAdminSetup.refreshToken;

      if (!activeAccessToken) {
        throw new Error(
          sessionErr?.message
            ? `Sesi Supabase Auth tidak terbaca: ${sessionErr.message}. Silakan login ulang.`
            : 'Access token sesi Supabase tidak ditemukan dari getSession(). Silakan login ulang.'
        );
      }

      const res = await supabaseServerApi.completeFirstAdmin(
        activeAccessToken,
        {
          nama_lengkap: completeNama,
          username: completeUsername,
          no_wa: completeWa || undefined,
          jabatan: completeJabatan || undefined,
        }
      );

      await hydrateSupabaseSession({
        accessToken: activeAccessToken,
        refreshToken: activeRefreshToken,
        profile: res.user,
      });

      showToast({
        variant: 'success',
        title: `Assalamu'alaikum, ${res.user.nama_lengkap}`,
        message: 'Profil admin pertama berhasil disimpan dan terhubung.',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan profil admin pertama.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetupAdmin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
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
        showToast({
          variant: 'success',
          title: 'Akun Admin Pertama Dibuat',
          message: `Selamat datang, ${res.user.nama_lengkap}.`,
        });
      } else {
        setAuthTab('login');
        if (res.user.email) {
          setIdentifier(res.user.email);
        }
        setInfoMsg(
          'Akun admin dibuat. Silakan cek konfirmasi email Anda lalu masuk lewat form Login.'
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membuat akun admin pertama.';
      if (/sudah terdaftar/i.test(msg)) {
        if (adminEmail.trim()) {
          setIdentifier(adminEmail.trim());
        }
        setAuthTab('login');
        setInfoMsg(msg);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterWali(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg(
        supabaseConfigError ??
          'Konfigurasi Supabase belum siap untuk pendaftaran akun.'
      );
      return;
    }

    const cleanNama = waliNama.trim();
    const cleanUsername = waliUsername.trim().toLowerCase();
    const cleanEmail = waliEmail.trim().toLowerCase();
    const cleanWa = waliWa.trim();

    if (cleanNama.length < 2) {
      setErrorMsg('Nama lengkap wajib diisi (minimal 2 karakter).');
      return;
    }
    if (!/^[a-z0-9._-]{3,50}$/.test(cleanUsername)) {
      setErrorMsg(
        'Username wajib 3-50 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).'
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Format alamat email tidak valid.');
      return;
    }
    const waDigits = cleanWa.replace(/\D/g, '');
    if (waDigits.length < 9 || waDigits.length > 16) {
      setErrorMsg('Masukkan nomor WhatsApp aktif yang valid (contoh: 081234567890).');
      return;
    }
    if (waliPassword.length < 6) {
      setErrorMsg('Password minimal 6 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const checkRes = await supabaseServerApi
        .validateWaliUsername(cleanUsername)
        .catch(() => ({ available: true as const }));
      if (!checkRes.available) {
        throw new Error(
          checkRes.error ??
            `Username "${cleanUsername}" sudah dipakai. Silakan gunakan username lain.`
        );
      }

      const { data: signUpData, error: signUpErr } =
        await supabase.auth.signUp({
          email: cleanEmail,
          password: waliPassword,
          options: {
            data: {
              nama_lengkap: cleanNama,
              username: cleanUsername,
              no_wa: cleanWa,
            },
          },
        });

      if (signUpErr) {
        if (/already|registered|exists/i.test(signUpErr.message)) {
          throw new Error(
            `Email "${cleanEmail}" sudah terdaftar di Supabase Authentication. Silakan masuk melalui tab Login Akun.`
          );
        }
        throw new Error(
          signUpErr.message || 'Gagal mendaftarkan akun di Supabase Auth.'
        );
      }

      if (!signUpData.user) {
        throw new Error('Supabase Auth tidak mengembalikan data akun baru.');
      }

      if (
        Array.isArray(signUpData.user.identities) &&
        signUpData.user.identities.length === 0
      ) {
        throw new Error(
          `Email "${cleanEmail}" sudah terdaftar sebelumnya. Silakan masuk melalui tab Login Akun.`
        );
      }

      if (signUpData.session) {
        // Pastikan profil tabel profiles terisi lengkap dengan role = 'wali_santri' (tidak pernah admin)
        const ensured = await supabaseServerApi.ensureWaliProfile(
          signUpData.session.access_token,
          {
            nama_lengkap: cleanNama,
            username: cleanUsername,
            no_wa: cleanWa,
          }
        );

        await hydrateSupabaseSession({
          accessToken: signUpData.session.access_token,
          refreshToken: signUpData.session.refresh_token,
          profile: ensured.user,
        });

        showToast({
          variant: 'success',
          title: 'Akun Wali Santri Berhasil Dibuat',
          message:
            'Langkah selanjutnya: verifikasi & hubungkan akun Anda dengan data santri.',
        });
        return;
      }

      // Jika konfirmasi email aktif di Supabase Auth
      setWaliPassword('');
      setIdentifier(cleanEmail);
      setAuthTab('login');
      setInfoMsg(
        `Akun Wali Santri untuk ${cleanEmail} berhasil dibuat! Silakan buka email Anda untuk menyelesaikan verifikasi email dari Supabase, lalu masuk lewat form Login di bawah ini untuk menghubungkan data santri.`
      );
      showToast({
        variant: 'info',
        title: 'Periksa Email Verifikasi',
        message: `Tautan konfirmasi telah dikirim ke ${cleanEmail}.`,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mendaftarkan akun Wali Santri.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#fafbf9] text-slate-900 flex flex-col dark:bg-[#09110e] dark:text-slate-100">
      {/* Garis aksen identitas hijau-merah pondok */}
      <div aria-hidden="true" className="pondok-accent-line h-1 w-full shrink-0" />
      {/* Header Top Bar */}
      <header className="border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-sm sm:px-8 dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <SipondokLogo size="md" />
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
              aria-label={
                darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'
              }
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
              onClick={() => {
                setView('login');
                setAuthTab('login');
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                view === 'login'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Login Aplikasi</span>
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
              aria-label={
                darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'
              }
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
              initialDiagnostics={diag}
              onStatusChange={(newStatus) => setStatus(newStatus)}
              onDiagnosticsChange={(newDiag) => setDiag(newDiag)}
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
            {/* Left Showcase Panel — foto tampil natural utuh tanpa overlay hijau atau kartu penutup */}
            <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
              <div aria-hidden="true" className="pondok-accent-line h-1 w-full" />
              <div className="grid grid-cols-1 md:grid-cols-12 md:items-stretch">
                {/* Area Foto Asli Tanpa Tint/Blur/Teks Penutup */}
                <div className="md:col-span-7 bg-[#f4f3ef] dark:bg-slate-950 flex items-center justify-center">
                  <PondokPhoto
                    src={PONDOK_MEDIA.loginBackdrop.src}
                    alt={PONDOK_MEDIA.loginBackdrop.alt}
                    priority
                    className="w-full aspect-[695/859]"
                    imgClassName="h-full w-full object-cover object-top"
                  />
                </div>

                {/* Panel Sambutan Bersih di Sisi Kanan Foto */}
                <div className="md:col-span-5 flex flex-col justify-between gap-5 p-5 sm:p-6 bg-white dark:bg-slate-900">
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <SipondokLogo size="md" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#b91c1c] dark:text-red-400">
                          Administrasi Digital Pesantren
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Duren Mekar · Depok
                        </p>
                      </div>
                    </div>

                    <div>
                      <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                        Assalamu&apos;alaikum, Selamat Datang di SIPONDOK
                      </h1>
                      <div
                        aria-hidden="true"
                        className="pondok-accent-line mt-2.5 h-0.5 w-20 rounded-full"
                      />
                      <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        Sistem Informasi Pondok Pesantren Ulumul Qur&apos;an
                        Putra untuk pencatatan pembayaran, informasi tunggakan,
                        dan tabungan santri secara tertib dan aman.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
                    <div className="flex items-start gap-2.5">
                      <ReceiptText className="mt-0.5 h-4 w-4 shrink-0 text-[#c81e1e] dark:text-red-400" />
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Pembayaran &amp; Kuitansi
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Tunai satu pintu &amp; Virtual Account BSI.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Proteksi RLS Akun
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Wali santri hanya mengakses data putranya.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-[#c81e1e] dark:text-red-400" />
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Tabungan Santri Akurat
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Saldo sinkron dengan mutasi setoran &amp; penarikan.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Right Login / Setup Panel */}
            <div className="min-w-0 lg:col-span-5 lg:self-center space-y-4">
              {/* Status Koneksi Supabase */}
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                {loadingStatus ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Memeriksa koneksi database Supabase...
                  </p>
                ) : supabaseReady ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <p className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          Terhubung ke Supabase (
                          {diag?.urlStatus.host || supabaseHost})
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
                    {status?.configSync?.serviceRoleError && (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                        <span className="font-semibold">Perhatian Server Secret:</span>{' '}
                        {status.configSync.serviceRoleError}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-400">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>
                        {!isSupabaseConfigured
                          ? supabaseConfigError
                            ? 'Konfigurasi Supabase belum tepat'
                            : 'Supabase belum dikonfigurasi di Secrets'
                          : diag?.connectionStatus.ok &&
                              (diag?.databaseStatus.missingCount ?? 0) > 0
                            ? `Terhubung ke ${diag.urlStatus.host}, ${diag.databaseStatus.missingCount} tabel belum tersedia`
                            : 'Koneksi Supabase gagal'}
                      </span>
                    </p>
                    {(supabaseConfigError ||
                      diag?.connectionStatus.solution ||
                      diag?.databaseStatus.message) && (
                      <p className="text-xs text-slate-600 break-words dark:text-slate-400">
                        {supabaseConfigError ??
                          (!diag?.connectionStatus.ok
                            ? diag?.connectionStatus.message
                            : diag?.databaseStatus.message)}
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

              {/* 1. Form Lengkapi Profil Admin Pertama (jika akun Auth sudah login tapi belum ada profil admin) */}
              {pendingAdminSetup ? (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-start gap-2.5 border-b border-slate-200 pb-4 dark:border-slate-800">
                    <UserCheck className="mt-0.5 h-5 w-5 text-emerald-700 shrink-0 dark:text-emerald-400" />
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        Lengkapi Profil Admin Pertama
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Login Supabase Auth berhasil, namun profil admin di tabel{' '}
                        <code className="font-mono">profiles</code> belum siap.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                    Akun Auth aktif:{' '}
                    <span className="font-mono font-semibold">
                      {pendingAdminSetup.email ?? pendingAdminSetup.userId}
                    </span>
                  </div>

                  {status?.configSync?.serviceRoleError && (
                    <div
                      role="status"
                      className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{status.configSync.serviceRoleError}</span>
                    </div>
                  )}

                  <form
                    onSubmit={handleCompleteAdminProfile}
                    className="mt-4 space-y-4"
                  >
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
                        htmlFor="complete-nama"
                        className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                      >
                        Nama Lengkap Staf Admin
                      </label>
                      <input
                        id="complete-nama"
                        type="text"
                        required
                        value={completeNama}
                        onChange={(e) => setCompleteNama(e.target.value)}
                        placeholder="Contoh: Ust. Muhammad Riza Zikri"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="complete-username"
                          className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                        >
                          Username Login
                        </label>
                        <input
                          id="complete-username"
                          type="text"
                          required
                          value={completeUsername}
                          onChange={(e) => setCompleteUsername(e.target.value)}
                          placeholder="admin.riza"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="complete-wa"
                          className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                        >
                          Nomor WhatsApp (Opsional)
                        </label>
                        <input
                          id="complete-wa"
                          type="text"
                          value={completeWa}
                          onChange={(e) => setCompleteWa(e.target.value)}
                          placeholder="081234567890"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="complete-jabatan"
                        className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                      >
                        Jabatan
                      </label>
                      <input
                        id="complete-jabatan"
                        type="text"
                        value={completeJabatan}
                        onChange={(e) => setCompleteJabatan(e.target.value)}
                        placeholder="Kepala Tata Usaha & Bendahara Pondok"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>

                    <div className="space-y-2">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>
                          {submitting
                            ? 'Menyimpan Profil...'
                            : 'Simpan Profil Admin & Masuk Dashboard'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg('');
                          void logout();
                        }}
                        className="w-full rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Ganti Akun / Kembali ke Login
                      </button>
                    </div>
                  </form>
                </section>
              ) : (
                /* 2. Kartu Utama Login (Default) dengan Tab Daftar Wali Santri (+ Tab Daftar Admin Pertama bila belum ada admin) */
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  {supabaseReady && (
                    <div
                      role="tablist"
                      aria-label="Pilihan akses akun"
                      className={`mb-4 grid gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 ${
                        showSetupAdminTab ? 'grid-cols-3' : 'grid-cols-2'
                      }`}
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={authTab === 'login'}
                        onClick={() => {
                          setAuthTab('login');
                          setErrorMsg('');
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                          authTab === 'login'
                            ? 'bg-white text-emerald-800 shadow-sm ring-1 ring-emerald-600/20 dark:bg-slate-900 dark:text-emerald-400 dark:ring-emerald-500/30'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>Login Akun</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={authTab === 'register-wali'}
                        onClick={() => {
                          setAuthTab('register-wali');
                          setErrorMsg('');
                          setInfoMsg('');
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                          authTab === 'register-wali'
                            ? 'bg-white text-[#b91c1c] shadow-sm ring-1 ring-red-600/25 dark:bg-slate-900 dark:text-red-300 dark:ring-red-500/30'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        <UserPlus className="h-3.5 w-3.5 shrink-0" />
                        <span>Daftar Wali Santri</span>
                      </button>
                      {showSetupAdminTab && (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={authTab === 'setup-admin'}
                          onClick={() => {
                            setAuthTab('setup-admin');
                            setErrorMsg('');
                            setInfoMsg('');
                          }}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                            authTab === 'setup-admin'
                              ? 'bg-white text-emerald-800 shadow-sm ring-1 ring-emerald-600/20 dark:bg-slate-900 dark:text-emerald-400 dark:ring-emerald-500/30'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                          }`}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          <span>Admin Pertama</span>
                        </button>
                      )}
                    </div>
                  )}

                  {authTab === 'register-wali' && supabaseReady ? (
                    <>
                      <div className="flex items-start gap-2.5 border-b border-slate-200 pb-4 dark:border-slate-800">
                        <UserPlus className="mt-0.5 h-5 w-5 text-emerald-700 shrink-0 dark:text-emerald-400" />
                        <div>
                          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            Daftar Akun Wali Santri
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Buat akun mandiri untuk memantau tagihan, kuitansi
                            pembayaran, dan tabungan putra Anda di pondok.
                          </p>
                        </div>
                      </div>

                      <form
                        onSubmit={handleRegisterWali}
                        className="mt-4 space-y-3.5"
                      >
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
                            htmlFor="reg-wali-nama"
                            className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                          >
                            Nama Lengkap Wali Santri
                          </label>
                          <input
                            id="reg-wali-nama"
                            type="text"
                            required
                            value={waliNama}
                            onChange={(e) => setWaliNama(e.target.value)}
                            placeholder="Contoh: Bpk. Hendra Wijaya"
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="reg-wali-username"
                              className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                            >
                              Username
                            </label>
                            <input
                              id="reg-wali-username"
                              type="text"
                              required
                              value={waliUsername}
                              onChange={(e) => setWaliUsername(e.target.value)}
                              placeholder="wali.hendra"
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="reg-wali-wa"
                              className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                            >
                              Nomor WhatsApp
                            </label>
                            <input
                              id="reg-wali-wa"
                              type="tel"
                              required
                              value={waliWa}
                              onChange={(e) => setWaliWa(e.target.value)}
                              placeholder="081234567890"
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="reg-wali-email"
                            className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                          >
                            Alamat Email Aktif
                          </label>
                          <input
                            id="reg-wali-email"
                            type="email"
                            required
                            value={waliEmail}
                            onChange={(e) => setWaliEmail(e.target.value)}
                            placeholder="nama@email.com"
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="reg-wali-pass"
                            className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                          >
                            Password (minimal 6 karakter)
                          </label>
                          <div className="relative">
                            <input
                              id="reg-wali-pass"
                              type={showWaliPassword ? 'text' : 'password'}
                              required
                              value={waliPassword}
                              onChange={(e) => setWaliPassword(e.target.value)}
                              placeholder="Buat password akun Anda"
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 pr-10 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => setShowWaliPassword((v) => !v)}
                              aria-label={
                                showWaliPassword
                                  ? 'Sembunyikan password'
                                  : 'Lihat password'
                              }
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            >
                              {showWaliPassword ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                          Akun yang dibuat melalui halaman ini otomatis terdaftar
                          sebagai <strong>Wali Santri</strong>. Setelah masuk,
                          Anda akan diminta memverifikasi Nomor Induk Santri
                          (NIS) atau Kode Verifikasi Pondok.
                        </p>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#c81e1e] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#b91c1c] disabled:opacity-50 transition-colors dark:bg-red-600 dark:hover:bg-red-700"
                        >
                          <UserPlus className="h-4 w-4" />
                          <span>
                            {submitting
                              ? 'Mendaftarkan Akun...'
                              : 'Daftar Akun Wali Santri'}
                          </span>
                        </button>
                      </form>
                    </>
                  ) : authTab === 'setup-admin' && showSetupAdminTab ? (
                    <>
                      <div className="flex items-start gap-2.5 border-b border-slate-200 pb-4 dark:border-slate-800">
                        <UserPlus className="mt-0.5 h-5 w-5 text-emerald-700 shrink-0 dark:text-emerald-400" />
                        <div>
                          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            Buat Akun Admin Pertama
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Khusus jika Anda belum membuat akun di Supabase
                            Authentication. Jika sudah punya akun, gunakan tab{' '}
                            <strong>Login Admin / Akun</strong>.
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
                            required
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
                              required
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
                            Email Login (Opsional, otomatis dari username jika
                            kosong)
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
                            required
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
                            {submitting
                              ? 'Menyimpan...'
                              : 'Buat Akun Admin & Masuk'}
                          </span>
                        </button>
                      </form>
                    </>
                  ) : (
                    <>
                      <div className="flex items-start gap-2.5 border-b border-slate-200 pb-4 dark:border-slate-800">
                        <Lock className="mt-0.5 h-5 w-5 text-emerald-700 shrink-0 dark:text-emerald-400" />
                        <div>
                          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            Login Akun SIPONDOK
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Masuk sebagai Staf Administrasi atau Wali Santri
                            menggunakan email dan password akun Supabase Auth
                            Anda.
                          </p>
                        </div>
                      </div>

                      <form onSubmit={handleLogin} className="mt-4 space-y-4">
                        {infoMsg && (
                          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{infoMsg}</span>
                          </div>
                        )}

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
                            placeholder="admin@ulumulquran.sch.id atau username"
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
                                showPassword
                                  ? 'Sembunyikan password'
                                  : 'Lihat password'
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

                        {supabaseReady && (
                          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                            Wali santri belum memiliki akun?{' '}
                            <button
                              type="button"
                              onClick={() => {
                                setAuthTab('register-wali');
                                setErrorMsg('');
                                setInfoMsg('');
                              }}
                              className="font-semibold text-[#c81e1e] hover:underline dark:text-red-400"
                            >
                              Daftar Akun Wali Santri
                            </button>
                          </p>
                        )}

                        {!supabaseReady && !loadingStatus && (
                          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                            Tombol login aktif setelah konfigurasi Secrets dan 7
                            tabel Supabase selesai.
                          </p>
                        )}
                      </form>
                    </>
                  )}
                </section>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
