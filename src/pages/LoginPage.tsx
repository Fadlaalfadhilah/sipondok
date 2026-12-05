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
  ShieldCheck,
  Sun,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useSipondokData } from '../context/SipondokDataContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { PondokPhoto } from '../components/ui/PondokPhoto';
import { SipondokLogo } from '../components/ui/SipondokLogo';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs';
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
  const shouldReduceMotion = useReducedMotion();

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

  // First-run Admin Setup form
  const [adminNama, setAdminNama] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminWa, setAdminWa] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Complete-profile form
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
              message:
                'Profil Wali Santri Anda siap. Silakan hubungkan data santri.',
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
      setErrorMsg(
        'Masukkan nomor WhatsApp aktif yang valid (contoh: 081234567890).'
      );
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
        throw new Error(
          'Supabase Auth tidak mengembalikan data akun baru.'
        );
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

  /* Subviews: Status Supabase & Panduan Setup */
  if (view !== 'login') {
    return (
      <div className="min-h-screen flex flex-col bg-background text-foreground">
        <div
          aria-hidden="true"
          className="h-[2px] w-full shrink-0 pondok-accent-line"
        />
        <header className="border-b border-border bg-card px-4 py-3 sm:px-8">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <SipondokLogo size="sm" />
              <div>
                <p className="text-sm font-bold tracking-[0.06em] text-primary">
                  SIPONDOK
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Pondok Pesantren Ulumul Qur&apos;an Putra
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setView('login');
                  setAuthTab('login');
                }}
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Kembali ke Login</span>
              </Button>
              <Button
                variant={view === 'supabase-status' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setView('supabase-status')}
              >
                <Database className="h-3.5 w-3.5" />
                <span>Status Supabase</span>
              </Button>
              <Button
                variant={view === 'supabase-guide' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setView('supabase-guide')}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Panduan Setup</span>
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={toggleDarkMode}
                aria-label={
                  darkMode ? 'Tema Terang Ivory' : 'Tema Gelap Deep Emerald'
                }
              >
                {darkMode ? (
                  <Sun className="h-4 w-4 text-[#C6A66B]" />
                ) : (
                  <Moon className="h-4 w-4 text-primary" />
                )}
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-8">
          {view === 'supabase-status' && (
            <PengaturanDatabasePage
              initialDiagnostics={diag}
              onStatusChange={(newStatus) => setStatus(newStatus)}
              onDiagnosticsChange={(newDiag) => setDiag(newDiag)}
            />
          )}
          {view === 'supabase-guide' && <PanduanXamppPage />}
        </main>
      </div>
    );
  }

  /* Primary Architectural Monograph Split Canvas */
  return (
    <div className="min-h-screen flex flex-col bg-card text-foreground">
      <div
        aria-hidden="true"
        className="h-[2px] w-full shrink-0 pondok-accent-line"
      />

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
        {/* LEFT MONOGRAPH CANVAS — Deep Emerald Heritage & Official Photo */}
        <section
          aria-label="Identitas Pondok Pesantren Ulumul Qur'an Putra"
          className="flex flex-col justify-between gap-8 border-b border-[#C6A66B]/30 bg-[#123D32] px-6 py-8 text-[#F8F5ED] sm:px-10 sm:py-10 lg:col-span-6 lg:border-b-0 lg:border-r lg:px-12 lg:py-11"
        >
          {/* Masthead */}
          <div className="flex items-center justify-between gap-4 border-b border-[#C6A66B]/25 pb-5">
            <div className="flex min-w-0 items-center gap-3">
              <SipondokLogo size="md" />
              <div className="min-w-0">
                <p className="text-base font-bold tracking-[0.08em] text-[#FFFDF8]">
                  SIPONDOK
                </p>
                <p className="truncate text-xs text-[#C6A66B]">
                  Pondok Pesantren Ulumul Qur&apos;an Putra · Depok
                </p>
              </div>
            </div>
            <span className="hidden text-[10px] font-bold uppercase tracking-[0.18em] text-[#C6A66B]/90 sm:inline">
              Administrasi Digital
            </span>
          </div>

          {/* Centerpiece: Photo + Editorial Title */}
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: shouldReduceMotion ? 0 : 0.35,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="grid grid-cols-1 items-center gap-6 sm:grid-cols-12"
          >
            <div className="sm:col-span-6">
              <div className="border border-[#C6A66B]/55 bg-[#0B261F] p-1.5">
                <PondokPhoto
                  src={PONDOK_MEDIA.loginBackdrop.src}
                  alt={PONDOK_MEDIA.loginBackdrop.alt}
                  priority
                  className="aspect-[695/859] w-full"
                  imgClassName="h-full w-full object-cover object-top"
                />
              </div>
            </div>

            <div className="space-y-3 sm:col-span-6">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#C6A66B]">
                Duren Mekar · Bojongsari
              </p>
              <h1 className="text-2xl font-bold leading-snug tracking-tight text-[#FFFDF8] sm:text-3xl">
                Assalamu&apos;alaikum, Selamat Datang di SIPONDOK
              </h1>
              <div className="h-px w-20 bg-[#C6A66B]/70" />
              <p className="text-xs leading-relaxed text-[#E5DCCB]/90 sm:text-sm">
                Platform tata kelola keuangan, tagihan santri, dan buku
                tabungan uang saku resmi Pondok Pesantren Ulumul Qur&apos;an
                Putra secara tertib dan transparan.
              </p>
            </div>
          </motion.div>

          {/* 3 Editorial Pillars Separated by Hairlines */}
          <div className="grid grid-cols-1 gap-4 border-t border-[#C6A66B]/25 pt-6 sm:grid-cols-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#C6A66B]">
                01. Pembayaran Satu Pintu
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#E5DCCB]/85">
                Pencatatan kuitansi tunai &amp; pemantauan Virtual Account BSI.
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#C6A66B]">
                02. Proteksi RLS Wali
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#E5DCCB]/85">
                Wali santri hanya mengakses riwayat dan tagihan putranya.
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#C6A66B]">
                03. Akurasi Tabungan
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#E5DCCB]/85">
                Saldo uang saku sinkron dengan setiap mutasi setoran &amp;
                penarikan.
              </p>
            </div>
          </div>
        </section>

        {/* RIGHT AUTH CANVAS — Borderless Form Directly on Institutional Surface */}
        <section
          aria-label="Formulir masuk dan pendaftaran akun"
          className="flex flex-col justify-between bg-card px-6 py-6 text-card-foreground sm:px-10 sm:py-8 lg:col-span-6 lg:px-14 lg:py-10"
        >
          {/* Minimal Top Utility Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="default"
                size="sm"
                onClick={() => setView('login')}
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Login</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setView('supabase-status')}
              >
                <Database className="h-3.5 w-3.5" />
                <span>Status Supabase</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setView('supabase-guide')}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Panduan</span>
              </Button>
            </div>

            <Button
              variant="outline"
              size="icon-sm"
              onClick={toggleDarkMode}
              aria-label={
                darkMode
                  ? 'Aktifkan tema terang Ivory'
                  : 'Aktifkan tema gelap Deep Emerald'
              }
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-[#C6A66B]" />
              ) : (
                <Moon className="h-4 w-4 text-primary" />
              )}
            </Button>
          </div>

          {/* Centered Borderless Auth Container */}
          <div className="mx-auto my-auto w-full max-w-md py-6">
            {/* Compact Inline Supabase Readiness Strip */}
            <div className="mb-6 border-b border-border pb-4">
              {loadingStatus ? (
                <p className="text-xs text-muted-foreground">
                  Memeriksa koneksi database Supabase...
                </p>
              ) : supabaseReady ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <p className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Terhubung ({diag?.urlStatus.host || supabaseHost})
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setView('supabase-status')}
                      className="text-xs font-semibold text-muted-foreground hover:text-primary hover:underline"
                    >
                      Detail Status
                    </button>
                  </div>
                  {status?.configSync?.serviceRoleError && (
                    <p className="border border-[#C6A66B]/45 bg-background px-3 py-2 text-[11px] leading-relaxed text-[#762F3B] dark:text-[#E2C893]">
                      <span className="font-bold">Perhatian Secret:</span>{' '}
                      {status.configSync.serviceRoleError}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="inline-flex items-center gap-2 text-xs font-bold text-[#762F3B] dark:text-[#E2C893]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      {!isSupabaseConfigured
                        ? supabaseConfigError
                          ? 'Konfigurasi Supabase belum tepat'
                          : 'Supabase belum dikonfigurasi'
                        : diag?.connectionStatus.ok &&
                            (diag?.databaseStatus.missingCount ?? 0) > 0
                          ? `Terhubung ke ${diag.urlStatus.host}, ${diag.databaseStatus.missingCount} tabel belum tersedia`
                          : 'Koneksi Supabase gagal'}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => setView('supabase-status')}
                    >
                      Periksa Status
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setView('supabase-guide')}
                    >
                      Panduan Setup
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {pendingAdminSetup ? (
              <div>
                <div className="flex items-start gap-2.5 border-b border-border pb-4">
                  <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-foreground">
                      Lengkapi Profil Admin Pertama
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Login Supabase Auth berhasil, namun profil admin di tabel{' '}
                      <code>profiles</code> belum siap.
                    </p>
                  </div>
                </div>

                <div className="mt-4 border border-[#C6A66B]/40 bg-background px-3 py-2 text-xs text-primary">
                  Akun Auth aktif:{' '}
                  <span className="font-bold">
                    {pendingAdminSetup.email ?? pendingAdminSetup.userId}
                  </span>
                </div>

                <form
                  onSubmit={handleCompleteAdminProfile}
                  className="mt-5 space-y-4"
                >
                  {errorMsg && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2.5 text-xs text-[#762F3B] dark:text-[#E89AA6]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <div>
                    <Label htmlFor="complete-nama" className="mb-1.5 block">
                      Nama Lengkap Staf Admin
                    </Label>
                    <Input
                      id="complete-nama"
                      type="text"
                      required
                      value={completeNama}
                      onChange={(e) => setCompleteNama(e.target.value)}
                      placeholder="Contoh: Ust. Muhammad Riza Zikri"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <Label
                        htmlFor="complete-username"
                        className="mb-1.5 block"
                      >
                        Username Login
                      </Label>
                      <Input
                        id="complete-username"
                        type="text"
                        required
                        value={completeUsername}
                        onChange={(e) => setCompleteUsername(e.target.value)}
                        placeholder="admin.riza"
                      />
                    </div>
                    <div>
                      <Label htmlFor="complete-wa" className="mb-1.5 block">
                        Nomor WhatsApp
                      </Label>
                      <Input
                        id="complete-wa"
                        type="text"
                        value={completeWa}
                        onChange={(e) => setCompleteWa(e.target.value)}
                        placeholder="081234567890"
                        className="tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="complete-jabatan" className="mb-1.5 block">
                      Jabatan
                    </Label>
                    <Input
                      id="complete-jabatan"
                      type="text"
                      value={completeJabatan}
                      onChange={(e) => setCompleteJabatan(e.target.value)}
                      placeholder="Kepala Tata Usaha & Bendahara Pondok"
                    />
                  </div>

                  <div className="space-y-2 pt-1">
                    <Button
                      type="submit"
                      size="lg"
                      disabled={submitting}
                      className="w-full"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>
                        {submitting
                          ? 'Menyimpan Profil...'
                          : 'Simpan Profil Admin & Masuk'}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setErrorMsg('');
                        void logout();
                      }}
                      className="w-full"
                    >
                      Ganti Akun / Kembali ke Login
                    </Button>
                  </div>
                </form>
              </div>
            ) : (
              <div>
                {supabaseReady && (
                  <Tabs
                    value={authTab}
                    onValueChange={(v) => {
                      setAuthTab(v as AuthTab);
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="mb-6"
                  >
                    <TabsList
                      className={`grid w-full ${
                        showSetupAdminTab ? 'grid-cols-3' : 'grid-cols-2'
                      }`}
                    >
                      <TabsTrigger value="login">
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>Login Akun</span>
                      </TabsTrigger>
                      <TabsTrigger value="register-wali">
                        <UserPlus className="h-3.5 w-3.5 shrink-0" />
                        <span>Daftar Wali</span>
                      </TabsTrigger>
                      {showSetupAdminTab && (
                        <TabsTrigger value="setup-admin">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                          <span>Admin Pertama</span>
                        </TabsTrigger>
                      )}
                    </TabsList>
                  </Tabs>
                )}

                {authTab === 'register-wali' && supabaseReady ? (
                  <>
                    <div className="border-b border-border pb-4">
                      <h2 className="text-xl font-bold text-foreground">
                        Daftar Akun Wali Santri
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Buat akun mandiri untuk memantau tagihan, kuitansi
                        pembayaran, dan tabungan putra Anda.
                      </p>
                    </div>

                    <form
                      onSubmit={handleRegisterWali}
                      className="mt-5 space-y-4"
                    >
                      {errorMsg && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2.5 text-xs text-[#762F3B] dark:text-[#E89AA6]"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{errorMsg}</span>
                        </div>
                      )}

                      <div>
                        <Label htmlFor="reg-wali-nama" className="mb-1.5 block">
                          Nama Lengkap Wali Santri
                        </Label>
                        <Input
                          id="reg-wali-nama"
                          type="text"
                          required
                          value={waliNama}
                          onChange={(e) => setWaliNama(e.target.value)}
                          placeholder="Contoh: Bpk. Hendra Wijaya"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <Label
                            htmlFor="reg-wali-username"
                            className="mb-1.5 block"
                          >
                            Username
                          </Label>
                          <Input
                            id="reg-wali-username"
                            type="text"
                            required
                            value={waliUsername}
                            onChange={(e) => setWaliUsername(e.target.value)}
                            placeholder="wali.hendra"
                          />
                        </div>
                        <div>
                          <Label htmlFor="reg-wali-wa" className="mb-1.5 block">
                            Nomor WhatsApp
                          </Label>
                          <Input
                            id="reg-wali-wa"
                            type="tel"
                            required
                            value={waliWa}
                            onChange={(e) => setWaliWa(e.target.value)}
                            placeholder="081234567890"
                            className="tabular-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <Label htmlFor="reg-wali-email" className="mb-1.5 block">
                          Alamat Email Aktif
                        </Label>
                        <Input
                          id="reg-wali-email"
                          type="email"
                          required
                          value={waliEmail}
                          onChange={(e) => setWaliEmail(e.target.value)}
                          placeholder="nama@email.com"
                        />
                      </div>

                      <div>
                        <Label htmlFor="reg-wali-pass" className="mb-1.5 block">
                          Password (minimal 6 karakter)
                        </Label>
                        <div className="relative">
                          <Input
                            id="reg-wali-pass"
                            type={showWaliPassword ? 'text' : 'password'}
                            required
                            value={waliPassword}
                            onChange={(e) => setWaliPassword(e.target.value)}
                            placeholder="Buat password akun Anda"
                            className="pr-10"
                          />
                          <button
                            type="button"
                            onClick={() => setShowWaliPassword((v) => !v)}
                            aria-label={
                              showWaliPassword
                                ? 'Sembunyikan password'
                                : 'Lihat password'
                            }
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                          >
                            {showWaliPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <p className="border border-border bg-background px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                        Akun ini terdaftar sebagai <strong>Wali Santri</strong>.
                        Setelah masuk, Anda akan diminta memverifikasi NIS atau
                        Kode Verifikasi Pondok.
                      </p>

                      <Button
                        type="submit"
                        variant="burgundy"
                        size="lg"
                        disabled={submitting}
                        className="w-full"
                      >
                        <UserPlus className="h-4 w-4" />
                        <span>
                          {submitting
                            ? 'Mendaftarkan Akun...'
                            : 'Daftar Akun Wali Santri'}
                        </span>
                      </Button>
                    </form>
                  </>
                ) : authTab === 'setup-admin' && showSetupAdminTab ? (
                  <>
                    <div className="border-b border-border pb-4">
                      <h2 className="text-xl font-bold text-foreground">
                        Buat Akun Admin Pertama
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Khusus jika Anda belum membuat akun admin di Supabase
                        Authentication.
                      </p>
                    </div>

                    <form onSubmit={handleSetupAdmin} className="mt-5 space-y-4">
                      {errorMsg && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2.5 text-xs text-[#762F3B] dark:text-[#E89AA6]"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{errorMsg}</span>
                        </div>
                      )}

                      <div>
                        <Label htmlFor="setup-nama" className="mb-1.5 block">
                          Nama Lengkap Staf Admin
                        </Label>
                        <Input
                          id="setup-nama"
                          type="text"
                          required
                          value={adminNama}
                          onChange={(e) => setAdminNama(e.target.value)}
                          placeholder="Contoh: Ust. Muhammad Riza Zikri"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <Label htmlFor="setup-user" className="mb-1.5 block">
                            Username Login
                          </Label>
                          <Input
                            id="setup-user"
                            type="text"
                            required
                            value={adminUsername}
                            onChange={(e) => setAdminUsername(e.target.value)}
                            placeholder="admin.riza"
                          />
                        </div>
                        <div>
                          <Label htmlFor="setup-wa" className="mb-1.5 block">
                            Nomor WhatsApp
                          </Label>
                          <Input
                            id="setup-wa"
                            type="text"
                            value={adminWa}
                            onChange={(e) => setAdminWa(e.target.value)}
                            placeholder="081234567890"
                            className="tabular-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <Label htmlFor="setup-email" className="mb-1.5 block">
                          Email Login (Opsional)
                        </Label>
                        <Input
                          id="setup-email"
                          type="email"
                          value={adminEmail}
                          onChange={(e) => setAdminEmail(e.target.value)}
                          placeholder="admin@ulumulquran.sch.id"
                        />
                      </div>

                      <div>
                        <Label htmlFor="setup-pass" className="mb-1.5 block">
                          Password (minimal 6 karakter)
                        </Label>
                        <Input
                          id="setup-pass"
                          type="password"
                          required
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          placeholder="Masukkan password aman"
                        />
                      </div>

                      <Button
                        type="submit"
                        size="lg"
                        disabled={submitting}
                        className="w-full"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>
                          {submitting
                            ? 'Menyimpan...'
                            : 'Buat Akun Admin & Masuk'}
                        </span>
                      </Button>
                    </form>
                  </>
                ) : (
                  <>
                    <div className="border-b border-border pb-4">
                      <h2 className="text-xl font-bold text-foreground">
                        Login Akun SIPONDOK
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Masuk sebagai Staf Administrasi atau Wali Santri
                        menggunakan akun Supabase Auth Anda.
                      </p>
                    </div>

                    <form onSubmit={handleLogin} className="mt-5 space-y-4">
                      {infoMsg && (
                        <div className="flex items-start gap-2 border border-primary/40 bg-background px-3 py-2.5 text-xs text-primary">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{infoMsg}</span>
                        </div>
                      )}

                      {errorMsg && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2.5 text-xs text-[#762F3B] dark:text-[#E89AA6]"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{errorMsg}</span>
                        </div>
                      )}

                      <div>
                        <Label
                          htmlFor="login-username"
                          className="mb-1.5 block"
                        >
                          Email atau Username
                        </Label>
                        <Input
                          id="login-username"
                          type="text"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="admin@ulumulquran.sch.id atau username"
                        />
                      </div>

                      <div>
                        <Label
                          htmlFor="login-password"
                          className="mb-1.5 block"
                        >
                          Password
                        </Label>
                        <div className="relative">
                          <Input
                            id="login-password"
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Masukkan password"
                            className="pr-10"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={
                              showPassword
                                ? 'Sembunyikan password'
                                : 'Lihat password'
                            }
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <Button
                        type="submit"
                        size="lg"
                        disabled={submitting || !supabaseReady}
                        className="w-full"
                      >
                        {submitting ? 'Memeriksa Akun...' : 'Masuk ke SIPONDOK'}
                      </Button>

                      {supabaseReady && (
                        <p className="text-center text-xs text-muted-foreground">
                          Wali santri belum memiliki akun?{' '}
                          <button
                            type="button"
                            onClick={() => {
                              setAuthTab('register-wali');
                              setErrorMsg('');
                              setInfoMsg('');
                            }}
                            className="font-bold text-[#762F3B] hover:underline dark:text-[#C6A66B]"
                          >
                            Daftar Akun Wali Santri
                          </button>
                        </p>
                      )}

                      {!supabaseReady && !loadingStatus && (
                        <p className="text-center text-xs text-muted-foreground">
                          Tombol login aktif setelah konfigurasi Secrets dan 7
                          tabel Supabase selesai.
                        </p>
                      )}
                    </form>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Institutional Footer */}
          <p className="border-t border-border pt-4 text-center text-[11px] text-muted-foreground">
            Pondok Pesantren Ulumul Qur&apos;an Putra · Sistem Informasi
            Keuangan &amp; Tabungan Santri
          </p>
        </section>
      </div>
    </div>
  );
}
