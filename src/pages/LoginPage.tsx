import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  UserPlus,
  X,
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
import { googleAuthApi, supabaseServerApi } from '../services/supabaseApi';
import { runFrontendSupabaseDiagnostics } from '../services/supabaseDiagnostics';
import type {
  ClientSupabaseDiagnostics,
  GoogleAuthStatus,
  SupabaseStatus,
  WaliSantriOption,
} from '../types/sipondok';
import { isValidSixDigitPin } from '../utils/sipondokLogic';
import { PanduanXamppPage } from './admin/PanduanXamppPage';
import { PengaturanDatabasePage } from './admin/PengaturanDatabasePage';

type SetupView = 'login' | 'supabase-status' | 'supabase-guide';
type AuthTab = 'login' | 'register-wali' | 'setup-admin';

interface PendingGoogleWaliContext {
  santriId?: number;
  noWa?: string;
  namaSantri?: string;
  nomorInduk?: string;
}

function GoogleIconSvg() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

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
  const [loginMethod, setLoginMethod] = useState<'pin' | 'password'>(() => {
    try {
      return window.localStorage.getItem('sipondok_login_method') === 'pin'
        ? 'pin'
        : 'password';
    } catch {
      return 'password';
    }
  });
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [showPinInput, setShowPinInput] = useState(false);

  // Lupa PIN flow
  const [forgotPinOpen, setForgotPinOpen] = useState(false);
  const [forgotPinMethod, setForgotPinMethod] = useState<'google' | 'password'>(
    'google'
  );
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetAccountPassword, setResetAccountPassword] = useState('');
  const [resetNewPin, setResetNewPin] = useState('');
  const [resetConfirmPin, setResetConfirmPin] = useState('');
  const [showResetPin, setShowResetPin] = useState(false);
  const [verifiedGoogleReset, setVerifiedGoogleReset] = useState<{
    accessToken: string;
    refreshToken: string;
    profile: Awaited<ReturnType<typeof supabaseServerApi.ensureWaliProfile>>['user'];
    email: string | null;
  } | null>(null);

  // Self-Registration Wali Santri form
  const [waliNama, setWaliNama] = useState('');
  const [waliUsername, setWaliUsername] = useState('');
  const [waliEmail, setWaliEmail] = useState('');
  const [waliWa, setWaliWa] = useState('');
  const [waliPassword, setWaliPassword] = useState('');
  const [showWaliPassword, setShowWaliPassword] = useState(false);
  const [santriOptions, setSantriOptions] = useState<WaliSantriOption[]>([]);
  const [loadingSantriOptions, setLoadingSantriOptions] = useState(false);
  const [santriOptionsError, setSantriOptionsError] = useState('');
  const [selectedRegKelas, setSelectedRegKelas] = useState('');
  const [selectedRegSantriId, setSelectedRegSantriId] = useState('');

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
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleStatus, setGoogleStatus] = useState<GoogleAuthStatus | null>(null);
  const [showGoogleSetupGuide, setShowGoogleSetupGuide] = useState(false);
  const [showManualEmailRegister, setShowManualEmailRegister] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const pendingGoogleWaliRef = useRef<PendingGoogleWaliContext | null>(null);
  const googlePurposeRef = useRef<'login' | 'register-wali' | 'reset-pin'>('login');
  const googlePopupRef = useRef<Window | null>(null);
  const googlePollTimerRef = useRef<number | null>(null);
  const googleFocusTimerRef = useRef<number | null>(null);
  const oauthCompletedRef = useRef(false);
  const finalizeGoogleTokensRef = useRef<
    | ((
        accessToken: string,
        refreshToken: string,
        googleProfileHint?: { email?: string; name?: string }
      ) => Promise<void>)
    | null
  >(null);

  async function refreshStatus() {
    setLoadingStatus(true);
    try {
      const [clientResult, srvResult, gStatus] = await Promise.all([
        runFrontendSupabaseDiagnostics(),
        supabaseServerApi.getStatus().catch(() => null),
        googleAuthApi.getStatus(window.location.origin).catch(() => null),
      ]);
      setDiag(clientResult);
      setStatus(srvResult);
      setGoogleStatus(gStatus);
    } catch {
      setDiag(null);
      setStatus(null);
      setGoogleStatus(null);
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

  async function fetchWaliSantriOptions() {
    setLoadingSantriOptions(true);
    setSantriOptionsError('');
    try {
      const res = await supabaseServerApi.getWaliSantriOptions();
      setSantriOptions(res.options);
    } catch (err) {
      setSantriOptionsError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar kelas dan santri dari database.'
      );
    } finally {
      setLoadingSantriOptions(false);
    }
  }

  useEffect(() => {
    if (supabaseReady && authTab === 'register-wali') {
      void fetchWaliSantriOptions();
    }
  }, [supabaseReady, authTab]);

  const kelasOptions = useMemo(() => {
    const unique = Array.from(
      new Set(santriOptions.map((s) => s.kelas.trim()).filter(Boolean))
    );
    return unique.sort((a, b) =>
      a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' })
    );
  }, [santriOptions]);

  const santriInSelectedKelas = useMemo(() => {
    if (!selectedRegKelas) return [];
    return santriOptions
      .filter((s) => s.kelas.trim() === selectedRegKelas)
      .sort((a, b) => a.nama_santri.localeCompare(b.nama_santri, 'id'));
  }, [santriOptions, selectedRegKelas]);

  const selectedSantriOption = useMemo(
    () =>
      santriOptions.find((s) => String(s.id) === selectedRegSantriId) ?? null,
    [santriOptions, selectedRegSantriId]
  );

  function switchLoginMethod(next: 'pin' | 'password') {
    setLoginMethod(next);
    setForgotPinOpen(false);
    setVerifiedGoogleReset(null);
    setErrorMsg('');
    setInfoMsg('');
    try {
      window.localStorage.setItem('sipondok_login_method', next);
    } catch {
      // Abaikan
    }
  }

  async function handlePinLogin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanId = identifier.trim();
    const cleanPin = pinInput.replace(/\D/g, '').slice(0, 6);

    if (!cleanId) {
      setErrorMsg('Masukkan Email, Username, atau NIS Anak Anda terlebih dahulu.');
      return;
    }
    if (!isValidSixDigitPin(cleanPin)) {
      setErrorMsg('Masukkan PIN Login berupa tepat 6 digit angka.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await supabaseServerApi.loginWithWaliPin({
        identifier: cleanId,
        pin: cleanPin,
      });

      try {
        window.localStorage.setItem('sipondok_login_method', 'pin');
      } catch {
        // Abaikan
      }

      await hydrateSupabaseSession({
        accessToken: res.session.access_token,
        refreshToken: res.session.refresh_token,
        profile: res.user,
        hasPin: true,
      });

      showToast({
        variant: 'success',
        title: `Assalamu'alaikum, ${res.user.nama_lengkap}`,
        message: 'Login PIN Wali Santri berhasil.',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Login PIN gagal. Periksa kembali identitas akun dan PIN 6 angka Anda.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitResetPin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanPin = resetNewPin.replace(/\D/g, '').slice(0, 6);
    const cleanConfirm = resetConfirmPin.replace(/\D/g, '').slice(0, 6);

    if (!isValidSixDigitPin(cleanPin)) {
      setErrorMsg('PIN baru harus terdiri dari tepat 6 digit angka.');
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setErrorMsg('Konfirmasi PIN baru tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      if (verifiedGoogleReset) {
        await supabaseServerApi.setWaliPin(verifiedGoogleReset.accessToken, {
          pin: cleanPin,
          confirmPin: cleanConfirm,
          mode: 'reset_verified',
        });

        try {
          window.localStorage.setItem('sipondok_login_method', 'pin');
        } catch {
          // Abaikan
        }

        await hydrateSupabaseSession({
          accessToken: verifiedGoogleReset.accessToken,
          refreshToken: verifiedGoogleReset.refreshToken,
          profile: verifiedGoogleReset.profile,
          hasPin: true,
        });

        showToast({
          variant: 'success',
          title: 'PIN Baru Aktif',
          message: 'PIN login berhasil diperbarui melalui verifikasi Google.',
        });
        return;
      }

      const cleanId = resetIdentifier.trim();
      if (!cleanId || !resetAccountPassword) {
        setErrorMsg(
          'Masukkan Email / Username / NIS Anak dan password akun Anda untuk verifikasi.'
        );
        return;
      }

      const res = await supabaseServerApi.resetWaliPinWithPassword({
        identifier: cleanId,
        password: resetAccountPassword,
        pin: cleanPin,
        confirmPin: cleanConfirm,
      });

      try {
        window.localStorage.setItem('sipondok_login_method', 'pin');
      } catch {
        // Abaikan
      }

      await hydrateSupabaseSession({
        accessToken: res.session.access_token,
        refreshToken: res.session.refresh_token,
        profile: res.user,
        hasPin: true,
      });

      showToast({
        variant: 'success',
        title: 'PIN Baru Tersimpan',
        message: 'PIN baru aktif dan Anda langsung masuk ke portal Wali Santri.',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengatur ulang PIN login.'
      );
    } finally {
      setSubmitting(false);
    }
  }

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
            const metaSantriId =
              meta.santri_id !== undefined && meta.santri_id !== null
                ? Number(meta.santri_id)
                : undefined;
            const ensured = await supabaseServerApi.ensureWaliProfile(
              accessToken,
              {
                nama_lengkap: metaNama,
                username: metaUsername,
                no_wa: metaWa ?? undefined,
                santri_id:
                  metaSantriId && Number.isInteger(metaSantriId)
                    ? metaSantriId
                    : undefined,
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
              message: ensured.linkedSantri
                ? `Data santri ${ensured.linkedSantri.nama_santri} (${ensured.linkedSantri.nomor_induk}) berhasil terhubung.`
                : 'Profil Wali Santri Anda siap. Silakan hubungkan data santri.',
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

        const authMeta = (authData.user.user_metadata ?? {}) as Record<
          string,
          unknown
        >;
        if (profile.role === 'wali_santri' && authMeta.santri_id) {
          await supabaseServerApi
            .ensureWaliProfile(accessToken, {
              santri_id: Number(authMeta.santri_id),
            })
            .catch(() => undefined);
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
          const metaSantriId =
            meta.santri_id !== undefined && meta.santri_id !== null
              ? Number(meta.santri_id)
              : undefined;
          const ensured = await supabaseServerApi.ensureWaliProfile(
            res.session.access_token,
            {
              nama_lengkap:
                typeof meta.nama_lengkap === 'string' && meta.nama_lengkap.trim()
                  ? meta.nama_lengkap.trim()
                  : trimmedId,
              username: trimmedId.toLowerCase(),
              no_wa: typeof meta.no_wa === 'string' ? meta.no_wa : undefined,
              santri_id:
                metaSantriId && Number.isInteger(metaSantriId)
                  ? metaSantriId
                  : undefined,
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
            message: ensured.linkedSantri
              ? `Terhubung ke data santri ${ensured.linkedSantri.nama_santri} (${ensured.linkedSantri.nomor_induk}).`
              : 'Berhasil masuk ke portal Wali Santri SIPONDOK.',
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
        hasPin: res.hasPin,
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
    if (!selectedRegKelas || !selectedSantriOption) {
      setErrorMsg(
        'Silakan pilih kelas dan nama putra Anda (Nama - NIS) sesuai database pondok.'
      );
      return;
    }
    if (selectedSantriOption.already_linked) {
      setErrorMsg(
        `Santri ${selectedSantriOption.nama_santri} - ${selectedSantriOption.nomor_induk} sudah terhubung ke akun wali lain.`
      );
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
              santri_id: selectedSantriOption.id,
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
            santri_id: selectedSantriOption.id,
          }
        );

        await hydrateSupabaseSession({
          accessToken: signUpData.session.access_token,
          refreshToken: signUpData.session.refresh_token,
          profile: ensured.user,
        });

        showToast({
          variant: ensured.linkNotice ? 'info' : 'success',
          title: ensured.linkedSantri
            ? 'Akun Wali & Santri Terhubung'
            : 'Akun Wali Santri Berhasil Dibuat',
          message: ensured.linkedSantri
            ? `Selamat datang! Akun Anda langsung terhubung ke ${ensured.linkedSantri.nama_santri} (${ensured.linkedSantri.nomor_induk}).`
            : ensured.linkNotice ??
              'Akun wali siap digunakan. Silakan periksa penautan santri di beranda.',
        });
        return;
      }

      setWaliPassword('');
      setIdentifier(cleanEmail);
      setAuthTab('login');
      setInfoMsg(
        `Akun Wali Santri untuk ${cleanEmail} berhasil dibuat dengan pilihan putra ${selectedSantriOption.nama_santri} - ${selectedSantriOption.nomor_induk}. Selesaikan verifikasi email dari Supabase, lalu masuk lewat form Login untuk langsung mengakses data putra Anda.`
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

  async function finalizeGoogleTokens(
    accessToken: string,
    refreshToken: string,
    googleProfileHint?: { email?: string; name?: string }
  ) {
    if (!supabase) {
      throw new Error('Klien Supabase belum siap.');
    }

    const pendingWali = pendingGoogleWaliRef.current;
    pendingGoogleWaliRef.current = null;

    const { data: userRes, error: userErr } =
      await supabase.auth.getUser(accessToken);

    if (userErr || !userRes.user) {
      throw new Error(
        userErr?.message || 'Gagal membaca data akun Google dari Supabase.'
      );
    }

    const authUser = userRes.user;
    const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
    const rawName =
      googleProfileHint?.name ||
      (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
      (typeof meta.name === 'string' && meta.name.trim()) ||
      (typeof meta.nama_lengkap === 'string' && meta.nama_lengkap.trim()) ||
      authUser.email?.split('@')[0] ||
      'Wali Santri';

    const latestStatus =
      status ?? (await supabaseServerApi.getStatus().catch(() => null));

    try {
      const ensured = await supabaseServerApi.ensureWaliProfile(accessToken, {
        nama_lengkap: String(rawName),
        no_wa: pendingWali?.noWa || undefined,
        santri_id: pendingWali?.santriId,
      });

      if (googlePurposeRef.current === 'reset-pin') {
        if (ensured.user.role !== 'wali_santri') {
          throw new Error(
            'Reset PIN hanya berlaku untuk akun Wali Santri. Admin silakan login menggunakan Google atau Password.'
          );
        }
        setVerifiedGoogleReset({
          accessToken,
          refreshToken,
          profile: ensured.user,
          email: authUser.email ?? googleProfileHint?.email ?? null,
        });
        setForgotPinOpen(true);
        setForgotPinMethod('google');
        setResetNewPin('');
        setResetConfirmPin('');
        setInfoMsg(
          `Akun Google (${authUser.email ?? ensured.user.username}) terverifikasi. Silakan buat PIN baru 6 angka di bawah ini.`
        );
        return;
      }

      await hydrateSupabaseSession({
        accessToken,
        refreshToken,
        profile: ensured.user,
        hasPin: ensured.hasPin,
      });

      showToast({
        variant: ensured.linkNotice ? 'info' : 'success',
        title: `Assalamu'alaikum, ${ensured.user.nama_lengkap}`,
        message: ensured.linkedSantri
          ? `Login Google berhasil & terhubung ke ${ensured.linkedSantri.nama_santri} (${ensured.linkedSantri.nomor_induk}).`
          : ensured.linkNotice ||
            (ensured.user.role === 'admin'
              ? 'Berhasil masuk ke Dashboard Admin SIPONDOK via Google.'
              : 'Berhasil masuk ke portal Wali Santri via Google.'),
      });
    } catch (ensureErr) {
      const msg =
        ensureErr instanceof Error ? ensureErr.message : String(ensureErr);
      if (latestStatus?.needsAdminSetup || /belum ada akun admin/i.test(msg)) {
        const email = authUser.email ?? googleProfileHint?.email ?? null;
        const prefix = email ? email.split('@')[0] : 'admin';
        setPendingAdminSetup({
          userId: authUser.id,
          email,
          accessToken,
          refreshToken,
          suggestedName: String(rawName) || prefix,
          suggestedUsername:
            prefix.toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'admin',
          existingNoWa: null,
        });
        showToast({
          variant: 'info',
          title: 'Login Google Berhasil',
          message:
            'Lengkapi profil admin pertama untuk membuka Dashboard Admin.',
        });
        return;
      }
      throw ensureErr;
    }
  }

  finalizeGoogleTokensRef.current = finalizeGoogleTokens;

  function clearGoogleWaitTimers() {
    if (googlePollTimerRef.current !== null) {
      window.clearInterval(googlePollTimerRef.current);
      googlePollTimerRef.current = null;
    }
    if (googleFocusTimerRef.current !== null) {
      window.clearTimeout(googleFocusTimerRef.current);
      googleFocusTimerRef.current = null;
    }
  }

  function cancelGoogleAuth(showCancelMessage = false) {
    clearGoogleWaitTimers();
    if (googlePopupRef.current) {
      try {
        if (!googlePopupRef.current.closed) {
          googlePopupRef.current.close();
        }
      } catch {
        // Abaikan jika browser membatasi akses popup
      }
    }
    googlePopupRef.current = null;
    pendingGoogleWaliRef.current = null;
    setGoogleLoading(false);
    if (showCancelMessage) {
      setInfoMsg(
        'Proses Google dibatalkan. Anda dapat mencoba lagi atau login dengan PIN / Password.'
      );
    }
  }

  useEffect(() => {
    const processOAuthPayload = (data: unknown) => {
      const payload = data as
        | {
            type?: string;
            error?: string;
            hash?: string;
            search?: string;
            session?: { access_token?: string; refresh_token?: string };
            googleProfile?: { email?: string; name?: string };
          }
        | undefined;

      if (!payload || payload.type !== 'SIPONDOK_GOOGLE_AUTH') return;
      if (oauthCompletedRef.current) return;

      oauthCompletedRef.current = true;
      clearGoogleWaitTimers();

      if (googlePopupRef.current && !googlePopupRef.current.closed) {
        try {
          googlePopupRef.current.close();
        } catch {
          // Abaikan
        }
      }
      googlePopupRef.current = null;

      void (async () => {
        try {
          if (payload.error) {
            throw new Error(payload.error);
          }

          const finalize = finalizeGoogleTokensRef.current;
          if (!finalize) {
            throw new Error('Handler autentikasi Google belum siap.');
          }

          if (
            payload.session?.access_token &&
            payload.session?.refresh_token
          ) {
            await finalize(
              payload.session.access_token,
              payload.session.refresh_token,
              payload.googleProfile
            );
            return;
          }

          const hashParams = new URLSearchParams(
            (payload.hash || '').replace(/^#/, '')
          );
          const searchParams = new URLSearchParams(
            (payload.search || '').replace(/^\?/, '')
          );

          const oauthErr =
            hashParams.get('error_description') ||
            searchParams.get('error_description') ||
            hashParams.get('error') ||
            searchParams.get('error');
          if (oauthErr) {
            throw new Error(oauthErr);
          }

          const accessToken = hashParams.get('access_token');
          const refreshToken = hashParams.get('refresh_token');
          if (accessToken && refreshToken) {
            await finalize(accessToken, refreshToken);
            return;
          }

          const code = searchParams.get('code');
          if (code && supabase) {
            const { data: exchanged, error: exErr } =
              await supabase.auth.exchangeCodeForSession(code);
            if (exErr || !exchanged.session) {
              throw new Error(
                exErr?.message ||
                  'Gagal menukar kode autentikasi Google dengan Supabase.'
              );
            }
            await finalize(
              exchanged.session.access_token,
              exchanged.session.refresh_token
            );
            return;
          }

          throw new Error(
            'Callback Google tidak membawa token sesi yang valid.'
          );
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Gagal menyelesaikan login menggunakan Google.'
          );
        } finally {
          setGoogleLoading(false);
        }
      })();
    };

    const handleOAuthMessage = (event: MessageEvent) => {
      const origin = event.origin;
      const isTrustedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.endsWith('.vercel.app') ||
        origin.includes('localhost');
      if (!isTrustedOrigin) return;
      processOAuthPayload(event.data);
    };

    window.addEventListener('message', handleOAuthMessage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('sipondok_google_auth');
        channel.onmessage = (ev) => {
          processOAuthPayload(ev.data);
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('message', handleOAuthMessage);
      if (channel) {
        channel.close();
      }
      clearGoogleWaitTimers();
    };
  }, []);

  // Pastikan tombol Google otomatis pulih ketika pengguna menutup pop-up atau membatalkannya
  useEffect(() => {
    if (!googleLoading) return;

    const scheduleClosedCheck = () => {
      if (googleFocusTimerRef.current !== null) {
        window.clearTimeout(googleFocusTimerRef.current);
      }
      googleFocusTimerRef.current = window.setTimeout(() => {
        if (oauthCompletedRef.current) return;
        const popup = googlePopupRef.current;
        let isClosed = !popup;
        if (popup) {
          try {
            isClosed = Boolean(popup.closed);
          } catch {
            isClosed = true;
          }
        }
        if (isClosed) {
          clearGoogleWaitTimers();
          googlePopupRef.current = null;
          pendingGoogleWaliRef.current = null;
          setGoogleLoading(false);
        }
      }, 450);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        scheduleClosedCheck();
      }
    };

    window.addEventListener('focus', scheduleClosedCheck);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', scheduleClosedCheck);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [googleLoading]);

  async function handleGoogleAuth(
    mode: 'login' | 'register-wali' | 'reset-pin'
  ) {
    setErrorMsg('');
    setInfoMsg('');

    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg(
        supabaseConfigError ??
          'Konfigurasi Supabase belum terpasang di Secrets / .env.'
      );
      return;
    }

    if (mode === 'register-wali') {
      if (!selectedRegKelas || !selectedSantriOption) {
        setErrorMsg(
          'Silakan pilih kelas dan nama putra Anda (Nama - NIS) terlebih dahulu sebelum melanjutkan dengan Google.'
        );
        return;
      }
      if (selectedSantriOption.already_linked) {
        setErrorMsg(
          `Santri ${selectedSantriOption.nama_santri} - ${selectedSantriOption.nomor_induk} sudah terhubung ke akun wali lain.`
        );
        return;
      }
      pendingGoogleWaliRef.current = {
        santriId: selectedSantriOption.id,
        noWa: waliWa.trim() || undefined,
        namaSantri: selectedSantriOption.nama_santri,
        nomorInduk: selectedSantriOption.nomor_induk,
      };
    } else {
      pendingGoogleWaliRef.current = null;
    }

    googlePurposeRef.current = mode;
    oauthCompletedRef.current = false;
    clearGoogleWaitTimers();
    setGoogleLoading(true);

    // Buka popup secara sinkron saat klik agar tidak diblokir browser
    const popup = window.open(
      'about:blank',
      'sipondok_google_oauth',
      'width=520,height=660,menubar=no,toolbar=no,status=no'
    );

    if (!popup) {
      setGoogleLoading(false);
      setErrorMsg(
        'Pop-up diblokir oleh browser. Izinkan pop-up untuk situs ini lalu klik tombol Google lagi.'
      );
      return;
    }
    googlePopupRef.current = popup;

    try {
      const latestGoogleStatus = await googleAuthApi
        .getStatus(window.location.origin)
        .catch(() => googleStatus);
      if (latestGoogleStatus) {
        setGoogleStatus(latestGoogleStatus);
      }

      if (!latestGoogleStatus?.googleEnabled) {
        popup.close();
        googlePopupRef.current = null;
        setGoogleLoading(false);
        setShowGoogleSetupGuide(true);
        setErrorMsg(
          'Login Google belum diaktifkan pada project Supabase / Secrets server. Ikuti panduan singkat di bawah tombol Google.'
        );
        return;
      }

      let providerUrl = '';
      if (latestGoogleStatus.serverGoogleEnabled) {
        const res = await googleAuthApi.getAuthUrl(window.location.origin);
        providerUrl = res.url;
      } else {
        const redirectTo = `${window.location.origin}/auth/callback`;
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
            skipBrowserRedirect: true,
            queryParams: {
              prompt: 'select_account',
            },
          },
        });
        if (error || !data?.url) {
          throw new Error(
            error?.message ||
              'Gagal membuat tautan Google OAuth dari Supabase Auth.'
          );
        }
        providerUrl = data.url;
      }

      popup.location.href = providerUrl;

      googlePollTimerRef.current = window.setInterval(() => {
        let isClosed = false;
        try {
          isClosed = Boolean(popup.closed);
        } catch {
          isClosed = true;
        }
        if (isClosed) {
          clearGoogleWaitTimers();
          googlePopupRef.current = null;
          if (!oauthCompletedRef.current) {
            pendingGoogleWaliRef.current = null;
            setGoogleLoading(false);
          }
        }
      }, 350);
    } catch (err) {
      clearGoogleWaitTimers();
      try {
        popup.close();
      } catch {
        // Abaikan
      }
      googlePopupRef.current = null;
      pendingGoogleWaliRef.current = null;
      setGoogleLoading(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memulai autentikasi Google.'
      );
    }
  }

  function copyCallbackText(text: string, label: string) {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        showToast({
          variant: 'success',
          title: 'Disalin',
          message: `${label} berhasil disalin ke clipboard.`,
        });
      })
      .catch(() => undefined);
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
                        Daftar Wali Santri dengan Google
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Pilih data putra Anda, lalu daftar instan dengan akun
                        Google tanpa perlu verifikasi link email.
                      </p>
                    </div>

                    <div className="mt-5 space-y-4">
                      {errorMsg && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2.5 text-xs text-[#762F3B] dark:text-[#E89AA6]"
                        >
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{errorMsg}</span>
                        </div>
                      )}

                      <div className="space-y-3 border border-border bg-background/70 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#C6A66B]">
                            Pilih Data Putra Anda
                          </p>
                          {santriOptionsError && (
                            <button
                              type="button"
                              onClick={() => void fetchWaliSantriOptions()}
                              className="text-[11px] font-bold text-primary hover:underline"
                            >
                              Muat Ulang Daftar
                            </button>
                          )}
                        </div>

                        {santriOptionsError && (
                          <p className="text-[11px] text-[#762F3B] dark:text-[#E89AA6]">
                            {santriOptionsError}
                          </p>
                        )}

                        <div>
                          <Label
                            htmlFor="reg-wali-kelas"
                            className="mb-1.5 block"
                          >
                            1. Pilih Kelas Santri
                          </Label>
                          <select
                            id="reg-wali-kelas"
                            required
                            disabled={loadingSantriOptions}
                            value={selectedRegKelas}
                            onChange={(e) => {
                              setSelectedRegKelas(e.target.value);
                              setSelectedRegSantriId('');
                            }}
                            className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground transition-colors focus-visible:border-[#C6A66B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6A66B]/40 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <option value="">
                              {loadingSantriOptions
                                ? 'Memuat daftar kelas dari database...'
                                : kelasOptions.length === 0
                                  ? 'Belum ada data santri aktif di database'
                                  : '-- Pilih Kelas Terlebih Dahulu --'}
                            </option>
                            {kelasOptions.map((kelas) => (
                              <option key={kelas} value={kelas}>
                                {kelas}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <Label
                            htmlFor="reg-wali-santri"
                            className="mb-1.5 block"
                          >
                            2. Pilih Nama Anak (Nama - NIS)
                          </Label>
                          <select
                            id="reg-wali-santri"
                            required
                            disabled={
                              !selectedRegKelas || loadingSantriOptions
                            }
                            value={selectedRegSantriId}
                            onChange={(e) =>
                              setSelectedRegSantriId(e.target.value)
                            }
                            className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground transition-colors focus-visible:border-[#C6A66B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6A66B]/40 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <option value="">
                              {!selectedRegKelas
                                ? '-- Pilih Kelas Terlebih Dahulu --'
                                : santriInSelectedKelas.length === 0
                                  ? 'Tidak ada santri aktif di kelas ini'
                                  : '-- Pilih Nama Anak --'}
                            </option>
                            {santriInSelectedKelas.map((s) => (
                              <option
                                key={s.id}
                                value={String(s.id)}
                                disabled={s.already_linked}
                              >
                                {s.nama_santri} - {s.nomor_induk}
                                {s.already_linked
                                  ? ' (Sudah Terhubung Wali)'
                                  : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <Label htmlFor="reg-wali-wa-google" className="mb-1.5 block">
                          Nomor WhatsApp Aktif (Opsional)
                        </Label>
                        <Input
                          id="reg-wali-wa-google"
                          type="tel"
                          value={waliWa}
                          onChange={(e) => setWaliWa(e.target.value)}
                          placeholder="081234567890"
                          className="tabular-nums"
                        />
                      </div>

                      <p className="border border-border bg-background px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                        Akun <strong>Google</strong> Anda akan langsung aktif
                        sebagai <strong>Wali Santri</strong> tanpa verifikasi
                        email dan terhubung ke{' '}
                        {selectedSantriOption ? (
                          <strong className="text-primary">
                            {selectedSantriOption.nama_santri} -{' '}
                            {selectedSantriOption.nomor_induk}
                          </strong>
                        ) : (
                          'data santri yang Anda pilih di atas'
                        )}
                        .
                      </p>

                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="lg"
                          variant="outline"
                          disabled={googleLoading || submitting}
                          onClick={() => void handleGoogleAuth('register-wali')}
                          className="flex-1 border-[#C6A66B]/60 bg-background font-bold text-foreground hover:bg-muted"
                        >
                          <GoogleIconSvg />
                          <span>
                            {googleLoading
                              ? 'Menghubungkan Google...'
                              : 'Daftar & Masuk dengan Google'}
                          </span>
                        </Button>
                        {googleLoading && (
                          <Button
                            type="button"
                            size="lg"
                            variant="outline"
                            onClick={() => cancelGoogleAuth(true)}
                            aria-label="Batalkan autentikasi Google"
                            className="shrink-0 border-[#762F3B]/50 text-[#762F3B] hover:bg-[#762F3B]/10 dark:text-[#E89AA6]"
                          >
                            <X className="h-4 w-4" />
                            <span>Batal</span>
                          </Button>
                        )}
                      </div>

                      {showGoogleSetupGuide && (
                        <div className="space-y-2 border border-[#C6A66B]/50 bg-background p-3.5 text-[11px] leading-relaxed text-muted-foreground">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-primary">
                              Cara Aktifkan Login Google (1 Menit)
                            </p>
                            <button
                              type="button"
                              onClick={() => setShowGoogleSetupGuide(false)}
                              className="text-[11px] font-semibold hover:underline"
                            >
                              Tutup
                            </button>
                          </div>
                          <p>
                            Aktifkan provider <strong>Google</strong> di{' '}
                            <strong>
                              Supabase → Authentication → Providers → Google
                            </strong>{' '}
                            (atau isi Secrets{' '}
                            <code>GOOGLE_CLIENT_ID</code> &amp;{' '}
                            <code>GOOGLE_CLIENT_SECRET</code>), lalu tambahkan
                            Redirect URI:
                          </p>
                          <div className="space-y-1.5">
                            {googleStatus?.supabaseCallbackUrl && (
                              <div className="flex items-center justify-between gap-2 border border-border bg-card px-2.5 py-1.5">
                                <span className="truncate font-mono text-[10px] text-foreground">
                                  {googleStatus.supabaseCallbackUrl}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyCallbackText(
                                      googleStatus.supabaseCallbackUrl!,
                                      'Supabase Callback URI'
                                    )
                                  }
                                  className="inline-flex shrink-0 items-center gap-1 font-bold text-primary hover:underline"
                                >
                                  <Copy className="h-3 w-3" />
                                  <span>Salin</span>
                                </button>
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2 border border-border bg-card px-2.5 py-1.5">
                              <span className="truncate font-mono text-[10px] text-foreground">
                                {`${window.location.origin}/auth/callback`}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  copyCallbackText(
                                    `${window.location.origin}/auth/callback`,
                                    'App Callback URI'
                                  )
                                }
                                className="inline-flex shrink-0 items-center gap-1 font-bold text-primary hover:underline"
                              >
                                <Copy className="h-3 w-3" />
                                <span>Salin</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="border-t border-border pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            setShowManualEmailRegister((prev) => !prev)
                          }
                          className="flex w-full items-center justify-between text-xs font-semibold text-muted-foreground hover:text-primary"
                        >
                          <span>
                            Atau daftar manual menggunakan email &amp; password
                          </span>
                          {showManualEmailRegister ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>

                        {showManualEmailRegister && (
                          <form
                            onSubmit={handleRegisterWali}
                            className="mt-4 space-y-3 border-t border-border/60 pt-4"
                          >
                            <div>
                              <Label
                                htmlFor="reg-wali-nama"
                                className="mb-1.5 block"
                              >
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
                                  onChange={(e) =>
                                    setWaliUsername(e.target.value)
                                  }
                                  placeholder="wali.hendra"
                                />
                              </div>
                              <div>
                                <Label
                                  htmlFor="reg-wali-wa"
                                  className="mb-1.5 block"
                                >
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
                              <Label
                                htmlFor="reg-wali-email"
                                className="mb-1.5 block"
                              >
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
                              <Label
                                htmlFor="reg-wali-pass"
                                className="mb-1.5 block"
                              >
                                Password (minimal 6 karakter)
                              </Label>
                              <div className="relative">
                                <Input
                                  id="reg-wali-pass"
                                  type={showWaliPassword ? 'text' : 'password'}
                                  required
                                  value={waliPassword}
                                  onChange={(e) =>
                                    setWaliPassword(e.target.value)
                                  }
                                  placeholder="Buat password akun Anda"
                                  className="pr-10"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowWaliPassword((v) => !v)
                                  }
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

                            <Button
                              type="submit"
                              variant="burgundy"
                              size="lg"
                              disabled={submitting || googleLoading}
                              className="w-full"
                            >
                              <UserPlus className="h-4 w-4" />
                              <span>
                                {submitting
                                  ? 'Mendaftarkan Akun...'
                                  : 'Daftar Manual dengan Email'}
                              </span>
                            </Button>
                          </form>
                        )}
                      </div>
                    </div>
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
                        Masuk cepat menggunakan akun Google (tanpa verifikasi
                        email) atau akun username/password SIPONDOK Anda.
                      </p>
                    </div>

                    <div className="mt-5 space-y-4">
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

                      {supabaseReady && (
                        <div className="space-y-2.5">
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              size="lg"
                              variant="outline"
                              disabled={googleLoading || submitting}
                              onClick={() => void handleGoogleAuth('login')}
                              className="flex-1 border-[#C6A66B]/60 bg-background font-bold text-foreground hover:bg-muted"
                            >
                              <GoogleIconSvg />
                              <span>
                                {googleLoading
                                  ? 'Menghubungkan ke Google...'
                                  : 'Masuk dengan Google'}
                              </span>
                            </Button>
                            {googleLoading && (
                              <Button
                                type="button"
                                size="lg"
                                variant="outline"
                                onClick={() => cancelGoogleAuth(true)}
                                aria-label="Batalkan autentikasi Google"
                                className="shrink-0 border-[#762F3B]/50 text-[#762F3B] hover:bg-[#762F3B]/10 dark:text-[#E89AA6]"
                              >
                                <X className="h-4 w-4" />
                                <span>Batal</span>
                              </Button>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span>
                              {googleStatus?.googleEnabled
                                ? 'Login instan tanpa verifikasi link email'
                                : 'Google OAuth perlu diaktifkan sekali di Supabase / Secrets'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setShowGoogleSetupGuide((prev) => !prev)
                              }
                              className="shrink-0 font-bold text-primary hover:underline"
                            >
                              {showGoogleSetupGuide
                                ? 'Tutup URI'
                                : 'URI Redirect'}
                            </button>
                          </div>

                          {showGoogleSetupGuide && (
                            <div className="space-y-2 border border-[#C6A66B]/50 bg-background p-3.5 text-[11px] leading-relaxed text-muted-foreground">
                              <p className="font-bold text-primary">
                                Aktivasi Login Google SIPONDOK
                              </p>
                              <p>
                                1. Aktifkan <strong>Google</strong> di{' '}
                                <strong>
                                  Supabase → Authentication → Providers
                                </strong>{' '}
                                (atau isi Secrets{' '}
                                <code>GOOGLE_CLIENT_ID</code> &amp;{' '}
                                <code>GOOGLE_CLIENT_SECRET</code>).
                              </p>
                              <p>
                                2. Tambahkan Redirect URI berikut di Google Cloud
                                Console &amp; Supabase URL Configuration:
                              </p>
                              <div className="space-y-1.5">
                                {googleStatus?.supabaseCallbackUrl && (
                                  <div className="flex items-center justify-between gap-2 border border-border bg-card px-2.5 py-1.5">
                                    <span className="truncate font-mono text-[10px] text-foreground">
                                      {googleStatus.supabaseCallbackUrl}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyCallbackText(
                                          googleStatus.supabaseCallbackUrl!,
                                          'Supabase Callback URI'
                                        )
                                      }
                                      className="inline-flex shrink-0 items-center gap-1 font-bold text-primary hover:underline"
                                    >
                                      <Copy className="h-3 w-3" />
                                      <span>Salin</span>
                                    </button>
                                  </div>
                                )}
                                <div className="flex items-center justify-between gap-2 border border-border bg-card px-2.5 py-1.5">
                                  <span className="truncate font-mono text-[10px] text-foreground">
                                    {`${window.location.origin}/auth/callback`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyCallbackText(
                                        `${window.location.origin}/auth/callback`,
                                        'App Callback URI'
                                      )
                                    }
                                    className="inline-flex shrink-0 items-center gap-1 font-bold text-primary hover:underline"
                                  >
                                    <Copy className="h-3 w-3" />
                                    <span>Salin</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="relative flex items-center py-1">
                            <div className="flex-grow border-t border-border" />
                            <span className="mx-3 shrink-0 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                              atau masuk dengan PIN / Password
                            </span>
                            <div className="flex-grow border-t border-border" />
                          </div>

                          <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-background p-1">
                            <button
                              type="button"
                              onClick={() => switchLoginMethod('pin')}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                loginMethod === 'pin'
                                  ? 'bg-[#123D32] text-[#FFFDF8] dark:bg-[#194B3C] dark:text-[#C6A66B]'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>PIN Wali (6 Angka)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => switchLoginMethod('password')}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                                loginMethod === 'password'
                                  ? 'bg-[#123D32] text-[#FFFDF8] dark:bg-[#194B3C] dark:text-[#C6A66B]'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <Lock className="h-3.5 w-3.5" />
                              <span>Password (Admin/Wali)</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {forgotPinOpen && supabaseReady ? (
                        <div className="space-y-4 rounded-xl border border-[#C6A66B]/45 bg-background/80 p-4">
                          <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
                            <div>
                              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C6A66B]">
                                Pemulihan Keamanan Wali
                              </p>
                              <h3 className="text-sm font-bold text-foreground">
                                Lupa PIN Login Wali Santri
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setForgotPinOpen(false);
                                setVerifiedGoogleReset(null);
                                setErrorMsg('');
                                setInfoMsg('');
                              }}
                              className="text-xs font-bold text-primary hover:underline"
                            >
                              Kembali
                            </button>
                          </div>

                          {!verifiedGoogleReset && (
                            <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-card p-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setForgotPinMethod('google');
                                  setErrorMsg('');
                                }}
                                className={`rounded-md px-2 py-1.5 text-[11px] font-bold transition-colors ${
                                  forgotPinMethod === 'google'
                                    ? 'bg-[#123D32] text-[#FFFDF8] dark:bg-[#194B3C] dark:text-[#C6A66B]'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                Via Akun Google
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setForgotPinMethod('password');
                                  setErrorMsg('');
                                }}
                                className={`rounded-md px-2 py-1.5 text-[11px] font-bold transition-colors ${
                                  forgotPinMethod === 'password'
                                    ? 'bg-[#123D32] text-[#FFFDF8] dark:bg-[#194B3C] dark:text-[#C6A66B]'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                Via Password Akun
                              </button>
                            </div>
                          )}

                          {forgotPinMethod === 'google' && !verifiedGoogleReset ? (
                            <div className="space-y-3">
                              <p className="text-xs leading-relaxed text-muted-foreground">
                                Verifikasikan akun Google yang Anda gunakan saat mendaftar untuk langsung mengatur PIN baru 6 angka.
                              </p>
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  size="lg"
                                  variant="outline"
                                  disabled={googleLoading || submitting}
                                  onClick={() =>
                                    void handleGoogleAuth('reset-pin')
                                  }
                                  className="flex-1 border-[#C6A66B]/60 bg-card font-bold"
                                >
                                  <GoogleIconSvg />
                                  <span>
                                    {googleLoading
                                      ? 'Memverifikasi Google...'
                                      : 'Verifikasi Google & Buat PIN Baru'}
                                  </span>
                                </Button>
                                {googleLoading && (
                                  <Button
                                    type="button"
                                    size="lg"
                                    variant="outline"
                                    onClick={() => cancelGoogleAuth(true)}
                                    className="shrink-0 border-[#762F3B]/50 text-[#762F3B] dark:text-[#E89AA6]"
                                  >
                                    Batal
                                  </Button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <form
                              onSubmit={handleSubmitResetPin}
                              className="space-y-3"
                            >
                              {!verifiedGoogleReset && (
                                <>
                                  <div>
                                    <Label
                                      htmlFor="reset-pin-id"
                                      className="mb-1 block text-xs"
                                    >
                                      Email, Username, atau NIS Anak
                                    </Label>
                                    <Input
                                      id="reset-pin-id"
                                      type="text"
                                      value={resetIdentifier}
                                      onChange={(e) =>
                                        setResetIdentifier(e.target.value)
                                      }
                                      placeholder="Email / @username / 2026001"
                                    />
                                  </div>
                                  <div>
                                    <Label
                                      htmlFor="reset-pin-pass"
                                      className="mb-1 block text-xs"
                                    >
                                      Password Akun SIPONDOK
                                    </Label>
                                    <Input
                                      id="reset-pin-pass"
                                      type="password"
                                      value={resetAccountPassword}
                                      onChange={(e) =>
                                        setResetAccountPassword(e.target.value)
                                      }
                                      placeholder="Masukkan password akun"
                                    />
                                  </div>
                                </>
                              )}

                              <div>
                                <div className="mb-1 flex items-center justify-between">
                                  <Label
                                    htmlFor="reset-pin-new"
                                    className="text-xs"
                                  >
                                    PIN Baru (6 Angka)
                                  </Label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setShowResetPin((v) => !v)
                                    }
                                    className="text-[11px] font-semibold text-primary hover:underline"
                                  >
                                    {showResetPin
                                      ? 'Sembunyikan'
                                      : 'Lihat Angka'}
                                  </button>
                                </div>
                                <Input
                                  id="reset-pin-new"
                                  type={showResetPin ? 'text' : 'password'}
                                  inputMode="numeric"
                                  maxLength={6}
                                  value={resetNewPin}
                                  onChange={(e) =>
                                    setResetNewPin(
                                      e.target.value
                                        .replace(/\D/g, '')
                                        .slice(0, 6)
                                    )
                                  }
                                  placeholder="••••••"
                                  className="text-center font-bold tracking-[0.4em] tabular-nums"
                                />
                              </div>

                              <div>
                                <Label
                                  htmlFor="reset-pin-confirm"
                                  className="mb-1 block text-xs"
                                >
                                  Ulangi PIN Baru
                                </Label>
                                <Input
                                  id="reset-pin-confirm"
                                  type={showResetPin ? 'text' : 'password'}
                                  inputMode="numeric"
                                  maxLength={6}
                                  value={resetConfirmPin}
                                  onChange={(e) =>
                                    setResetConfirmPin(
                                      e.target.value
                                        .replace(/\D/g, '')
                                        .slice(0, 6)
                                    )
                                  }
                                  placeholder="••••••"
                                  className="text-center font-bold tracking-[0.4em] tabular-nums"
                                />
                              </div>

                              <Button
                                type="submit"
                                size="lg"
                                disabled={submitting}
                                className="w-full"
                              >
                                {submitting
                                  ? 'Menyimpan PIN Baru...'
                                  : 'Simpan PIN Baru & Masuk'}
                              </Button>
                            </form>
                          )}

                          <p className="border-t border-border pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
                            Lupa akun Google maupun password? Hubungi Staf Admin Pondok agar menekan tombol{' '}
                            <strong>Reset PIN</strong> pada akun Anda.
                          </p>
                        </div>
                      ) : loginMethod === 'pin' && supabaseReady ? (
                        <form onSubmit={handlePinLogin} className="space-y-4">
                          <div>
                            <Label
                              htmlFor="login-pin-identifier"
                              className="mb-1.5 block"
                            >
                              Email, Username, atau NIS Anak
                            </Label>
                            <Input
                              id="login-pin-identifier"
                              type="text"
                              value={identifier}
                              onChange={(e) => setIdentifier(e.target.value)}
                              placeholder="Email wali, @username, atau NIS santri"
                            />
                          </div>

                          <div>
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <Label htmlFor="login-pin-code">
                                PIN Login Wali (6 Angka)
                              </Label>
                              <button
                                type="button"
                                onClick={() => {
                                  setForgotPinOpen(true);
                                  setVerifiedGoogleReset(null);
                                  setResetIdentifier(identifier);
                                  setErrorMsg('');
                                  setInfoMsg('');
                                }}
                                className="text-xs font-bold text-[#762F3B] hover:underline dark:text-[#C6A66B]"
                              >
                                Lupa PIN?
                              </button>
                            </div>
                            <div className="relative">
                              <Input
                                id="login-pin-code"
                                type={showPinInput ? 'text' : 'password'}
                                inputMode="numeric"
                                maxLength={6}
                                value={pinInput}
                                onChange={(e) =>
                                  setPinInput(
                                    e.target.value
                                      .replace(/\D/g, '')
                                      .slice(0, 6)
                                  )
                                }
                                placeholder="••••••"
                                className="pr-10 text-center text-base font-bold tracking-[0.45em] tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPinInput((v) => !v)}
                                aria-label={
                                  showPinInput
                                    ? 'Sembunyikan PIN'
                                    : 'Lihat PIN'
                                }
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                              >
                                {showPinInput ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              Wali yang baru pertama kali masuk? Gunakan tombol Google di atas terlebih dahulu untuk membuat PIN.
                            </p>
                          </div>

                          <Button
                            type="submit"
                            size="lg"
                            disabled={submitting || googleLoading}
                            className="w-full"
                          >
                            {submitting
                              ? 'Memverifikasi PIN...'
                              : 'Masuk dengan PIN Wali'}
                          </Button>

                          <p className="text-center text-xs text-muted-foreground">
                            Wali santri baru?{' '}
                            <button
                              type="button"
                              onClick={() => {
                                setAuthTab('register-wali');
                                setErrorMsg('');
                                setInfoMsg('');
                              }}
                              className="font-bold text-[#762F3B] hover:underline dark:text-[#C6A66B]"
                            >
                              Daftar dengan Google &amp; Pilih Anak
                            </button>
                          </p>
                        </form>
                      ) : (
                        <form onSubmit={handleLogin} className="space-y-4">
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
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <Label htmlFor="login-password">Password</Label>
                              {supabaseReady && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setForgotPinOpen(true);
                                    setVerifiedGoogleReset(null);
                                    setResetIdentifier(identifier);
                                    setErrorMsg('');
                                    setInfoMsg('');
                                  }}
                                  className="text-xs font-bold text-[#762F3B] hover:underline dark:text-[#C6A66B]"
                                >
                                  Lupa PIN Wali?
                                </button>
                              )}
                            </div>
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
                            disabled={
                              submitting || googleLoading || !supabaseReady
                            }
                            className="w-full"
                          >
                            {submitting
                              ? 'Memeriksa Akun...'
                              : 'Masuk dengan Username / Password'}
                          </Button>

                          {supabaseReady && (
                            <p className="text-center text-xs text-muted-foreground">
                              Wali santri baru?{' '}
                              <button
                                type="button"
                                onClick={() => {
                                  setAuthTab('register-wali');
                                  setErrorMsg('');
                                  setInfoMsg('');
                                }}
                                className="font-bold text-[#762F3B] hover:underline dark:text-[#C6A66B]"
                              >
                                Daftar dengan Google &amp; Pilih Anak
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
                      )}
                    </div>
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
