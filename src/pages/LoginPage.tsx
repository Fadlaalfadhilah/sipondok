import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Delete,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  RotateCcw,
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
} from '../lib/supabase';
import { googleAuthApi, supabaseServerApi } from '../services/supabaseApi';
import { runFrontendSupabaseDiagnostics } from '../services/supabaseDiagnostics';
import type {
  ClientSupabaseDiagnostics,
  GoogleAuthStatus,
  SupabaseStatus,
  WaliSantriOption,
} from '../types/sipondok';
import {
  appendPinDigit,
  isValidSixDigitPin,
  removeLastPinDigit,
} from '../utils/sipondokLogic';
import {
  clearRecognizedWaliDevice,
  readRecognizedWaliDevice,
  type RecognizedWaliDevice,
} from '../utils/waliDeviceStorage';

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

  const [authTab, setAuthTab] = useState<AuthTab>('login');
  const [status, setStatus] = useState<SupabaseStatus | null>(null);
  const [diag, setDiag] = useState<ClientSupabaseDiagnostics | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [recognizedWali, setRecognizedWali] =
    useState<RecognizedWaliDevice | null>(() => readRecognizedWaliDevice());

  // Login form (default ke PIN 6 angka untuk Wali Santri; Password khusus Staf Admin)
  const [loginMethod, setLoginMethod] = useState<'pin' | 'password'>(() => {
    try {
      return window.localStorage.getItem('sipondok_login_method') === 'password'
        ? 'password'
        : 'pin';
    } catch {
      return 'pin';
    }
  });
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [showPinInput, setShowPinInput] = useState(false);

  // Lupa PIN flow (Via Akun Google atau Reset oleh Admin Pondok)
  const [forgotPinOpen, setForgotPinOpen] = useState(false);
  const [resetNewPin, setResetNewPin] = useState('');
  const [resetConfirmPin, setResetConfirmPin] = useState('');
  const [showResetPin, setShowResetPin] = useState(false);
  const [verifiedGoogleReset, setVerifiedGoogleReset] = useState<{
    accessToken: string;
    refreshToken: string;
    profile: Awaited<ReturnType<typeof supabaseServerApi.ensureWaliProfile>>['user'];
    email: string | null;
  } | null>(null);

  // Self-Registration Wali Santri form (tanpa password & tanpa username — pakai Google atau PIN 6 angka)
  const [waliNama, setWaliNama] = useState('');
  const [waliEmail, setWaliEmail] = useState('');
  const [waliWa, setWaliWa] = useState('');
  const [waliPin, setWaliPin] = useState('');
  const [waliConfirmPin, setWaliConfirmPin] = useState('');
  const [showWaliPin, setShowWaliPin] = useState(false);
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

  const isRecognizedWaliPinView = Boolean(
    recognizedWali && supabaseReady && !pendingAdminSetup
  );

  function handleResetRecognizedDevice() {
    clearRecognizedWaliDevice();
    setRecognizedWali(null);
    setForgotPinOpen(false);
    setVerifiedGoogleReset(null);
    setPinInput('');
    setErrorMsg('');
    setInfoMsg('');
    setAuthTab('login');
  }

  async function submitPinLogin(overridePin?: string) {
    setErrorMsg('');
    setInfoMsg('');

    const cleanPin = (overridePin ?? pinInput).replace(/\D/g, '').slice(0, 6);

    if (!isValidSixDigitPin(cleanPin)) {
      setErrorMsg('Masukkan PIN Login berupa tepat 6 digit angka.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await supabaseServerApi.loginWithWaliPin({
        pin: cleanPin,
        identifier: isRecognizedWaliPinView
          ? recognizedWali?.identifier
          : undefined,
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
      setPinInput('');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Login PIN gagal. Periksa kembali PIN 6 angka Anda.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePinLogin(e: FormEvent) {
    e.preventDefault();
    await submitPinLogin();
  }

  // Dukungan keyboard fisik (angka 0-9, Backspace, Enter) saat panel PIN aktif
  useEffect(() => {
    const pinKeypadActive =
      !pendingAdminSetup &&
      supabaseReady &&
      !forgotPinOpen &&
      (isRecognizedWaliPinView ||
        (authTab === 'login' && loginMethod === 'pin'));

    if (!pinKeypadActive) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (submitting || googleLoading) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        setErrorMsg('');
        setPinInput((prev) => appendPinDigit(prev, e.key));
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        setPinInput((prev) => removeLastPinDigit(prev));
        return;
      }
      if (e.key === 'Escape') {
        setPinInput('');
        return;
      }
      if (e.key === 'Enter' && pinInput.length === 6) {
        e.preventDefault();
        void submitPinLogin(pinInput);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    authTab,
    forgotPinOpen,
    googleLoading,
    isRecognizedWaliPinView,
    loginMethod,
    pendingAdminSetup,
    pinInput,
    submitting,
    supabaseReady,
  ]);

  async function handleSubmitResetPin(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!verifiedGoogleReset) {
      setErrorMsg(
        'Silakan verifikasikan akun Google Anda terlebih dahulu untuk membuat PIN baru.'
      );
      return;
    }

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
          'Sistem belum siap menerima login saat ini. Silakan hubungi Admin Pondok.'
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

        if (!adminSetupNeeded && profile && profile.role === 'wali_santri') {
          await supabase.auth.signOut().catch(() => undefined);
          throw new Error(
            'Akun Wali Santri tidak menggunakan password. Silakan masuk menggunakan PIN 6 Angka atau tombol Masuk dengan Google.'
          );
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

    const cleanNama = waliNama.trim();
    const cleanEmail = waliEmail.trim().toLowerCase();
    const cleanWa = waliWa.trim();
    const cleanPin = waliPin.replace(/\D/g, '').slice(0, 6);
    const cleanConfirmPin = waliConfirmPin.replace(/\D/g, '').slice(0, 6);

    if (!selectedRegKelas || !selectedSantriOption) {
      setErrorMsg(
        'Silakan pilih kelas dan nama putra Anda (Nama - NIS) terlebih dahulu.'
      );
      return;
    }
    if (selectedSantriOption.already_linked) {
      setErrorMsg(
        `Santri ${selectedSantriOption.nama_santri} - ${selectedSantriOption.nomor_induk} sudah terhubung ke akun wali lain.`
      );
      return;
    }
    if (cleanNama.length < 2) {
      setErrorMsg('Nama lengkap wali wajib diisi (minimal 2 karakter).');
      return;
    }
    const waDigits = cleanWa.replace(/\D/g, '');
    if (waDigits.length < 9 || waDigits.length > 16) {
      setErrorMsg(
        'Masukkan nomor WhatsApp aktif yang valid (contoh: 081234567890).'
      );
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Format alamat email tidak valid.');
      return;
    }
    if (!isValidSixDigitPin(cleanPin)) {
      setErrorMsg('PIN Login wajib terdiri dari tepat 6 digit angka.');
      return;
    }
    if (cleanPin !== cleanConfirmPin) {
      setErrorMsg('Konfirmasi PIN 6 angka tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await supabaseServerApi.registerWaliWithPin({
        nama_lengkap: cleanNama,
        no_wa: cleanWa,
        email: cleanEmail || undefined,
        santri_id: selectedSantriOption.id,
        pin: cleanPin,
        confirmPin: cleanConfirmPin,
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
        title: 'Akun Wali & PIN Berhasil Dibuat',
        message: res.linkedSantri
          ? `Selamat datang! Akun Anda terhubung ke ${res.linkedSantri.nama_santri} (${res.linkedSantri.nomor_induk}). Gunakan PIN 6 angka untuk login berikutnya.`
          : 'Selamat datang! Akun Wali Santri & PIN 6 angka berhasil dibuat.',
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
        'Proses Google dibatalkan. Anda dapat mencoba lagi atau login menggunakan PIN 6 Angka.'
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
      if (selectedSantriOption?.already_linked) {
        setErrorMsg(
          `Santri ${selectedSantriOption.nama_santri} - ${selectedSantriOption.nomor_induk} sudah terhubung ke akun wali lain. Silakan pilih anak lain.`
        );
        return;
      }
      pendingGoogleWaliRef.current = selectedSantriOption
        ? {
            santriId: selectedSantriOption.id,
            noWa: waliWa.trim() || undefined,
            namaSantri: selectedSantriOption.nama_santri,
            nomorInduk: selectedSantriOption.nomor_induk,
          }
        : waliWa.trim()
          ? { noWa: waliWa.trim() }
          : null;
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
        setErrorMsg(
          'Login Google sedang disiapkan oleh Admin Pondok. Silakan masuk menggunakan PIN 6 angka atau hubungi Staf Admin.'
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

        {/* RIGHT AUTH CANVAS — Preserving Institutional Surface with Subtle Ambient Backdrop for Translucent PIN Panel */}
        <section
          aria-label="Formulir masuk dan pendaftaran akun"
          className="relative flex flex-col justify-between overflow-hidden bg-card px-5 py-6 text-card-foreground sm:px-10 sm:py-8 lg:col-span-6 lg:px-14 lg:py-10"
        >
          {/* Ambient Background Layer (tetap memperlihatkan foto & gradasi saat panel PIN transparan tampil) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
          >
            <img
              src={PONDOK_MEDIA.loginBackdrop.src}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full scale-105 object-cover object-center opacity-[0.16] dark:opacity-[0.18]"
            />
            <div className="absolute inset-0 bg-gradient-to-br from-[#F8F5ED]/88 via-[#FFFDF8]/78 to-[#EAE0CC]/88 dark:from-[#0B261F]/88 dark:via-[#123D32]/78 dark:to-[#081C17]/92" />
            <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#C6A66B]/15 blur-3xl" />
            <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#123D32]/12 blur-3xl dark:bg-[#C6A66B]/10" />
          </div>

          {/* Minimal Top Utility Bar */}
          <div className="relative z-10 flex items-center justify-between gap-2 border-b border-border/80 pb-4">
            <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              <span>Portal Resmi Wali Santri &amp; Staf</span>
            </span>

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

          {/* Centered Auth Container */}
          <div className="relative z-10 mx-auto my-auto w-full max-w-md py-6">
            {loadingStatus ? (
              <div className="mb-6 border-b border-border pb-4">
                <p className="text-xs text-muted-foreground">
                  Mempersiapkan layanan portal SIPONDOK...
                </p>
              </div>
            ) : !supabaseReady ? (
              <div className="mb-6 rounded-xl border border-[#762F3B]/35 bg-[#762F3B]/5 px-4 py-3 text-xs leading-relaxed text-[#762F3B] dark:text-[#E89AA6]">
                <p className="inline-flex items-center gap-2 font-bold">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Portal sedang disiapkan oleh Admin Pondok</span>
                </p>
                <p className="mt-1 text-[11px] opacity-90">
                  Silakan hubungi Staf Administrasi Pondok jika kendala berlanjut.
                </p>
              </div>
            ) : null}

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
            ) : isRecognizedWaliPinView && recognizedWali ? (
              <div className="rounded-2xl border border-[#C6A66B]/45 bg-[#FFFDF8]/72 p-5 shadow-[0_14px_38px_-18px_rgba(18,61,50,0.32)] backdrop-blur-md dark:bg-[#123D32]/72 sm:p-6">
                {forgotPinOpen ? (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2 border-b border-border/70 pb-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#C6A66B]">
                          Pemulihan Keamanan Wali
                        </p>
                        <h2 className="text-base font-bold text-foreground">
                          Lupa PIN Login Wali Santri
                        </h2>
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
                        Kembali ke PIN
                      </button>
                    </div>

                    {infoMsg && (
                      <div className="flex items-start gap-2 rounded-xl border border-primary/40 bg-background/80 px-3 py-2.5 text-xs text-primary">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{infoMsg}</span>
                      </div>
                    )}

                    {errorMsg && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2.5 text-xs text-[#762F3B] dark:text-[#E89AA6]"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    {!verifiedGoogleReset ? (
                      <div className="space-y-3">
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Verifikasikan akun Google yang Anda gunakan saat
                          mendaftar untuk langsung mengatur PIN baru 6 angka.
                        </p>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="lg"
                            variant="outline"
                            disabled={googleLoading || submitting}
                            onClick={() => void handleGoogleAuth('reset-pin')}
                            className="flex-1 border-[#C6A66B]/60 bg-card/85 font-bold"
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
                        <div>
                          <div className="mb-1 flex items-center justify-between">
                            <Label
                              htmlFor="recognized-reset-pin-new"
                              className="text-xs"
                            >
                              PIN Baru (6 Angka)
                            </Label>
                            <button
                              type="button"
                              onClick={() => setShowResetPin((v) => !v)}
                              className="text-[11px] font-semibold text-primary hover:underline"
                            >
                              {showResetPin ? 'Sembunyikan' : 'Lihat Angka'}
                            </button>
                          </div>
                          <Input
                            id="recognized-reset-pin-new"
                            type={showResetPin ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={6}
                            value={resetNewPin}
                            onChange={(e) =>
                              setResetNewPin(
                                e.target.value.replace(/\D/g, '').slice(0, 6)
                              )
                            }
                            placeholder="••••••"
                            className="text-center font-bold tracking-[0.4em] tabular-nums"
                          />
                        </div>

                        <div>
                          <Label
                            htmlFor="recognized-reset-pin-confirm"
                            className="mb-1 block text-xs"
                          >
                            Ulangi PIN Baru
                          </Label>
                          <Input
                            id="recognized-reset-pin-confirm"
                            type={showResetPin ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={6}
                            value={resetConfirmPin}
                            onChange={(e) =>
                              setResetConfirmPin(
                                e.target.value.replace(/\D/g, '').slice(0, 6)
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

                    <p className="border-t border-border/70 pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
                      Tidak bisa mengakses akun Google atau daftar tanpa
                      Google? Hubungi Staf Admin Pondok agar menekan tombol{' '}
                      <strong>Reset PIN</strong> pada akun Anda.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handlePinLogin} className="space-y-4">
                    <div className="flex items-start justify-between gap-3 border-b border-border/70 pb-3.5">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                          Akses Cepat Wali Santri
                        </p>
                        <h2 className="mt-0.5 truncate text-lg font-bold text-foreground sm:text-xl">
                          Assalamu&apos;alaikum, {recognizedWali.nama_lengkap}
                        </h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Masukkan PIN 6 angka untuk masuk ke portal Wali
                          Santri.
                        </p>
                      </div>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/45 bg-[#123D32]/90 text-[#C6A66B]">
                        <KeyRound className="h-5 w-5" />
                      </div>
                    </div>

                    {infoMsg && (
                      <div className="flex items-start gap-2 rounded-xl border border-primary/40 bg-background/80 px-3 py-2 text-xs text-primary">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{infoMsg}</span>
                      </div>
                    )}

                    {errorMsg && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2 text-xs text-[#762F3B] dark:text-[#E89AA6]"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    {/* 6 Kotak PIN Horizontal */}
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-foreground">
                          Masukkan PIN (6 Angka)
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowPinInput((v) => !v)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          {showPinInput ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              <span>Sembunyikan</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              <span>Lihat PIN</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div
                        role="group"
                        aria-label="Enam kotak PIN 6 angka"
                        className="grid grid-cols-6 gap-2 sm:gap-2.5"
                      >
                        {Array.from({ length: 6 }).map((_, idx) => {
                          const digit = pinInput[idx] ?? '';
                          const isFilled = Boolean(digit);
                          const isActive = idx === Math.min(pinInput.length, 5);
                          return (
                            <div
                              key={idx}
                              aria-hidden="true"
                              className={`flex h-12 items-center justify-center rounded-xl border text-xl font-bold tabular-nums transition-all sm:h-14 ${
                                isFilled
                                  ? 'border-[#123D32] bg-[#FFFDF8]/90 text-[#123D32] shadow-xs dark:border-[#C6A66B] dark:bg-[#0B261F]/80 dark:text-[#FFFDF8]'
                                  : isActive
                                    ? 'border-[#C6A66B] bg-[#FFFDF8]/75 ring-2 ring-[#C6A66B]/30 dark:bg-[#0B261F]/65'
                                    : 'border-border/80 bg-[#FFFDF8]/55 text-muted-foreground dark:bg-[#0B261F]/50'
                              }`}
                            >
                              {isFilled ? (
                                showPinInput ? (
                                  <span>{digit}</span>
                                ) : (
                                  <span className="h-3 w-3 rounded-full bg-[#123D32] dark:bg-[#C6A66B]" />
                                )
                              ) : (
                                <span className="text-sm opacity-35">•</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Keypad Numerik 0-9 + Bersihkan + Hapus */}
                    <div
                      role="group"
                      aria-label="Keypad numerik PIN"
                      className="grid grid-cols-3 gap-2.5"
                    >
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(
                        (num) => (
                          <button
                            key={num}
                            type="button"
                            disabled={submitting}
                            onClick={() => {
                              setErrorMsg('');
                              setPinInput((prev) => appendPinDigit(prev, num));
                            }}
                            className="flex min-h-[48px] items-center justify-center rounded-xl border border-[#C6A66B]/40 bg-[#FFFDF8]/80 text-lg font-bold text-[#123D32] tabular-nums shadow-xs backdrop-blur-xs transition-all hover:border-[#C6A66B] hover:bg-[#F2ECE0]/95 active:scale-[0.97] disabled:opacity-50 dark:bg-[#0B261F]/70 dark:text-[#FFFDF8] dark:hover:bg-[#194B3C]/85 sm:min-h-[52px]"
                          >
                            {num}
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        disabled={submitting || pinInput.length === 0}
                        onClick={() => {
                          setErrorMsg('');
                          setPinInput('');
                        }}
                        aria-label="Bersihkan semua digit PIN"
                        className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-border/80 bg-[#FFFDF8]/65 px-2 text-xs font-bold text-muted-foreground backdrop-blur-xs transition-all hover:border-[#C6A66B]/60 hover:text-foreground active:scale-[0.97] disabled:opacity-40 dark:bg-[#0B261F]/55 sm:min-h-[52px]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reset</span>
                      </button>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setErrorMsg('');
                          setPinInput((prev) => appendPinDigit(prev, '0'));
                        }}
                        className="flex min-h-[48px] items-center justify-center rounded-xl border border-[#C6A66B]/40 bg-[#FFFDF8]/80 text-lg font-bold text-[#123D32] tabular-nums shadow-xs backdrop-blur-xs transition-all hover:border-[#C6A66B] hover:bg-[#F2ECE0]/95 active:scale-[0.97] disabled:opacity-50 dark:bg-[#0B261F]/70 dark:text-[#FFFDF8] dark:hover:bg-[#194B3C]/85 sm:min-h-[52px]"
                      >
                        0
                      </button>

                      <button
                        type="button"
                        disabled={submitting || pinInput.length === 0}
                        onClick={() =>
                          setPinInput((prev) => removeLastPinDigit(prev))
                        }
                        aria-label="Hapus 1 digit PIN"
                        className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#762F3B]/35 bg-[#FFFDF8]/70 px-2 text-xs font-bold text-[#762F3B] backdrop-blur-xs transition-all hover:bg-[#762F3B]/10 active:scale-[0.97] disabled:opacity-40 dark:bg-[#0B261F]/60 dark:text-[#E89AA6] sm:min-h-[52px]"
                      >
                        <Delete className="h-4 w-4" />
                        <span>Hapus</span>
                      </button>
                    </div>

                    <Button
                      type="submit"
                      size="lg"
                      disabled={submitting || pinInput.length < 6}
                      className="h-12 w-full rounded-xl text-sm font-bold"
                    >
                      {submitting
                        ? 'Memverifikasi PIN...'
                        : pinInput.length === 6
                          ? 'Konfirmasi & Masuk'
                          : `Masukkan PIN (${pinInput.length}/6)`}
                    </Button>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setForgotPinOpen(true);
                          setVerifiedGoogleReset(null);
                          setErrorMsg('');
                          setInfoMsg('');
                        }}
                        className="font-bold text-[#762F3B] hover:underline dark:text-[#C6A66B]"
                      >
                        Lupa PIN?
                      </button>
                      <button
                        type="button"
                        onClick={handleResetRecognizedDevice}
                        className="font-semibold text-muted-foreground hover:text-primary hover:underline"
                      >
                        Ganti akun / Masuk cara lain
                      </button>
                    </div>
                  </form>
                )}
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
                        Pendaftaran Wali Santri (Google / PIN)
                      </h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Masuk langsung dengan Google—setelah itu web akan
                        memandu Anda memilih kelas &amp; nama putra, melengkapi
                        data wali, dan membuat PIN 6 angka (tanpa password).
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
                              : 'Masuk / Daftar dengan Google'}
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

                      <p className="border border-border bg-background px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                        Setelah masuk dengan <strong>Google</strong>, Anda cukup
                        memilih <strong>Kelas &amp; Nama Putra</strong>, mengisi
                        WhatsApp aktif, lalu membuat{' '}
                        <strong>PIN 6 angka</strong> seperti sistem perbankan.
                        Kunjungan berikutnya cukup memasukkan PIN 6 angka saja.
                      </p>

                      <div className="border-t border-border pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            setShowManualEmailRegister((prev) => !prev)
                          }
                          className="flex w-full items-center justify-between text-xs font-semibold text-muted-foreground hover:text-primary"
                        >
                          <span>
                            Atau daftar tanpa Google (pakai PIN 6 angka)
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

                            <div>
                              <Label
                                htmlFor="reg-wali-wa"
                                className="mb-1.5 block"
                              >
                                Nomor WhatsApp Aktif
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

                            <div>
                              <Label
                                htmlFor="reg-wali-email"
                                className="mb-1.5 block"
                              >
                                Alamat Email (Opsional)
                              </Label>
                              <Input
                                id="reg-wali-email"
                                type="email"
                                value={waliEmail}
                                onChange={(e) => setWaliEmail(e.target.value)}
                                placeholder="nama@email.com (opsional)"
                              />
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <div className="mb-1.5 flex items-center justify-between gap-1">
                                  <Label htmlFor="reg-wali-pin">
                                    PIN Login (6 Angka)
                                  </Label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setShowWaliPin((v) => !v)
                                    }
                                    className="text-[11px] font-semibold text-primary hover:underline"
                                  >
                                    {showWaliPin ? 'Tutup' : 'Lihat'}
                                  </button>
                                </div>
                                <Input
                                  id="reg-wali-pin"
                                  type={showWaliPin ? 'text' : 'password'}
                                  inputMode="numeric"
                                  maxLength={6}
                                  required
                                  value={waliPin}
                                  onChange={(e) =>
                                    setWaliPin(
                                      e.target.value
                                        .replace(/\D/g, '')
                                        .slice(0, 6)
                                    )
                                  }
                                  placeholder="••••••"
                                  className="text-center font-bold tracking-[0.35em] tabular-nums"
                                />
                              </div>

                              <div>
                                <Label
                                  htmlFor="reg-wali-pin-confirm"
                                  className="mb-1.5 block"
                                >
                                  Konfirmasi PIN
                                </Label>
                                <Input
                                  id="reg-wali-pin-confirm"
                                  type={showWaliPin ? 'text' : 'password'}
                                  inputMode="numeric"
                                  maxLength={6}
                                  required
                                  value={waliConfirmPin}
                                  onChange={(e) =>
                                    setWaliConfirmPin(
                                      e.target.value
                                        .replace(/\D/g, '')
                                        .slice(0, 6)
                                    )
                                  }
                                  placeholder="••••••"
                                  className="text-center font-bold tracking-[0.35em] tabular-nums"
                                />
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
                                  : 'Daftar dengan PIN 6 Angka'}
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
                        Wali Santri cukup masuk dengan Google atau PIN 6 angka
                        (tanpa username &amp; password). Staf Admin masuk dengan
                        Password atau Google.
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

                          <p className="text-[11px] text-muted-foreground">
                            {googleStatus?.googleEnabled
                              ? 'Login instan dengan akun Google tanpa verifikasi link email'
                              : 'Masuk Google sedang disiapkan oleh Admin Pondok; gunakan PIN 6 angka di bawah.'}
                          </p>

                          <div className="relative flex items-center py-1">
                            <div className="flex-grow border-t border-border" />
                            <span className="mx-3 shrink-0 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                              atau masuk dengan PIN Wali / Password Admin
                            </span>
                            <div className="flex-grow border-t border-border" />
                          </div>

                          <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-background/85 p-1 backdrop-blur-xs">
                            <button
                              type="button"
                              onClick={() => switchLoginMethod('pin')}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition-colors ${
                                loginMethod === 'pin'
                                  ? 'bg-[#123D32] text-[#FFFDF8] dark:bg-[#194B3C] dark:text-[#C6A66B]'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <KeyRound className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                Masuk sebagai Wali Santri
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => switchLoginMethod('password')}
                              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition-colors ${
                                loginMethod === 'password'
                                  ? 'bg-[#123D32] text-[#FFFDF8] dark:bg-[#194B3C] dark:text-[#C6A66B]'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                Masuk sebagai Admin
                              </span>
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

                          {!verifiedGoogleReset ? (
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
                            Tidak bisa mengakses akun Google atau daftar tanpa Google? Hubungi Staf Admin Pondok agar menekan tombol{' '}
                            <strong>Reset PIN</strong> pada akun Anda.
                          </p>
                        </div>
                      ) : loginMethod === 'pin' && supabaseReady ? (
                        <form
                          onSubmit={handlePinLogin}
                          className="space-y-4 rounded-2xl border border-[#C6A66B]/40 bg-[#FFFDF8]/72 p-4 shadow-sm backdrop-blur-md dark:bg-[#123D32]/65 sm:p-5"
                        >
                          <div>
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-foreground">
                                Masukkan PIN Login (6 Angka)
                              </span>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => setShowPinInput((v) => !v)}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                                >
                                  {showPinInput ? (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5" />
                                      <span>Tutup</span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="h-3.5 w-3.5" />
                                      <span>Lihat</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setForgotPinOpen(true);
                                    setVerifiedGoogleReset(null);
                                    setErrorMsg('');
                                    setInfoMsg('');
                                  }}
                                  className="text-xs font-bold text-[#762F3B] hover:underline dark:text-[#C6A66B]"
                                >
                                  Lupa PIN?
                                </button>
                              </div>
                            </div>

                            <div
                              role="group"
                              aria-label="Enam kotak PIN 6 angka"
                              className="grid grid-cols-6 gap-2"
                            >
                              {Array.from({ length: 6 }).map((_, idx) => {
                                const digit = pinInput[idx] ?? '';
                                const isFilled = Boolean(digit);
                                const isActive =
                                  idx === Math.min(pinInput.length, 5);
                                return (
                                  <div
                                    key={idx}
                                    aria-hidden="true"
                                    className={`flex h-11 items-center justify-center rounded-xl border text-lg font-bold tabular-nums transition-all sm:h-12 ${
                                      isFilled
                                        ? 'border-[#123D32] bg-[#FFFDF8]/90 text-[#123D32] dark:border-[#C6A66B] dark:bg-[#0B261F]/80 dark:text-[#FFFDF8]'
                                        : isActive
                                          ? 'border-[#C6A66B] bg-[#FFFDF8]/75 ring-2 ring-[#C6A66B]/30 dark:bg-[#0B261F]/65'
                                          : 'border-border/80 bg-[#FFFDF8]/55 text-muted-foreground dark:bg-[#0B261F]/50'
                                    }`}
                                  >
                                    {isFilled ? (
                                      showPinInput ? (
                                        <span>{digit}</span>
                                      ) : (
                                        <span className="h-2.5 w-2.5 rounded-full bg-[#123D32] dark:bg-[#C6A66B]" />
                                      )
                                    ) : (
                                      <span className="text-sm opacity-35">
                                        •
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                              Masukkan <strong>PIN 6 angka</strong> Anda. Baru
                              pertama kali? Klik{' '}
                              <strong>Masuk dengan Google</strong> di atas lalu
                              pilih kelas, nama anak, dan buat PIN Anda.
                            </p>
                          </div>

                          <div
                            role="group"
                            aria-label="Keypad numerik PIN"
                            className="grid grid-cols-3 gap-2"
                          >
                            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(
                              (num) => (
                                <button
                                  key={num}
                                  type="button"
                                  disabled={submitting || googleLoading}
                                  onClick={() => {
                                    setErrorMsg('');
                                    setPinInput((prev) =>
                                      appendPinDigit(prev, num)
                                    );
                                  }}
                                  className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#C6A66B]/35 bg-[#FFFDF8]/80 text-base font-bold text-[#123D32] tabular-nums transition-all hover:border-[#C6A66B] hover:bg-[#F2ECE0]/95 active:scale-[0.97] disabled:opacity-50 dark:bg-[#0B261F]/70 dark:text-[#FFFDF8] dark:hover:bg-[#194B3C]/85"
                                >
                                  {num}
                                </button>
                              )
                            )}
                            <button
                              type="button"
                              disabled={
                                submitting ||
                                googleLoading ||
                                pinInput.length === 0
                              }
                              onClick={() => {
                                setErrorMsg('');
                                setPinInput('');
                              }}
                              className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-border/80 bg-[#FFFDF8]/65 px-2 text-xs font-bold text-muted-foreground transition-all hover:text-foreground active:scale-[0.97] disabled:opacity-40 dark:bg-[#0B261F]/55"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Reset</span>
                            </button>
                            <button
                              type="button"
                              disabled={submitting || googleLoading}
                              onClick={() => {
                                setErrorMsg('');
                                setPinInput((prev) =>
                                  appendPinDigit(prev, '0')
                                );
                              }}
                              className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#C6A66B]/35 bg-[#FFFDF8]/80 text-base font-bold text-[#123D32] tabular-nums transition-all hover:border-[#C6A66B] hover:bg-[#F2ECE0]/95 active:scale-[0.97] disabled:opacity-50 dark:bg-[#0B261F]/70 dark:text-[#FFFDF8] dark:hover:bg-[#194B3C]/85"
                            >
                              0
                            </button>
                            <button
                              type="button"
                              disabled={
                                submitting ||
                                googleLoading ||
                                pinInput.length === 0
                              }
                              onClick={() =>
                                setPinInput((prev) => removeLastPinDigit(prev))
                              }
                              className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-[#762F3B]/35 bg-[#FFFDF8]/70 px-2 text-xs font-bold text-[#762F3B] transition-all hover:bg-[#762F3B]/10 active:scale-[0.97] disabled:opacity-40 dark:bg-[#0B261F]/60 dark:text-[#E89AA6]"
                            >
                              <Delete className="h-4 w-4" />
                              <span>Hapus</span>
                            </button>
                          </div>

                          <Button
                            type="submit"
                            size="lg"
                            disabled={
                              submitting ||
                              googleLoading ||
                              pinInput.length < 6
                            }
                            className="w-full"
                          >
                            {submitting
                              ? 'Memverifikasi PIN...'
                              : pinInput.length === 6
                                ? 'Konfirmasi & Masuk'
                                : `Masukkan PIN (${pinInput.length}/6)`}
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
                              Daftar dengan Google / PIN 6 Angka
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
                              Email atau Username Staf Admin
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
                              Password Staf Admin
                            </Label>
                            <div className="relative">
                              <Input
                                id="login-password"
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Masukkan password staf admin"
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
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              Login password hanya untuk Staf Admin Pondok. Wali Santri silakan pilih tab <strong>Wali Santri (PIN)</strong> atau Google.
                            </p>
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
                              : 'Masuk sebagai Staf Admin'}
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
                                Daftar dengan Google / PIN 6 Angka
                              </button>
                            </p>
                          )}

                          {!supabaseReady && !loadingStatus && (
                            <p className="text-center text-xs text-muted-foreground">
                              Portal sedang disiapkan oleh administrator sistem.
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
          <p className="relative z-10 border-t border-border/80 pt-4 text-center text-[11px] text-muted-foreground">
            Pondok Pesantren Ulumul Qur&apos;an Putra · Sistem Informasi
            Keuangan &amp; Tabungan Santri
          </p>
        </section>
      </div>
    </div>
  );
}
