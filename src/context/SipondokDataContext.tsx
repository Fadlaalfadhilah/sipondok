import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabase';
import {
  removeAvatarFromSupabase,
  resolveAvatarUrl,
  uploadAvatarToSupabase,
} from '../services/profileStorage';
import { supabaseServerApi } from '../services/supabaseApi';
import { useToast } from '../components/ui/ToastProvider';
import type {
  AdminDashboardStats,
  AppRoute,
  AuthUser,
  DbUserRole,
  JenisTagihan,
  JenisTransaksiTabungan,
  LogPengirimanRow,
  MetodePembayaran,
  PembayaranRow,
  PengumumanPondok,
  RekeningBsiSetting,
  SantriRow,
  StatusAktifSantri,
  StatusVerifikasi,
  TabunganSummaryRow,
  TabunganTxRow,
  TunggakanRow,
  UnifiedNotificationItem,
  WaliAnakSummary,
} from '../types/sipondok';
import {
  computeNotificationReadSummary,
  isPastDueDate,
  validatePaymentNominalAgainstRemaining,
  validateTunggakanWhatsAppNumber,
} from '../utils/sipondokLogic';
import { saveRecognizedWaliDevice } from '../utils/waliDeviceStorage';

export interface RouteIntent {
  santriId?: number;
  tunggakanId?: number;
  editSantriId?: number;
  waliTabunganFocus?: boolean;
  openPengumumanModal?: boolean;
  profileTab?: 'pribadi' | 'akun';
}

export interface UserProfileUpdatePayload {
  nama_lengkap: string;
  no_wa: string | null;
  email?: string | null;
  jabatan?: string | null;
  foto_profil?: string | null;
  fotoFile?: File | null;
}

export interface UserProfileUpdateResult {
  user: AuthUser;
  persistedToServer: boolean;
}

interface RawProfileRow {
  id: string;
  nama_lengkap: string;
  username: string;
  email: string | null;
  no_wa: string | null;
  role: DbUserRole;
  jabatan: string | null;
  foto_profil: string | null;
  created_at: string;
}

async function mapProfileToAuthUser(raw: RawProfileRow): Promise<AuthUser> {
  const signedFoto = await resolveAvatarUrl(raw.foto_profil);
  return {
    id: raw.id,
    nama_lengkap: raw.nama_lengkap,
    username: raw.username,
    email: raw.email,
    no_wa: raw.no_wa,
    role: raw.role,
    jabatan: raw.jabatan,
    foto_profil_path: raw.foto_profil,
    foto_profil: signedFoto,
    created_at: raw.created_at,
  };
}

export interface PendingAdminProfileSetup {
  userId: string;
  email: string | null;
  accessToken: string;
  refreshToken: string;
  suggestedName: string;
  suggestedUsername: string;
  existingNoWa: string | null;
}

interface SipondokDataContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  authReady: boolean;
  waliHasPin: boolean | null;
  refreshWaliPinStatus: () => Promise<boolean>;
  markWaliPinConfigured: () => void;
  markWaliOnboardingComplete: (updatedUser: AuthUser) => void;
  pendingAdminSetup: PendingAdminProfileSetup | null;
  setPendingAdminSetup: (value: PendingAdminProfileSetup | null) => void;
  activeRoute: AppRoute;
  setActiveRoute: (route: AppRoute) => void;
  canGoBack: boolean;
  goBack: () => void;
  routeIntent: RouteIntent | null;
  navigateWithIntent: (route: AppRoute, intent?: RouteIntent) => void;
  clearRouteIntent: () => void;
  selectedWaliSantriId: number | null;
  setSelectedWaliSantriId: (id: number | null) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  detailSantriId: number | null;
  openSantriDetail: (santriId: number) => void;
  closeSantriDetail: () => void;
  showAdminLoginNotif: boolean;
  dismissAdminLoginNotif: () => void;
  showWaliLoginNotif: boolean;
  dismissWaliLoginNotif: () => void;

  hydrateSupabaseSession: (params: {
    accessToken?: string | null;
    refreshToken?: string | null;
    profile: RawProfileRow | AuthUser;
    hasPin?: boolean;
  }) => Promise<void>;
  logout: () => Promise<void>;

  updateCurrentUserProfile: (
    payload: UserProfileUpdatePayload
  ) => Promise<UserProfileUpdateResult>;
  updateCurrentUserPassword: (params: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<void>;
  updateSantriPhoto: (
    santriId: number,
    fotoSantri: string | null,
    fotoFile?: File | null
  ) => Promise<{ persistedToServer: boolean }>;

  getDashboard: () => Promise<{
    stats: AdminDashboardStats;
    tunggakanTerbaru: TunggakanRow[];
    pembayaranTerbaru: PembayaranRow[];
  }>;
  listSantri: (q?: string, status?: string) => Promise<SantriRow[]>;
  createSantri: (payload: {
    nomor_induk: string;
    nama_santri: string;
    kelas: string;
    nama_wali: string;
    no_wa_wali: string;
    wali_user_id?: string | null;
    status_aktif?: StatusAktifSantri;
    foto_santri?: string | null;
    fotoFile?: File | null;
  }) => Promise<SantriRow>;
  updateSantri: (
    id: number,
    payload: {
      nomor_induk: string;
      nama_santri: string;
      kelas: string;
      nama_wali: string;
      no_wa_wali: string;
      wali_user_id?: string | null;
      status_aktif?: StatusAktifSantri;
      foto_santri?: string | null;
      fotoFile?: File | null;
    }
  ) => Promise<SantriRow>;
  updateSantriStatus: (id: number, status: StatusAktifSantri) => Promise<void>;
  listUsers: () => Promise<Array<AuthUser & { created_at: string }>>;
  createUser: (payload: {
    nama_lengkap: string;
    username: string;
    email?: string;
    no_wa?: string;
    password?: string;
    pin?: string;
    role: DbUserRole;
    jabatan?: string;
    santri_id?: number;
  }) => Promise<AuthUser>;
  listTunggakan: (statusLunas?: string) => Promise<TunggakanRow[]>;
  createTunggakan: (payload: {
    santri_id: number;
    jenis_tagihan: JenisTagihan;
    keterangan: string;
    nominal_tagihan: number;
    batas_pembayaran: string;
  }) => Promise<TunggakanRow>;
  kirimTunggakan: (payload: {
    tunggakan_ids: number[];
    tipe_pesan: 'informasi_bulanan' | 'pengingat_otomatis';
  }) => Promise<{ terkirim: number; gagal: number; totalDiproses: number }>;
  listTunggakanLogs: () => Promise<LogPengirimanRow[]>;
  listPembayaran: (q?: string) => Promise<PembayaranRow[]>;
  createPembayaran: (payload: {
    santri_id: number;
    tunggakan_id?: number | null;
    jenis_pembayaran: string;
    metode_pembayaran: MetodePembayaran;
    nominal: number;
    tanggal_bayar: string;
    status_verifikasi?: StatusVerifikasi;
    alasan_penolakan?: string;
  }) => Promise<PembayaranRow>;
  getPaymentSettings: () => Promise<RekeningBsiSetting>;
  updatePaymentSettings: (payload: {
    nama_bank: string;
    nomor_rekening: string;
    atas_nama: string;
    keterangan: string;
  }) => Promise<RekeningBsiSetting>;
  submitWaliPembayaran: (payload: {
    santri_id: number;
    tunggakan_id: number;
    metode_pembayaran: Extract<MetodePembayaran, 'Tunai' | 'Transfer BSI'>;
    nominal: number;
    tanggal_bayar: string;
    catatan_wali?: string;
    proofFile?: File | null;
  }) => Promise<PembayaranRow>;
  verifyPembayaran: (
    pembayaranId: number,
    payload: { decision: 'sah' | 'ditolak'; alasan_penolakan?: string }
  ) => Promise<PembayaranRow>;
  getPembayaranProofUrl: (pembayaranId: number) => Promise<string>;
  listTabungan: (q?: string) => Promise<TabunganSummaryRow[]>;
  listAllTabunganTx: (limit?: number) => Promise<TabunganTxRow[]>;
  getTabunganRiwayat: (santriId: number) => Promise<TabunganTxRow[]>;
  createTabunganTransaksi: (payload: {
    santri_id: number;
    jenis_transaksi: JenisTransaksiTabungan;
    nominal: number;
    keterangan?: string;
  }) => Promise<{ transaksi: TabunganTxRow; saldo_baru: number }>;
  getWaliAnak: () => Promise<WaliAnakSummary[]>;
  getWaliTunggakan: () => Promise<TunggakanRow[]>;
  getWaliTabungan: () => Promise<TabunganTxRow[]>;
  getWaliPembayaran: () => Promise<PembayaranRow[]>;

  pengumumanList: PengumumanPondok[];
  refreshPengumuman: () => Promise<PengumumanPondok[]>;
  createPengumuman: (
    payload: Omit<PengumumanPondok, 'id'>
  ) => Promise<PengumumanPondok>;
  updatePengumuman: (
    id: string,
    payload: Omit<PengumumanPondok, 'id'>
  ) => Promise<void>;
  deletePengumuman: (id: string) => Promise<void>;

  notifications: UnifiedNotificationItem[];
  readNotificationIds: string[];
  unreadNotificationCount: number;
  notificationsLoading: boolean;
  notificationsError: string;
  refreshNotifications: (options?: { silent?: boolean }) => Promise<void>;
  markNotificationsRead: (ids: string[]) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const SipondokDataContext = createContext<SipondokDataContextValue | null>(null);

export function SipondokDataProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [waliHasPin, setWaliHasPin] = useState<boolean | null>(null);
  const [pendingAdminSetup, setPendingAdminSetup] =
    useState<PendingAdminProfileSetup | null>(null);
  const [activeRoute, setActiveRouteRaw] = useState<AppRoute>('dashboard');
  const [routeHistory, setRouteHistory] = useState<AppRoute[]>([]);
  const activeRouteRef = useRef<AppRoute>('dashboard');
  const [routeIntent, setRouteIntent] = useState<RouteIntent | null>(null);
  const [selectedWaliSantriId, setSelectedWaliSantriId] = useState<number | null>(
    null
  );

  const setActiveRoute = useCallback((nextRoute: AppRoute) => {
    const current = activeRouteRef.current;
    if (nextRoute === current) return;
    setRouteHistory((prev) => [...prev.slice(-24), current]);
    activeRouteRef.current = nextRoute;
    setActiveRouteRaw(nextRoute);
  }, []);

  const resetToRoute = useCallback((nextRoute: AppRoute) => {
    activeRouteRef.current = nextRoute;
    setActiveRouteRaw(nextRoute);
    setRouteHistory([]);
  }, []);

  const homeRoute: AppRoute =
    user?.role === 'wali_santri' ? 'wali-dashboard' : 'dashboard';
  const canGoBack = routeHistory.length > 0 || activeRoute !== homeRoute;

  const goBack = useCallback(() => {
    setRouteIntent(null);
    if (routeHistory.length === 0) {
      if (activeRouteRef.current !== homeRoute) {
        activeRouteRef.current = homeRoute;
        setActiveRouteRaw(homeRoute);
      }
      return;
    }
    const previousRoute = routeHistory[routeHistory.length - 1]!;
    setRouteHistory((prev) => prev.slice(0, -1));
    activeRouteRef.current = previousRoute;
    setActiveRouteRaw(previousRoute);
  }, [homeRoute, routeHistory]);
  const { showToast } = useToast();
  const [darkMode, setDarkMode] = useState(false);
  const [detailSantriId, setDetailSantriId] = useState<number | null>(null);
  const [showAdminLoginNotif, setShowAdminLoginNotif] = useState(false);
  const [showWaliLoginNotif, setShowWaliLoginNotif] = useState(false);
  const [pengumumanList, setPengumumanList] = useState<PengumumanPondok[]>([]);
  const [notifications, setNotifications] = useState<UnifiedNotificationItem[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState('');
  const [ownedWaliSantriIds, setOwnedWaliSantriIds] = useState<number[]>([]);
  const hasLoadedNotifsRef = useRef(false);
  const knownNotifIdsRef = useRef<Set<string>>(new Set());
  const readNotifIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const readLocalNotifCache = useCallback((userId: string): string[] => {
    try {
      const raw = window.localStorage.getItem(`sipondok_read_notifs_${userId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === 'string' && x.length > 0)
        : [];
    } catch {
      return [];
    }
  }, []);

  const writeLocalNotifCache = useCallback((userId: string, ids: string[]) => {
    try {
      window.localStorage.setItem(
        `sipondok_read_notifs_${userId}`,
        JSON.stringify(ids.slice(0, 400))
      );
    } catch {
      // Abaikan jika storage penuh
    }
  }, []);

  const refreshNotifications = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!user) return;
      if (user.role === 'wali_santri' && waliHasPin === false) return;

      const silent = Boolean(options?.silent);
      if (!silent) {
        setNotificationsLoading(true);
      }

      try {
        let token = accessToken;
        if (!token && supabase) {
          const { data: sess } = await supabase.auth.getSession();
          token = sess.session?.access_token ?? null;
        }
        if (!token) {
          throw new Error('Sesi autentikasi belum aktif.');
        }

        const feed = await supabaseServerApi.getNotifications(token);
        if (feed.role !== user.role) {
          return;
        }

        const localCached = readLocalNotifCache(user.id);
        const mergedRead = Array.from(
          new Set([...feed.readIds, ...localCached, ...readNotifIdsRef.current])
        );
        readNotifIdsRef.current = new Set(mergedRead);
        writeLocalNotifCache(user.id, mergedRead);

        if (hasLoadedNotifsRef.current) {
          const newlyArrivedUnread = feed.items.filter(
            (item) =>
              !knownNotifIdsRef.current.has(item.id) &&
              !readNotifIdsRef.current.has(item.id)
          );
          if (newlyArrivedUnread.length > 0) {
            const first = newlyArrivedUnread[0]!;
            showToast({
              variant: first.isUrgent ? 'error' : 'info',
              title:
                newlyArrivedUnread.length > 1
                  ? `${newlyArrivedUnread.length} Notifikasi Baru`
                  : 'Notifikasi Baru',
              message: `${first.badgeLabel}: ${first.title}`,
            });
          }
        }

        for (const item of feed.items) {
          knownNotifIdsRef.current.add(item.id);
        }
        hasLoadedNotifsRef.current = true;

        setNotifications(feed.items);
        setReadNotificationIds(mergedRead);
        setNotificationsError('');
      } catch (err) {
        if (!silent) {
          setNotificationsError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat daftar notifikasi.'
          );
        }
      } finally {
        if (!silent) {
          setNotificationsLoading(false);
        }
      }
    },
    [
      user,
      waliHasPin,
      accessToken,
      readLocalNotifCache,
      writeLocalNotifCache,
      showToast,
    ]
  );

  const markNotificationsRead = useCallback(
    async (ids: string[]) => {
      if (!user) return;
      const cleanIds = Array.from(
        new Set(ids.map((id) => id.trim()).filter((id) => id.length > 0))
      );
      if (cleanIds.length === 0) return;

      const merged = Array.from(
        new Set([...cleanIds, ...readNotifIdsRef.current])
      );
      readNotifIdsRef.current = new Set(merged);
      setReadNotificationIds(merged);
      writeLocalNotifCache(user.id, merged);

      try {
        let token = accessToken;
        if (!token && supabase) {
          const { data: sess } = await supabase.auth.getSession();
          token = sess.session?.access_token ?? null;
        }
        if (token) {
          await supabaseServerApi.markNotificationsRead(token, cleanIds);
        }
      } catch {
        // Status baca lokal per user tetap terjaga bila server sementara sibuk
      }
    },
    [user, accessToken, writeLocalNotifCache]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unreadIds = notifications
      .filter((item) => !readNotifIdsRef.current.has(item.id))
      .map((item) => item.id);
    if (unreadIds.length === 0) return;
    await markNotificationsRead(unreadIds);
  }, [notifications, markNotificationsRead]);

  const unreadNotificationCount = useMemo(
    () =>
      computeNotificationReadSummary(notifications, readNotificationIds)
        .unreadItemsCount,
    [notifications, readNotificationIds]
  );

  const loadPengumumanFromSupabase = useCallback(async () => {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('pengumuman')
      .select('id, tanggal, judul, isi, kategori, created_at')
      .order('tanggal', { ascending: false })
      .order('id', { ascending: false });

    if (error || !data) {
      return [];
    }

    const mapped: PengumumanPondok[] = data.map((row) => ({
      id: String(row.id),
      tanggal: String(row.tanggal).slice(0, 10),
      judul: String(row.judul),
      isi: String(row.isi),
      kategori: row.kategori as PengumumanPondok['kategori'],
      created_at:
        typeof row.created_at === 'string' ? row.created_at : undefined,
    }));
    setPengumumanList(mapped);
    return mapped;
  }, []);

  const syncUserFromSupabaseSession = useCallback(
    async (
      session: {
        access_token: string;
        refresh_token: string;
        user: {
          id: string;
          email?: string;
          user_metadata?: Record<string, unknown>;
        };
      },
      setDefaultRouteIfUnauthed: boolean
    ) => {
      if (!supabase) return;
      setAccessToken(session.access_token || null);
      const { data: profileRow, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();

      const email = session.user.email ?? null;
      const meta = session.user.user_metadata ?? {};
      const emailPrefix = email ? email.split('@')[0] : 'admin';

      if (error || !profileRow) {
        const srv = await supabaseServerApi.getStatus().catch(() => null);
        if (!srv?.needsAdminSetup) {
          try {
            const ensured = await supabaseServerApi.ensureWaliProfile(
              session.access_token,
              {
                nama_lengkap:
                  typeof meta.nama_lengkap === 'string'
                    ? meta.nama_lengkap
                    : undefined,
                username:
                  typeof meta.username === 'string'
                    ? meta.username
                    : undefined,
                no_wa:
                  typeof meta.no_wa === 'string' ? meta.no_wa : undefined,
                santri_id:
                  meta.santri_id !== undefined && meta.santri_id !== null
                    ? Number(meta.santri_id)
                    : undefined,
              }
            );
            setPendingAdminSetup(null);
            const mappedWali: AuthUser = {
              ...ensured.user,
              foto_profil_path: ensured.user.foto_profil ?? null,
              foto_profil: await resolveAvatarUrl(ensured.user.foto_profil),
            };
            if (mappedWali.role === 'wali_santri') {
              if (typeof ensured.hasPin === 'boolean') {
                setWaliHasPin(ensured.hasPin);
              } else {
                const pinRes = await supabaseServerApi
                  .getWaliPinStatus(session.access_token)
                  .catch(() => ({ hasPin: false }));
                setWaliHasPin(pinRes.hasPin);
              }
            } else {
              setWaliHasPin(true);
            }
            setUser((prev) => {
              if (setDefaultRouteIfUnauthed && !prev) {
                resetToRoute(
                  mappedWali.role === 'admin' ? 'dashboard' : 'wali-dashboard'
                );
              }
              return mappedWali;
            });
            void loadPengumumanFromSupabase();
            return;
          } catch {
            // Biarkan fallback jika server belum siap
          }
        }

        setUser(null);
        setPendingAdminSetup({
          userId: session.user.id,
          email,
          accessToken: session.access_token,
          refreshToken: session.refresh_token,
          suggestedName:
            typeof meta.nama_lengkap === 'string' && meta.nama_lengkap.trim()
              ? meta.nama_lengkap.trim()
              : emailPrefix,
          suggestedUsername:
            typeof meta.username === 'string' && meta.username.trim()
              ? meta.username.trim().toLowerCase()
              : emailPrefix.toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'admin',
          existingNoWa:
            typeof meta.no_wa === 'string' && meta.no_wa.trim()
              ? meta.no_wa.trim()
              : null,
        });
        return;
      }

      const raw = profileRow as RawProfileRow;
      if (raw.role !== 'admin') {
        const srv = await supabaseServerApi.getStatus().catch(() => null);
        if (srv?.needsAdminSetup) {
          setUser(null);
          setPendingAdminSetup({
            userId: session.user.id,
            email: raw.email ?? email,
            accessToken: session.access_token,
            refreshToken: session.refresh_token,
            suggestedName: raw.nama_lengkap || emailPrefix,
            suggestedUsername: raw.username || emailPrefix.toLowerCase(),
            existingNoWa: raw.no_wa,
          });
          return;
        }
      }

      setPendingAdminSetup(null);
      if (raw.role === 'wali_santri' && meta.santri_id) {
        await supabaseServerApi
          .ensureWaliProfile(session.access_token, {
            santri_id: Number(meta.santri_id),
          })
          .catch(() => undefined);
      }
      const mapped = await mapProfileToAuthUser(raw);
      if (mapped.role === 'wali_santri') {
        const pinRes = await supabaseServerApi
          .getWaliPinStatus(session.access_token)
          .catch(() => null);
        if (pinRes) {
          setWaliHasPin(pinRes.hasPin);
          if (pinRes.hasPin) {
            saveRecognizedWaliDevice(mapped);
          }
        } else {
          setWaliHasPin((prev) => (prev === true ? true : false));
        }
      } else {
        setWaliHasPin(true);
      }
      setUser((prev) => {
        if (setDefaultRouteIfUnauthed && !prev) {
          resetToRoute(
            mapped.role === 'admin' ? 'dashboard' : 'wali-dashboard'
          );
        }
        return mapped;
      });
      void loadPengumumanFromSupabase();
    },
    [loadPengumumanFromSupabase, resetToRoute]
  );

  // Hydrate initial Supabase Auth session & listen to auth state changes
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let active = true;

    async function hydrateInitialSession() {
      const client = supabase;
      if (!client) return;
      const { data, error } = await client.auth.getSession();
      if (!active) return;

      if (error || !data.session?.user) {
        setUser(null);
        setPendingAdminSetup(null);
        return;
      }

      let activeSession = data.session;
      const nowSec = Math.floor(Date.now() / 1000);
      const needsRefresh =
        typeof activeSession.expires_at === 'number' &&
        activeSession.expires_at - 60 <= nowSec;

      if (needsRefresh) {
        const { data: refreshed } = await client.auth.refreshSession();
        if (refreshed.session?.user) {
          activeSession = refreshed.session;
        }
      }

      // Pastikan access_token benar-benar diterima server Supabase Auth project aktif
      const { data: userRes, error: userErr } = await client.auth.getUser(
        activeSession.access_token
      );

      if (userErr || !userRes.user) {
        const { data: refreshedAfterFail } = await client.auth.refreshSession();
        if (refreshedAfterFail.session?.user) {
          activeSession = refreshedAfterFail.session;
        } else {
          await client.auth.signOut({ scope: 'local' });
          if (active) {
            setUser(null);
            setPendingAdminSetup(null);
          }
          return;
        }
      }

      if (!active) return;
      await syncUserFromSupabaseSession(activeSession, true);
    }

    void hydrateInitialSession()
      .catch(() => {
        if (active) {
          setUser(null);
          setPendingAdminSetup(null);
        }
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!active) return;
        if (event === 'SIGNED_OUT' || !session?.user) {
          setUser(null);
          setAccessToken(null);
          setWaliHasPin(null);
          setPendingAdminSetup(null);
          setPengumumanList([]);
          setNotifications([]);
          setReadNotificationIds([]);
          setNotificationsError('');
          setOwnedWaliSantriIds([]);
          hasLoadedNotifsRef.current = false;
          knownNotifIdsRef.current = new Set();
          readNotifIdsRef.current = new Set();
          setSelectedWaliSantriId(null);
          setDetailSantriId(null);
          setShowAdminLoginNotif(false);
          setShowWaliLoginNotif(false);
          setRouteIntent(null);
          return;
        }
        if (
          event === 'SIGNED_IN' ||
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED'
        ) {
          void syncUserFromSupabaseSession(session, false);
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [syncUserFromSupabaseSession]);

  // Reset cache notifikasi ketika pengguna berganti akun
  useEffect(() => {
    hasLoadedNotifsRef.current = false;
    knownNotifIdsRef.current = new Set();
    if (!user) {
      readNotifIdsRef.current = new Set();
      setNotifications([]);
      setReadNotificationIds([]);
      setOwnedWaliSantriIds([]);
      return;
    }
    const localIds = readLocalNotifCache(user.id);
    readNotifIdsRef.current = new Set(localIds);
    setReadNotificationIds(localIds);
  }, [user?.id, readLocalNotifCache]);

  // Sinkronisasi daftar ID anak milik Wali Santri untuk membatasi listener Realtime
  useEffect(() => {
    if (!user || user.role !== 'wali_santri' || !supabase) {
      setOwnedWaliSantriIds([]);
      return;
    }
    let active = true;
    const client = supabase;
    void client
      .from('santri')
      .select('id')
      .eq('wali_user_id', user.id)
      .then(({ data }) => {
        if (!active || !data) return;
        setOwnedWaliSantriIds(data.map((r) => Number(r.id)));
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.role]);

  // Muat notifikasi awal + Realtime WebSocket (Supabase) + sinkronisasi latar saat tab aktif
  useEffect(() => {
    if (!user) return;
    if (user.role === 'wali_santri' && waliHasPin !== true) return;

    void refreshNotifications({ silent: false });

    let debounceTimer: number | null = null;
    const scheduleSilentRefresh = () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        void refreshNotifications({ silent: true });
      }, 300);
    };

    const ownedSet = new Set(ownedWaliSantriIds);
    const client = supabase;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null =
      null;

    if (client) {
      channel = client.channel(`sipondok-notifs-${user.role}-${user.id}`);

      // Pengumuman resmi pondok berlaku untuk Admin & Wali Santri
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pengumuman' },
        () => {
          void loadPengumumanFromSupabase();
          scheduleSilentRefresh();
        }
      );

      // Sinkronisasi status sudah dibaca lintas tab / perangkat untuk akun ini saja
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifikasi_dibaca',
          filter: `user_id=eq.${user.id}`,
        },
        () => scheduleSilentRefresh()
      );

      if (user.role === 'admin') {
        channel
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'data_tunggakan' },
            scheduleSilentRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'data_pembayaran' },
            scheduleSilentRefresh
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'pengajuan_wali_santri' },
            scheduleSilentRefresh
          )
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'profiles',
              filter: 'role=eq.wali_santri',
            },
            scheduleSilentRefresh
          );
      } else if (user.role === 'wali_santri') {
        // PRIVASI: Wali Santri tidak pernah berlangganan tabel pengajuan_wali_santri atau profiles lain
        channel
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'santri',
              filter: `wali_user_id=eq.${user.id}`,
            },
            () => {
              void client
                .from('santri')
                .select('id')
                .eq('wali_user_id', user.id)
                .then(({ data }) => {
                  if (data) {
                    setOwnedWaliSantriIds(data.map((r) => Number(r.id)));
                  }
                });
              scheduleSilentRefresh();
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'data_tunggakan' },
            (payload) => {
              const sid = Number(
                (payload.new as { santri_id?: unknown } | null)?.santri_id ??
                  (payload.old as { santri_id?: unknown } | null)?.santri_id ??
                  0
              );
              if (ownedSet.size === 0 || ownedSet.has(sid)) {
                scheduleSilentRefresh();
              }
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'data_pembayaran' },
            (payload) => {
              const sid = Number(
                (payload.new as { santri_id?: unknown } | null)?.santri_id ??
                  (payload.old as { santri_id?: unknown } | null)?.santri_id ??
                  0
              );
              if (ownedSet.size === 0 || ownedSet.has(sid)) {
                scheduleSilentRefresh();
              }
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'data_tabungan' },
            (payload) => {
              const sid = Number(
                (payload.new as { santri_id?: unknown } | null)?.santri_id ??
                  (payload.old as { santri_id?: unknown } | null)?.santri_id ??
                  0
              );
              if (ownedSet.size === 0 || ownedSet.has(sid)) {
                scheduleSilentRefresh();
              }
            }
          );
      }

      channel.subscribe();
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        scheduleSilentRefresh();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshNotifications({ silent: true });
      }
    }, 20_000);

    return () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      window.clearInterval(pollInterval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (client && channel) {
        void client.removeChannel(channel);
      }
    };
  }, [
    user?.id,
    user?.role,
    waliHasPin,
    ownedWaliSantriIds,
    refreshNotifications,
    loadPengumumanFromSupabase,
  ]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const openSantriDetail = useCallback((id: number) => {
    setDetailSantriId(id);
  }, []);

  const closeSantriDetail = useCallback(() => {
    setDetailSantriId(null);
  }, []);

  const dismissAdminLoginNotif = useCallback(() => {
    setShowAdminLoginNotif(false);
  }, []);

  const dismissWaliLoginNotif = useCallback(() => {
    setShowWaliLoginNotif(false);
  }, []);

  const navigateWithIntent = useCallback(
    (route: AppRoute, intent?: RouteIntent) => {
      setRouteIntent(intent ?? null);
      setActiveRoute(route);
    },
    [setActiveRoute]
  );

  const clearRouteIntent = useCallback(() => {
    setRouteIntent(null);
  }, []);

  const refreshWaliPinStatus = useCallback(async () => {
    const token =
      accessToken ||
      (supabase ? (await supabase.auth.getSession()).data.session?.access_token : null);
    if (!token) return false;
    const res = await supabaseServerApi.getWaliPinStatus(token);
    setWaliHasPin(res.hasPin);
    return res.hasPin;
  }, [accessToken]);

  const markWaliPinConfigured = useCallback(() => {
    setWaliHasPin(true);
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, has_pin: true };
      saveRecognizedWaliDevice(next);
      return next;
    });
  }, []);

  const markWaliOnboardingComplete = useCallback((updatedUser: AuthUser) => {
    setWaliHasPin(true);
    saveRecognizedWaliDevice(updatedUser);
    setUser((prev) => ({
      ...(prev ?? updatedUser),
      ...updatedUser,
      has_pin: true,
    }));
  }, []);

  const hydrateSupabaseSession = useCallback(
    async ({
      accessToken: nextAccessToken,
      refreshToken,
      profile,
      hasPin,
    }: {
      accessToken?: string | null;
      refreshToken?: string | null;
      profile: RawProfileRow | AuthUser;
      hasPin?: boolean;
    }) => {
      if (nextAccessToken) {
        setAccessToken(nextAccessToken);
      }

      const rawPath =
        'foto_profil_path' in profile
          ? profile.foto_profil_path ?? profile.foto_profil ?? null
          : profile.foto_profil ?? null;
      const signedFoto = await resolveAvatarUrl(rawPath);

      const resolvedHasPin =
        profile.role === 'admin'
          ? true
          : typeof hasPin === 'boolean'
            ? hasPin
            : 'has_pin' in profile && typeof profile.has_pin === 'boolean'
              ? profile.has_pin
              : null;

      const resolvedUser: AuthUser = {
        id: profile.id,
        nama_lengkap: profile.nama_lengkap,
        username: profile.username,
        email: profile.email ?? null,
        no_wa: profile.no_wa ?? null,
        role: profile.role,
        jabatan: profile.jabatan ?? null,
        foto_profil_path: rawPath,
        foto_profil: signedFoto,
        has_pin: resolvedHasPin ?? undefined,
        created_at: profile.created_at,
      };

      setWaliHasPin(resolvedHasPin);
      setPendingAdminSetup(null);
      setUser(resolvedUser);
      setRouteIntent(null);
      setSelectedWaliSantriId(null);
      setDetailSantriId(null);
      setShowAdminLoginNotif(resolvedUser.role === 'admin');
      setShowWaliLoginNotif(resolvedUser.role === 'wali_santri');
      resetToRoute(
        resolvedUser.role === 'admin' ? 'dashboard' : 'wali-dashboard'
      );

      if (resolvedUser.role === 'wali_santri' && resolvedHasPin === true) {
        saveRecognizedWaliDevice(resolvedUser);
      }

      if (supabase && nextAccessToken && refreshToken) {
        await supabase.auth.setSession({
          access_token: nextAccessToken,
          refresh_token: refreshToken,
        });
      }

      if (resolvedUser.role === 'wali_santri' && resolvedHasPin === null && nextAccessToken) {
        void supabaseServerApi
          .getWaliPinStatus(nextAccessToken)
          .then((r) => {
            setWaliHasPin(r.hasPin);
            if (r.hasPin) {
              saveRecognizedWaliDevice(resolvedUser);
            }
          })
          .catch(() => setWaliHasPin(false));
      }

      void loadPengumumanFromSupabase();
    },
    [loadPengumumanFromSupabase, resetToRoute]
  );

  const logout = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    setPendingAdminSetup(null);
    setUser(null);
    setAccessToken(null);
    setWaliHasPin(null);
    setPengumumanList([]);
    setNotifications([]);
    setReadNotificationIds([]);
    setNotificationsError('');
    setOwnedWaliSantriIds([]);
    hasLoadedNotifsRef.current = false;
    knownNotifIdsRef.current = new Set();
    readNotifIdsRef.current = new Set();
    setRouteIntent(null);
    setSelectedWaliSantriId(null);
    resetToRoute('dashboard');
    setDetailSantriId(null);
    setShowAdminLoginNotif(false);
    setShowWaliLoginNotif(false);
  }, [resetToRoute]);

  const value = useMemo<SipondokDataContextValue>(() => {
    async function fetchSantriRows(q = '', status = ''): Promise<SantriRow[]> {
      const client = requireSupabase();
      let query = client
        .from('santri')
        .select('*, wali:profiles(username, nama_lengkap)')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });

      if (status) {
        query = query.eq('status_aktif', status);
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(`Gagal memuat data santri: ${error.message}`);
      }

      const term = q.trim().toLowerCase();
      const filtered = (data ?? []).filter((row) => {
        if (!term) return true;
        return (
          String(row.nomor_induk).toLowerCase().includes(term) ||
          String(row.nama_santri).toLowerCase().includes(term) ||
          String(row.nama_wali).toLowerCase().includes(term)
        );
      });

      return Promise.all(
        filtered.map(async (row) => {
          const waliRel = row.wali as
            | { username?: string | null; nama_lengkap?: string | null }
            | null
            | undefined;
          const rawPath = (row.foto_santri as string | null) ?? null;
          const signedFoto = await resolveAvatarUrl(rawPath);
          return {
            id: Number(row.id),
            nomor_induk: String(row.nomor_induk),
            nama_santri: String(row.nama_santri),
            kelas: String(row.kelas),
            nama_wali: String(row.nama_wali),
            no_wa_wali: String(row.no_wa_wali),
            wali_user_id: (row.wali_user_id as string | null) ?? null,
            saldo_tabungan: Number(row.saldo_tabungan ?? 0),
            status_aktif: row.status_aktif as StatusAktifSantri,
            wali_username: waliRel?.username ?? null,
            wali_akun_nama: waliRel?.nama_lengkap ?? null,
            kode_verifikasi: (row.kode_verifikasi as string | null) ?? null,
            kode_verifikasi_dibuat_pada:
              (row.kode_verifikasi_dibuat_pada as string | null) ?? null,
            foto_santri_path: rawPath,
            foto_santri: signedFoto,
            created_at: String(row.created_at),
            updated_at: String(row.updated_at),
          };
        })
      );
    }

    async function fetchTunggakanRows(statusLunas = ''): Promise<TunggakanRow[]> {
      const client = requireSupabase();
      let query = client
        .from('data_tunggakan')
        .select(
          '*, santri:santri(nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali, status_aktif)'
        )
        .order('batas_pembayaran', { ascending: true })
        .order('id', { ascending: false });

      if (statusLunas) {
        query = query.eq('status_lunas', statusLunas);
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(`Gagal memuat data tunggakan: ${error.message}`);
      }

      return (data ?? []).map((row) => {
        const s = row.santri as
          | {
              nomor_induk: string;
              nama_santri: string;
              kelas: string;
              nama_wali?: string;
              no_wa_wali?: string;
              status_aktif?: StatusAktifSantri;
            }
          | null
          | undefined;
        return {
          id: Number(row.id),
          santri_id: Number(row.santri_id),
          jenis_tagihan: row.jenis_tagihan as JenisTagihan,
          keterangan: String(row.keterangan),
          nominal_tagihan: Number(row.nominal_tagihan),
          sisa_nominal: Number(row.sisa_nominal),
          batas_pembayaran: String(row.batas_pembayaran).slice(0, 10),
          status_lunas: row.status_lunas as TunggakanRow['status_lunas'],
          status_pengiriman:
            row.status_pengiriman as TunggakanRow['status_pengiriman'],
          terakhir_dikirim: row.terakhir_dikirim
            ? String(row.terakhir_dikirim).slice(0, 10)
            : null,
          nomor_induk: s?.nomor_induk ?? '-',
          nama_santri: s?.nama_santri ?? '-',
          kelas: s?.kelas ?? '-',
          nama_wali: s?.nama_wali,
          no_wa_wali: s?.no_wa_wali,
          status_aktif: s?.status_aktif,
        };
      });
    }

    async function fetchPembayaranRows(q = ''): Promise<PembayaranRow[]> {
      const client = requireSupabase();
      const { data, error } = await client
        .from('data_pembayaran')
        .select(
          '*, santri:santri(nomor_induk, nama_santri, kelas), petugas:profiles!data_pembayaran_dicatat_oleh_fkey(nama_lengkap)'
        )
        .order('tanggal_bayar', { ascending: false })
        .order('id', { ascending: false });

      if (error) {
        throw new Error(`Gagal memuat data pembayaran: ${error.message}`);
      }

      const term = q.trim().toLowerCase();
      return (data ?? [])
        .map((row) => {
          const s = row.santri as
            | { nomor_induk: string; nama_santri: string; kelas: string }
            | null
            | undefined;
          const p = row.petugas as
            | { nama_lengkap?: string }
            | null
            | undefined;
          return {
            id: Number(row.id),
            nomor_kuitansi: String(row.nomor_kuitansi),
            santri_id: Number(row.santri_id),
            tunggakan_id:
              row.tunggakan_id !== null && row.tunggakan_id !== undefined
                ? Number(row.tunggakan_id)
                : null,
            jenis_pembayaran: String(row.jenis_pembayaran),
            metode_pembayaran: row.metode_pembayaran as MetodePembayaran,
            nominal: Number(row.nominal),
            tanggal_bayar: String(row.tanggal_bayar).slice(0, 10),
            status_verifikasi: row.status_verifikasi as StatusVerifikasi,
            alasan_penolakan: (row.alasan_penolakan as string | null) ?? null,
            bukti_transfer: (row.bukti_transfer as string | null) ?? null,
            catatan_wali: (row.catatan_wali as string | null) ?? null,
            diverifikasi_oleh: (row.diverifikasi_oleh as string | null) ?? null,
            diverifikasi_pada: (row.diverifikasi_pada as string | null) ?? null,
            dicatat_oleh: String(row.dicatat_oleh),
            nama_petugas: p?.nama_lengkap ?? 'Staf Administrasi',
            nomor_induk: s?.nomor_induk ?? '-',
            nama_santri: s?.nama_santri ?? '-',
            kelas: s?.kelas ?? '-',
            created_at: String(row.created_at),
          };
        })
        .filter((row) => {
          if (!term) return true;
          return (
            row.nomor_induk.toLowerCase().includes(term) ||
            row.nama_santri.toLowerCase().includes(term) ||
            row.nomor_kuitansi.toLowerCase().includes(term) ||
            row.jenis_pembayaran.toLowerCase().includes(term)
          );
        });
    }

    return {
      user,
      accessToken,
      authReady,
      waliHasPin,
      refreshWaliPinStatus,
      markWaliPinConfigured,
      markWaliOnboardingComplete,
      pendingAdminSetup,
      setPendingAdminSetup,
      activeRoute,
      setActiveRoute,
      canGoBack,
      goBack,
      routeIntent,
      navigateWithIntent,
      clearRouteIntent,
      selectedWaliSantriId,
      setSelectedWaliSantriId,
      darkMode,
      toggleDarkMode,
      detailSantriId,
      openSantriDetail,
      closeSantriDetail,
      showAdminLoginNotif,
      dismissAdminLoginNotif,
      showWaliLoginNotif,
      dismissWaliLoginNotif,
      hydrateSupabaseSession,
      logout,

      async updateCurrentUserProfile(payload) {
        if (!user) {
          throw new Error('Sesi pengguna tidak ditemukan.');
        }

        const client = requireSupabase();
        const sanitizedNama = payload.nama_lengkap.trim();
        if (sanitizedNama.length < 2) {
          throw new Error('Nama lengkap minimal 2 karakter.');
        }

        const sanitizedEmail = payload.email?.trim() || null;
        if (
          sanitizedEmail &&
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sanitizedEmail)
        ) {
          throw new Error('Format alamat email tidak valid.');
        }

        const nextJabatan =
          user.role === 'admin'
            ? payload.jabatan?.trim() || user.jabatan || 'Staf Administrasi Pondok'
            : user.jabatan ?? 'Wali Santri';

        const oldStoragePath = user.foto_profil_path ?? null;
        let nextStoragePath = oldStoragePath;
        let nextSignedUrl = user.foto_profil ?? null;
        let newlyUploadedPath: string | null = null;

        if (payload.fotoFile) {
          const uploaded = await uploadAvatarToSupabase(payload.fotoFile, {
            entityType: 'user',
            entityId: user.id,
          });
          newlyUploadedPath = uploaded.storagePath;
          nextStoragePath = uploaded.storagePath;
          nextSignedUrl = uploaded.signedUrl;
        } else if (payload.foto_profil === null) {
          nextStoragePath = null;
          nextSignedUrl = null;
        }

        const updatePayload: Record<string, string | null> = {
          nama_lengkap: sanitizedNama,
          no_wa: payload.no_wa?.trim() || null,
          email: sanitizedEmail,
          foto_profil: nextStoragePath,
        };
        if (user.role === 'admin') {
          updatePayload.jabatan = nextJabatan;
        }

        const { data: updatedRow, error } = await client
          .from('profiles')
          .update(updatePayload)
          .eq('id', user.id)
          .select('*')
          .single();

        if (error || !updatedRow) {
          if (newlyUploadedPath) {
            await removeAvatarFromSupabase(newlyUploadedPath).catch(
              () => undefined
            );
          }
          throw new Error(
            error?.message ?? 'Gagal menyimpan perubahan profil ke database.'
          );
        }

        if (oldStoragePath && oldStoragePath !== nextStoragePath) {
          await removeAvatarFromSupabase(oldStoragePath).catch(
            () => undefined
          );
        }

        const resolvedSigned =
          nextSignedUrl ?? (await resolveAvatarUrl(updatedRow.foto_profil));
        const updatedUser: AuthUser = {
          id: updatedRow.id,
          nama_lengkap: updatedRow.nama_lengkap,
          username: updatedRow.username,
          email: updatedRow.email,
          no_wa: updatedRow.no_wa,
          role: updatedRow.role as DbUserRole,
          jabatan: updatedRow.jabatan,
          foto_profil_path: updatedRow.foto_profil,
          foto_profil: resolvedSigned,
          created_at: updatedRow.created_at,
        };

        setUser(updatedUser);
        return {
          user: updatedUser,
          persistedToServer: true,
        };
      },

      async updateCurrentUserPassword({ currentPassword, newPassword }) {
        if (!user) throw new Error('Sesi pengguna tidak ditemukan.');
        const client = requireSupabase();

        if (newPassword.length < 6) {
          throw new Error('Kata sandi baru minimal 6 karakter.');
        }

        // Verifikasi kata sandi saat ini bila email akun tersedia di sesi
        const { data: authUserRes } = await client.auth.getUser();
        const authEmail = authUserRes.user?.email ?? user.email;
        if (authEmail && currentPassword) {
          const { error: reauthErr } = await client.auth.signInWithPassword({
            email: authEmail,
            password: currentPassword,
          });
          if (reauthErr) {
            throw new Error('Kata sandi saat ini tidak sesuai.');
          }
        }

        const { error: updateErr } = await client.auth.updateUser({
          password: newPassword,
        });
        if (updateErr) {
          throw new Error(
            `Gagal memperbarui kata sandi: ${updateErr.message}`
          );
        }
      },

      async updateSantriPhoto(santriId, fotoSantri, fotoFile) {
        if (!user || user.role !== 'admin') {
          throw new Error(
            'Hanya Staf Administrasi yang dapat mengubah foto santri.'
          );
        }
        const client = requireSupabase();

        const { data: existingRow } = await client
          .from('santri')
          .select('foto_santri')
          .eq('id', santriId)
          .maybeSingle();

        const oldPath = (existingRow?.foto_santri as string | null) ?? null;
        let nextPath = oldPath;
        let newlyUploadedPath: string | null = null;

        if (fotoFile) {
          const uploaded = await uploadAvatarToSupabase(fotoFile, {
            entityType: 'santri',
            entityId: santriId,
          });
          newlyUploadedPath = uploaded.storagePath;
          nextPath = uploaded.storagePath;
        } else if (fotoSantri === null) {
          nextPath = null;
        }

        const { error } = await client
          .from('santri')
          .update({ foto_santri: nextPath })
          .eq('id', santriId);

        if (error) {
          if (newlyUploadedPath) {
            await removeAvatarFromSupabase(newlyUploadedPath).catch(
              () => undefined
            );
          }
          throw new Error(`Gagal menyimpan foto santri: ${error.message}`);
        }

        if (oldPath && oldPath !== nextPath) {
          await removeAvatarFromSupabase(oldPath).catch(() => undefined);
        }

        return { persistedToServer: true };
      },

      async getDashboard() {
        const [santriList, pembayaranList, tunggakanList] = await Promise.all([
          fetchSantriRows('', ''),
          fetchPembayaranRows(''),
          fetchTunggakanRows(''),
        ]);

        const totalSaldo = santriList.reduce(
          (sum, s) => sum + Number(s.saldo_tabungan),
          0
        );
        const pembayaranSah = pembayaranList.filter(
          (p) => p.status_verifikasi === 'sah'
        );
        const totalPembayaran = pembayaranSah.reduce(
          (sum, p) => sum + Number(p.nominal),
          0
        );
        const tunggakanAktif = tunggakanList.filter(
          (t) => t.status_lunas !== 'lunas' && Number(t.sisa_nominal) > 0
        );
        const lewatBatas = tunggakanAktif.filter((t) => isPastDueDate(t));

        return {
          stats: {
            total_santri: santriList.length,
            total_aktif: santriList.filter((s) => s.status_aktif === 'aktif')
              .length,
            total_saldo_tabungan: totalSaldo,
            total_transaksi_pembayaran: pembayaranSah.length,
            total_pembayaran_sah: totalPembayaran,
            jumlah_tunggakan_aktif: tunggakanAktif.length,
            jumlah_lewat_batas: lewatBatas.length,
            total_sisa_tunggakan: tunggakanAktif.reduce(
              (sum, t) => sum + Number(t.sisa_nominal),
              0
            ),
          },
          tunggakanTerbaru: tunggakanAktif.slice(0, 6),
          pembayaranTerbaru: pembayaranList.slice(0, 6),
        };
      },

      listSantri: fetchSantriRows,

      async createSantri(payload) {
        const client = requireSupabase();
        const { data: inserted, error } = await client
          .from('santri')
          .insert({
            nomor_induk: payload.nomor_induk.trim(),
            nama_santri: payload.nama_santri.trim(),
            kelas: payload.kelas.trim(),
            nama_wali: payload.nama_wali.trim(),
            no_wa_wali: payload.no_wa_wali.trim(),
            wali_user_id: payload.wali_user_id || null,
            status_aktif: payload.status_aktif ?? 'aktif',
          })
          .select('*, wali:profiles(username, nama_lengkap)')
          .single();

        if (error || !inserted) {
          if (error?.code === '23505') {
            throw new Error(
              `Nomor Induk ${payload.nomor_induk} sudah terdaftar pada santri lain.`
            );
          }
          throw new Error(
            error?.message ?? 'Gagal menyimpan data santri baru.'
          );
        }

        let storedPath: string | null = null;
        let signedFoto: string | null = null;

        if (payload.fotoFile) {
          const uploaded = await uploadAvatarToSupabase(payload.fotoFile, {
            entityType: 'santri',
            entityId: Number(inserted.id),
          });
          storedPath = uploaded.storagePath;
          signedFoto = uploaded.signedUrl;
          await client
            .from('santri')
            .update({ foto_santri: storedPath })
            .eq('id', inserted.id);
        }

        const waliRel = inserted.wali as
          | { username?: string | null; nama_lengkap?: string | null }
          | null
          | undefined;

        return {
          id: Number(inserted.id),
          nomor_induk: String(inserted.nomor_induk),
          nama_santri: String(inserted.nama_santri),
          kelas: String(inserted.kelas),
          nama_wali: String(inserted.nama_wali),
          no_wa_wali: String(inserted.no_wa_wali),
          wali_user_id: (inserted.wali_user_id as string | null) ?? null,
          saldo_tabungan: Number(inserted.saldo_tabungan ?? 0),
          status_aktif: inserted.status_aktif as StatusAktifSantri,
          wali_username: waliRel?.username ?? null,
          wali_akun_nama: waliRel?.nama_lengkap ?? null,
          foto_santri_path: storedPath,
          foto_santri: signedFoto,
          created_at: String(inserted.created_at),
          updated_at: String(inserted.updated_at),
        };
      },

      async updateSantri(id, payload) {
        const client = requireSupabase();
        const { data: existingRow } = await client
          .from('santri')
          .select('foto_santri')
          .eq('id', id)
          .maybeSingle();

        const oldPath = (existingRow?.foto_santri as string | null) ?? null;
        let nextPath = oldPath;
        let nextSignedUrl: string | null | undefined;
        let newlyUploadedPath: string | null = null;

        if (payload.fotoFile) {
          const uploaded = await uploadAvatarToSupabase(payload.fotoFile, {
            entityType: 'santri',
            entityId: id,
          });
          newlyUploadedPath = uploaded.storagePath;
          nextPath = uploaded.storagePath;
          nextSignedUrl = uploaded.signedUrl;
        } else if (payload.foto_santri === null) {
          nextPath = null;
          nextSignedUrl = null;
        }

        const { data: updated, error } = await client
          .from('santri')
          .update({
            nomor_induk: payload.nomor_induk.trim(),
            nama_santri: payload.nama_santri.trim(),
            kelas: payload.kelas.trim(),
            nama_wali: payload.nama_wali.trim(),
            no_wa_wali: payload.no_wa_wali.trim(),
            wali_user_id: payload.wali_user_id || null,
            status_aktif: payload.status_aktif ?? 'aktif',
            foto_santri: nextPath,
          })
          .eq('id', id)
          .select('*, wali:profiles(username, nama_lengkap)')
          .single();

        if (error || !updated) {
          if (newlyUploadedPath) {
            await removeAvatarFromSupabase(newlyUploadedPath).catch(
              () => undefined
            );
          }
          if (error?.code === '23505') {
            throw new Error(
              `Nomor Induk ${payload.nomor_induk} sudah digunakan santri lain.`
            );
          }
          throw new Error(error?.message ?? 'Gagal memperbarui data santri.');
        }

        if (oldPath && oldPath !== nextPath) {
          await removeAvatarFromSupabase(oldPath).catch(() => undefined);
        }

        const waliRel = updated.wali as
          | { username?: string | null; nama_lengkap?: string | null }
          | null
          | undefined;

        const resolvedFoto =
          nextSignedUrl !== undefined
            ? nextSignedUrl
            : await resolveAvatarUrl((updated.foto_santri as string | null) ?? null);

        return {
          id: Number(updated.id),
          nomor_induk: String(updated.nomor_induk),
          nama_santri: String(updated.nama_santri),
          kelas: String(updated.kelas),
          nama_wali: String(updated.nama_wali),
          no_wa_wali: String(updated.no_wa_wali),
          wali_user_id: (updated.wali_user_id as string | null) ?? null,
          saldo_tabungan: Number(updated.saldo_tabungan ?? 0),
          status_aktif: updated.status_aktif as StatusAktifSantri,
          wali_username: waliRel?.username ?? null,
          wali_akun_nama: waliRel?.nama_lengkap ?? null,
          foto_santri_path: (updated.foto_santri as string | null) ?? null,
          foto_santri: resolvedFoto,
          created_at: String(updated.created_at),
          updated_at: String(updated.updated_at),
        };
      },

      async updateSantriStatus(id, status) {
        const client = requireSupabase();
        const { error } = await client
          .from('santri')
          .update({ status_aktif: status })
          .eq('id', id);

        if (error) {
          throw new Error(`Gagal mengubah status santri: ${error.message}`);
        }
      },

      async listUsers() {
        const client = requireSupabase();
        const { data, error } = await client
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) {
          throw new Error(`Gagal memuat daftar pengguna: ${error.message}`);
        }

        return Promise.all(
          (data ?? []).map(async (row) => {
            const mapped = await mapProfileToAuthUser(row as RawProfileRow);
            return {
              ...mapped,
              created_at: String(row.created_at),
            };
          })
        );
      },

      async createUser(payload) {
        const client = requireSupabase();
        const { data: sessionRes } = await client.auth.getSession();
        const token = sessionRes.session?.access_token;
        if (!token) {
          throw new Error('Sesi autentikasi tidak aktif. Silakan login ulang.');
        }

        const res = await supabaseServerApi.createUser(token, payload);
        return res.user;
      },

      listTunggakan: fetchTunggakanRows,

      async createTunggakan(payload) {
        const client = requireSupabase();
        const { data: inserted, error } = await client
          .from('data_tunggakan')
          .insert({
            santri_id: payload.santri_id,
            jenis_tagihan: payload.jenis_tagihan,
            keterangan: payload.keterangan.trim(),
            nominal_tagihan: payload.nominal_tagihan,
            sisa_nominal: payload.nominal_tagihan,
            batas_pembayaran: payload.batas_pembayaran,
            status_lunas: 'belum_lunas',
            status_pengiriman: 'belum_dikirim',
          })
          .select(
            '*, santri:santri(nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali, status_aktif)'
          )
          .single();

        if (error || !inserted) {
          throw new Error(error?.message ?? 'Gagal membuat tagihan baru.');
        }

        const s = inserted.santri as
          | {
              nomor_induk: string;
              nama_santri: string;
              kelas: string;
              nama_wali?: string;
              no_wa_wali?: string;
              status_aktif?: StatusAktifSantri;
            }
          | null
          | undefined;

        void refreshNotifications({ silent: true });

        return {
          id: Number(inserted.id),
          santri_id: Number(inserted.santri_id),
          jenis_tagihan: inserted.jenis_tagihan as JenisTagihan,
          keterangan: String(inserted.keterangan),
          nominal_tagihan: Number(inserted.nominal_tagihan),
          sisa_nominal: Number(inserted.sisa_nominal),
          batas_pembayaran: String(inserted.batas_pembayaran).slice(0, 10),
          status_lunas: inserted.status_lunas as TunggakanRow['status_lunas'],
          status_pengiriman:
            inserted.status_pengiriman as TunggakanRow['status_pengiriman'],
          terakhir_dikirim: null,
          nomor_induk: s?.nomor_induk ?? '-',
          nama_santri: s?.nama_santri ?? '-',
          kelas: s?.kelas ?? '-',
          nama_wali: s?.nama_wali,
          no_wa_wali: s?.no_wa_wali,
          status_aktif: s?.status_aktif,
        };
      },

      async kirimTunggakan(payload) {
        const client = requireSupabase();
        const uniqueIds = Array.from(new Set(payload.tunggakan_ids)).filter(
          (id) => Number.isFinite(id) && id > 0
        );
        if (uniqueIds.length === 0) {
          return { terkirim: 0, gagal: 0, totalDiproses: 0 };
        }

        const { data: targetBills, error: fetchErr } = await client
          .from('data_tunggakan')
          .select('id, status_lunas, santri:santri(no_wa_wali)')
          .in('id', uniqueIds);

        if (fetchErr) {
          throw new Error(fetchErr.message);
        }

        const validIds: number[] = [];
        let invalidCount = 0;
        for (const row of targetBills ?? []) {
          if (row.status_lunas === 'lunas') continue;
          const s = row.santri as
            | { no_wa_wali?: string | null }
            | null
            | undefined;
          if (validateTunggakanWhatsAppNumber(s?.no_wa_wali).ok) {
            validIds.push(Number(row.id));
          } else {
            invalidCount += 1;
          }
        }

        if (validIds.length === 0) {
          return {
            terkirim: 0,
            gagal: invalidCount,
            totalDiproses: invalidCount,
          };
        }

        const { data, error } = await client.rpc('kirim_pengingat_tunggakan', {
          p_tunggakan_ids: validIds,
          p_tipe_pesan: payload.tipe_pesan,
        });

        if (error) {
          throw new Error(error.message);
        }

        const result = (data ?? {}) as {
          terkirim?: number;
          gagal?: number;
          total_diproses?: number;
        };

        void refreshNotifications({ silent: true });

        const terkirim = Number(result.terkirim ?? 0);
        const gagal = Number(result.gagal ?? 0) + invalidCount;
        return {
          terkirim,
          gagal,
          totalDiproses: terkirim + gagal,
        };
      },

      async listTunggakanLogs() {
        const client = requireSupabase();
        const { data, error } = await client
          .from('log_pengiriman_tunggakan')
          .select(
            '*, santri:santri(nomor_induk, nama_santri, kelas), tunggakan:data_tunggakan(jenis_tagihan)'
          )
          .order('dikirim_pada', { ascending: false })
          .order('id', { ascending: false });

        if (error) {
          throw new Error(
            `Gagal memuat log pengiriman tunggakan: ${error.message}`
          );
        }

        return (data ?? []).map((row) => {
          const s = row.santri as
            | { nomor_induk?: string; nama_santri?: string; kelas?: string }
            | null
            | undefined;
          const t = row.tunggakan as
            | { jenis_tagihan?: string }
            | null
            | undefined;
          return {
            id: Number(row.id),
            tunggakan_id: Number(row.tunggakan_id),
            santri_id: Number(row.santri_id),
            no_wa_tujuan: String(row.no_wa_tujuan),
            tipe_pesan: row.tipe_pesan as LogPengirimanRow['tipe_pesan'],
            isi_pesan: String(row.isi_pesan),
            status_kirim: row.status_kirim as LogPengirimanRow['status_kirim'],
            delivery_status: (row.delivery_status ??
              (row.status_kirim === 'gagal'
                ? 'failed'
                : 'legacy')) as LogPengirimanRow['delivery_status'],
            meta_message_id:
              typeof row.meta_message_id === 'string'
                ? row.meta_message_id
                : null,
            template_name:
              typeof row.template_name === 'string' ? row.template_name : null,
            batch_id:
              typeof row.batch_id === 'string' ? row.batch_id : null,
            sent_at: typeof row.sent_at === 'string' ? row.sent_at : null,
            delivered_at:
              typeof row.delivered_at === 'string' ? row.delivered_at : null,
            read_at: typeof row.read_at === 'string' ? row.read_at : null,
            failed_at: typeof row.failed_at === 'string' ? row.failed_at : null,
            catatan_error: (row.catatan_error as string | null) ?? null,
            dikirim_pada: String(row.dikirim_pada).slice(0, 10),
            nomor_induk: s?.nomor_induk ?? '-',
            nama_santri: s?.nama_santri ?? '-',
            kelas: s?.kelas ?? '-',
            jenis_tagihan: t?.jenis_tagihan ?? '-',
          };
        });
      },

      listPembayaran: fetchPembayaranRows,

      async createPembayaran(payload) {
        const client = requireSupabase();
        if (payload.tunggakan_id) {
          const { data: tagRow } = await client
            .from('data_tunggakan')
            .select('sisa_nominal, status_lunas')
            .eq('id', payload.tunggakan_id)
            .maybeSingle();
          if (tagRow) {
            const check = validatePaymentNominalAgainstRemaining({
              nominal: payload.nominal,
              sisaNominal: Number(tagRow.sisa_nominal ?? 0),
            });
            if (!check.ok) {
              throw new Error(check.error);
            }
          }
        }
        const { data, error } = await client.rpc('record_pembayaran', {
          p_santri_id: payload.santri_id,
          p_tunggakan_id: payload.tunggakan_id ?? null,
          p_jenis_pembayaran: payload.jenis_pembayaran,
          p_metode_pembayaran: payload.metode_pembayaran,
          p_nominal: payload.nominal,
          p_tanggal_bayar: payload.tanggal_bayar,
          p_status_verifikasi: payload.status_verifikasi ?? 'sah',
          p_alasan_penolakan: payload.alasan_penolakan ?? null,
        });

        if (error || !data) {
          throw new Error(
            error?.message ?? 'Gagal mencatat pembayaran ke PostgreSQL.'
          );
        }

        void refreshNotifications({ silent: true });
        return data as PembayaranRow;
      },

      async getPaymentSettings() {
        const client = requireSupabase();
        const { data: sessionRes } = await client.auth.getSession();
        const token = sessionRes.session?.access_token;
        if (!token) {
          throw new Error('Sesi autentikasi tidak aktif. Silakan login ulang.');
        }
        return supabaseServerApi.getPaymentSettings(token);
      },

      async updatePaymentSettings(payload) {
        const client = requireSupabase();
        const { data: sessionRes } = await client.auth.getSession();
        const token = sessionRes.session?.access_token;
        if (!token) {
          throw new Error('Sesi autentikasi Admin tidak aktif.');
        }
        return supabaseServerApi.updatePaymentSettings(token, payload);
      },

      async submitWaliPembayaran(payload) {
        const client = requireSupabase();
        const { data: sessionRes } = await client.auth.getSession();
        const token = sessionRes.session?.access_token;
        if (!token) {
          throw new Error('Sesi autentikasi Wali tidak aktif. Silakan login ulang.');
        }

        let proof:
          | { fileBase64: string; fileName: string; mimeType: string }
          | null = null;
        if (payload.proofFile) {
          const file = payload.proofFile;
          if (file.size > 5 * 1024 * 1024) {
            throw new Error('Ukuran file bukti transfer maksimal 5 MB.');
          }
          const fileBase64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ''));
            reader.onerror = () =>
              reject(new Error('Gagal membaca file bukti transfer.'));
            reader.readAsDataURL(file);
          });
          proof = {
            fileBase64,
            fileName: file.name,
            mimeType: file.type,
          };
        }

        const created = await supabaseServerApi.submitWaliPembayaran(token, {
          santri_id: payload.santri_id,
          tunggakan_id: payload.tunggakan_id,
          metode_pembayaran: payload.metode_pembayaran,
          nominal: payload.nominal,
          tanggal_bayar: payload.tanggal_bayar,
          catatan_wali: payload.catatan_wali,
          proof,
        });
        void refreshNotifications({ silent: true });
        return created;
      },

      async verifyPembayaran(pembayaranId, payload) {
        const client = requireSupabase();
        const { data: sessionRes } = await client.auth.getSession();
        const token = sessionRes.session?.access_token;
        if (!token) {
          throw new Error('Sesi autentikasi Admin tidak aktif.');
        }
        const verified = await supabaseServerApi.verifyPembayaran(
          token,
          pembayaranId,
          payload
        );
        void refreshNotifications({ silent: true });
        return verified;
      },

      async getPembayaranProofUrl(pembayaranId) {
        const client = requireSupabase();
        const { data: sessionRes } = await client.auth.getSession();
        const token = sessionRes.session?.access_token;
        if (!token) {
          throw new Error('Sesi autentikasi tidak aktif.');
        }
        const res = await supabaseServerApi.getPembayaranProofUrl(
          token,
          pembayaranId
        );
        return res.signedUrl;
      },

      async listTabungan(q = '') {
        const client = requireSupabase();
        const [santriRows, txRes] = await Promise.all([
          fetchSantriRows(q, ''),
          client
            .from('data_tabungan')
            .select('santri_id, jenis_transaksi, nominal, tanggal_transaksi, id')
            .order('tanggal_transaksi', { ascending: false })
            .order('id', { ascending: false }),
        ]);

        if (txRes.error) {
          throw new Error(`Gagal memuat data tabungan: ${txRes.error.message}`);
        }

        const ledgerMap = new Map<
          number,
          { saldo: number; latestDate: string | null }
        >();

        for (const tx of txRes.data ?? []) {
          const sid = Number(tx.santri_id);
          const current = ledgerMap.get(sid) ?? { saldo: 0, latestDate: null };
          const amount = Number(tx.nominal ?? 0);
          current.saldo +=
            tx.jenis_transaksi === 'setoran' ? amount : -amount;
          if (!current.latestDate) {
            current.latestDate = String(tx.tanggal_transaksi).slice(0, 10);
          }
          ledgerMap.set(sid, current);
        }

        return santriRows.map((s) => {
          const ledger = ledgerMap.get(s.id);
          return {
            id: s.id,
            nomor_induk: s.nomor_induk,
            nama_santri: s.nama_santri,
            kelas: s.kelas,
            status_aktif: s.status_aktif,
            saldo_ledger: ledger?.saldo ?? s.saldo_tabungan,
            saldo_cache: s.saldo_tabungan,
            terakhir_transaksi: ledger?.latestDate ?? null,
          };
        });
      },

      async listAllTabunganTx(limit = 300) {
        const client = requireSupabase();
        const { data, error } = await client
          .from('data_tabungan')
          .select(
            '*, santri:santri(nomor_induk, nama_santri, kelas), petugas:profiles(nama_lengkap)'
          )
          .order('tanggal_transaksi', { ascending: false })
          .order('id', { ascending: false })
          .limit(limit);

        if (error) {
          throw new Error(
            `Gagal memuat mutasi tabungan: ${error.message}`
          );
        }

        return (data ?? []).map((row) => {
          const s = row.santri as
            | { nomor_induk?: string; nama_santri?: string; kelas?: string }
            | null
            | undefined;
          const p = row.petugas as
            | { nama_lengkap?: string }
            | null
            | undefined;
          return {
            id: Number(row.id),
            santri_id: Number(row.santri_id),
            jenis_transaksi: row.jenis_transaksi as JenisTransaksiTabungan,
            nominal: Number(row.nominal),
            saldo_sebelumnya: Number(row.saldo_sebelumnya),
            saldo_baru: Number(row.saldo_baru),
            tanggal_transaksi: String(row.tanggal_transaksi).slice(0, 10),
            keterangan: (row.keterangan as string | null) ?? null,
            dicatat_oleh: String(row.dicatat_oleh),
            nama_petugas: p?.nama_lengkap ?? 'Staf Administrasi',
            nomor_induk: s?.nomor_induk,
            nama_santri: s?.nama_santri,
            kelas: s?.kelas,
          };
        });
      },

      async getTabunganRiwayat(santriId) {
        const client = requireSupabase();
        const { data, error } = await client
          .from('data_tabungan')
          .select(
            '*, santri:santri(nomor_induk, nama_santri, kelas), petugas:profiles(nama_lengkap)'
          )
          .eq('santri_id', santriId)
          .order('tanggal_transaksi', { ascending: false })
          .order('id', { ascending: false });

        if (error) {
          throw new Error(
            `Gagal memuat riwayat tabungan santri: ${error.message}`
          );
        }

        return (data ?? []).map((row) => {
          const s = row.santri as
            | { nomor_induk?: string; nama_santri?: string; kelas?: string }
            | null
            | undefined;
          const p = row.petugas as
            | { nama_lengkap?: string }
            | null
            | undefined;
          return {
            id: Number(row.id),
            santri_id: Number(row.santri_id),
            jenis_transaksi: row.jenis_transaksi as JenisTransaksiTabungan,
            nominal: Number(row.nominal),
            saldo_sebelumnya: Number(row.saldo_sebelumnya),
            saldo_baru: Number(row.saldo_baru),
            tanggal_transaksi: String(row.tanggal_transaksi).slice(0, 10),
            keterangan: (row.keterangan as string | null) ?? null,
            dicatat_oleh: String(row.dicatat_oleh),
            nama_petugas: p?.nama_lengkap ?? 'Staf Administrasi',
            nomor_induk: s?.nomor_induk,
            nama_santri: s?.nama_santri,
            kelas: s?.kelas,
          };
        });
      },

      async createTabunganTransaksi(payload) {
        const client = requireSupabase();
        const { data, error } = await client.rpc('record_tabungan_transaksi', {
          p_santri_id: payload.santri_id,
          p_jenis_transaksi: payload.jenis_transaksi,
          p_nominal: payload.nominal,
          p_keterangan: payload.keterangan ?? null,
        });

        if (error || !data) {
          throw new Error(
            error?.message ?? 'Gagal mencatat mutasi tabungan ke PostgreSQL.'
          );
        }

        const parsed = data as {
          transaksi: TabunganTxRow;
          saldo_baru: number;
        };
        void refreshNotifications({ silent: true });
        return {
          transaksi: parsed.transaksi,
          saldo_baru: Number(parsed.saldo_baru),
        };
      },

      async getWaliAnak() {
        if (!user) return [];
        const client = requireSupabase();
        const { data, error } = await client
          .from('santri')
          .select('*')
          .eq('wali_user_id', user.id)
          .order('id', { ascending: true });

        if (error) {
          throw new Error(`Gagal memuat profil anak: ${error.message}`);
        }

        const childIds = (data ?? []).map((r) => Number(r.id));
        const latestTxMap = new Map<number, string>();
        if (childIds.length > 0) {
          const { data: txData } = await client
            .from('data_tabungan')
            .select('santri_id, tanggal_transaksi')
            .in('santri_id', childIds)
            .order('tanggal_transaksi', { ascending: false })
            .order('id', { ascending: false });

          for (const tx of txData ?? []) {
            const sid = Number(tx.santri_id);
            if (!latestTxMap.has(sid)) {
              latestTxMap.set(sid, String(tx.tanggal_transaksi).slice(0, 10));
            }
          }
        }

        return Promise.all(
          (data ?? []).map(async (s) => {
            const rawPath = (s.foto_santri as string | null) ?? null;
            const signedFoto = await resolveAvatarUrl(rawPath);
            return {
              id: Number(s.id),
              nomor_induk: String(s.nomor_induk),
              nama_santri: String(s.nama_santri),
              kelas: String(s.kelas),
              nama_wali: String(s.nama_wali),
              no_wa_wali: String(s.no_wa_wali),
              status_aktif: s.status_aktif as StatusAktifSantri,
              saldo_tabungan: Number(s.saldo_tabungan ?? 0),
              terakhir_tabungan: latestTxMap.get(Number(s.id)) ?? null,
              foto_santri_path: rawPath,
              foto_santri: signedFoto,
            };
          })
        );
      },

      async getWaliTunggakan() {
        return fetchTunggakanRows('');
      },

      async getWaliTabungan() {
        const client = requireSupabase();
        const { data, error } = await client
          .from('data_tabungan')
          .select(
            '*, santri:santri(nomor_induk, nama_santri, kelas), petugas:profiles(nama_lengkap)'
          )
          .order('tanggal_transaksi', { ascending: false })
          .order('id', { ascending: false });

        if (error) {
          throw new Error(`Gagal memuat mutasi tabungan anak: ${error.message}`);
        }

        return (data ?? []).map((row) => {
          const s = row.santri as
            | { nomor_induk?: string; nama_santri?: string; kelas?: string }
            | null
            | undefined;
          const p = row.petugas as
            | { nama_lengkap?: string }
            | null
            | undefined;
          return {
            id: Number(row.id),
            santri_id: Number(row.santri_id),
            jenis_transaksi: row.jenis_transaksi as JenisTransaksiTabungan,
            nominal: Number(row.nominal),
            saldo_sebelumnya: Number(row.saldo_sebelumnya),
            saldo_baru: Number(row.saldo_baru),
            tanggal_transaksi: String(row.tanggal_transaksi).slice(0, 10),
            keterangan: (row.keterangan as string | null) ?? null,
            dicatat_oleh: String(row.dicatat_oleh),
            nama_petugas: p?.nama_lengkap ?? 'Staf Administrasi',
            nomor_induk: s?.nomor_induk,
            nama_santri: s?.nama_santri,
            kelas: s?.kelas,
          };
        });
      },

      async getWaliPembayaran() {
        return fetchPembayaranRows('');
      },

      pengumumanList,
      refreshPengumuman: loadPengumumanFromSupabase,

      async createPengumuman(payload) {
        const client = requireSupabase();
        const { data, error } = await client
          .from('pengumuman')
          .insert({
            tanggal: payload.tanggal,
            judul: payload.judul.trim(),
            isi: payload.isi.trim(),
            kategori: payload.kategori,
            created_by: user?.id ?? null,
          })
          .select('id, tanggal, judul, isi, kategori, created_at')
          .single();

        if (error || !data) {
          throw new Error(
            error?.message ?? 'Gagal menyimpan pengumuman ke database.'
          );
        }

        const created: PengumumanPondok = {
          id: String(data.id),
          tanggal: String(data.tanggal).slice(0, 10),
          judul: String(data.judul),
          isi: String(data.isi),
          kategori: data.kategori as PengumumanPondok['kategori'],
          created_at:
            typeof data.created_at === 'string' ? data.created_at : undefined,
        };
        setPengumumanList((prev) => [created, ...prev]);
        void refreshNotifications({ silent: true });
        return created;
      },

      async updatePengumuman(id, payload) {
        const client = requireSupabase();
        const numericId = Number(id);
        const { data, error } = await client
          .from('pengumuman')
          .update({
            tanggal: payload.tanggal,
            judul: payload.judul.trim(),
            isi: payload.isi.trim(),
            kategori: payload.kategori,
          })
          .eq('id', numericId)
          .select('id, tanggal, judul, isi, kategori, created_at')
          .single();

        if (error || !data) {
          throw new Error(error?.message ?? 'Gagal memperbarui pengumuman.');
        }

        const updated: PengumumanPondok = {
          id: String(data.id),
          tanggal: String(data.tanggal).slice(0, 10),
          judul: String(data.judul),
          isi: String(data.isi),
          kategori: data.kategori as PengumumanPondok['kategori'],
          created_at:
            typeof data.created_at === 'string' ? data.created_at : undefined,
        };
        setPengumumanList((prev) =>
          prev.map((item) => (item.id === id ? updated : item))
        );
        void refreshNotifications({ silent: true });
      },

      async deletePengumuman(id) {
        const client = requireSupabase();
        const { error } = await client
          .from('pengumuman')
          .delete()
          .eq('id', Number(id));

        if (error) {
          throw new Error(`Gagal menghapus pengumuman: ${error.message}`);
        }

        setPengumumanList((prev) => prev.filter((item) => item.id !== id));
        void refreshNotifications({ silent: true });
      },

      notifications,
      readNotificationIds,
      unreadNotificationCount,
      notificationsLoading,
      notificationsError,
      refreshNotifications,
      markNotificationsRead,
      markAllNotificationsRead,
    };
  }, [
    user,
    accessToken,
    authReady,
    waliHasPin,
    refreshWaliPinStatus,
    markWaliPinConfigured,
    markWaliOnboardingComplete,
    pendingAdminSetup,
    activeRoute,
    setActiveRoute,
    canGoBack,
    goBack,
    routeIntent,
    selectedWaliSantriId,
    darkMode,
    detailSantriId,
    showAdminLoginNotif,
    showWaliLoginNotif,
    toggleDarkMode,
    openSantriDetail,
    closeSantriDetail,
    dismissAdminLoginNotif,
    dismissWaliLoginNotif,
    navigateWithIntent,
    clearRouteIntent,
    hydrateSupabaseSession,
    logout,
    pengumumanList,
    loadPengumumanFromSupabase,
    notifications,
    readNotificationIds,
    unreadNotificationCount,
    notificationsLoading,
    notificationsError,
    refreshNotifications,
    markNotificationsRead,
    markAllNotificationsRead,
  ]);

  return (
    <SipondokDataContext.Provider value={value}>
      {children}
    </SipondokDataContext.Provider>
  );
}

export function useSipondokData() {
  const ctx = useContext(SipondokDataContext);
  if (!ctx) {
    throw new Error(
      'useSipondokData harus digunakan di dalam SipondokDataProvider'
    );
  }
  return ctx;
}
