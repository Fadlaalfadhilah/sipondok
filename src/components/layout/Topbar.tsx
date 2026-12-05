import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  ChevronDown,
  Compass,
  LogOut,
  Megaphone,
  Moon,
  Plus,
  Search,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  AppRoute,
  AuthUser,
  SantriRow,
  TunggakanRow,
} from '../../types/sipondok';
import {
  formatRupiah,
  formatTanggalIndonesia,
  isPastDueDate,
  isValidWhatsAppContact,
} from '../../utils/sipondokLogic';
import { Button } from '../ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '../ui/command';
import { Separator } from '../ui/separator';
import { SidebarTrigger } from '../ui/sidebar';
import { SipondokLogo } from '../ui/SipondokLogo';
import { UserAvatar } from '../ui/UserAvatar';

interface TopbarProps {
  user: AuthUser;
  activeRoute: AppRoute;
  onQuickPay: () => void;
}

const ROUTE_TITLES: Record<
  AppRoute,
  { section: string; title: string; shortTitle: string; keywords?: string }
> = {
  dashboard: {
    section: 'Administrasi Pondok',
    title: 'Dashboard Utama',
    shortTitle: 'Dashboard',
    keywords: 'beranda ringkasan statistik grafik',
  },
  santri: {
    section: 'Administrasi Pondok',
    title: 'Data Santri',
    shortTitle: 'Data Santri',
    keywords: 'nis kelas profil santri baru',
  },
  'wali-list': {
    section: 'Administrasi Pondok',
    title: 'Direktori Wali Santri',
    shortTitle: 'Wali Santri',
    keywords: 'orang tua tautan kode verifikasi',
  },
  tunggakan: {
    section: 'Administrasi Pondok',
    title: 'Tunggakan & Pengingat',
    shortTitle: 'Tunggakan',
    keywords: 'tagihan jatuh tempo whatsapp reminder',
  },
  pembayaran: {
    section: 'Administrasi Pondok',
    title: 'Pencatatan Pembayaran',
    shortTitle: 'Pembayaran',
    keywords: 'kuitansi tunai virtual account bsi',
  },
  tabungan: {
    section: 'Administrasi Pondok',
    title: 'Tabungan Santri',
    shortTitle: 'Tabungan',
    keywords: 'uang saku setoran penarikan saldo',
  },
  laporan: {
    section: 'Administrasi Pondok',
    title: 'Laporan Keuangan',
    shortTitle: 'Laporan',
    keywords: 'csv cetak rekap grafik bulanan',
  },
  riwayat: {
    section: 'Administrasi Pondok',
    title: 'Riwayat Transaksi',
    shortTitle: 'Riwayat',
    keywords: 'log pembayaran mutasi',
  },
  pengumuman: {
    section: 'Administrasi Pondok',
    title: 'Pengumuman Pesantren',
    shortTitle: 'Pengumuman',
    keywords: 'informasi kegiatan berita',
  },
  'tentang-pondok': {
    section: 'Profil Lembaga',
    title: 'Tentang Pondok Pesantren',
    shortTitle: 'Tentang Pondok',
    keywords: 'dewan guru pimpinan asrama',
  },
  pengguna: {
    section: 'Administrasi Pondok',
    title: 'Manajemen Pengguna',
    shortTitle: 'Pengguna',
    keywords: 'akun admin wali staf',
  },
  profil: {
    section: 'Akun Pengguna',
    title: 'Profil Admin',
    shortTitle: 'Profil Saya',
    keywords: 'password sandi foto wa',
  },
  'pengaturan-supabase': {
    section: 'Sistem & Konfigurasi',
    title: 'Status & Koneksi Supabase',
    shortTitle: 'Status Supabase',
    keywords: 'database diagnostik auth storage',
  },
  'panduan-supabase': {
    section: 'Sistem & Konfigurasi',
    title: 'Panduan Setup Supabase',
    shortTitle: 'Panduan Supabase',
    keywords: 'instalasi sql konfigurasi',
  },
  'rencana-apsi': {
    section: 'Dokumentasi APSI',
    title: 'Analisis & Rencana Sistem',
    shortTitle: 'Rencana APSI',
    keywords: 'arsitektur spesifikasi sistem',
  },
  'wali-dashboard': {
    section: 'Portal Wali Santri',
    title: 'Folio Administrasi Putra',
    shortTitle: 'Beranda Wali',
    keywords: 'anak profil tagihan tabungan',
  },
  'wali-tunggakan': {
    section: 'Portal Wali Santri',
    title: 'Rincian Tunggakan Anak',
    shortTitle: 'Tagihan Anak',
    keywords: 'bayar virtual account bsi tagihan',
  },
  'wali-tabungan': {
    section: 'Portal Wali Santri',
    title: 'Saldo & Riwayat Tabungan',
    shortTitle: 'Tabungan Anak',
    keywords: 'uang saku mutasi setoran penarikan',
  },
  'wali-tentang-pondok': {
    section: 'Portal Wali Santri',
    title: 'Tentang Pondok Pesantren',
    shortTitle: 'Tentang Pondok',
    keywords: 'pimpinan dewan guru lingkungan',
  },
  'wali-profil': {
    section: 'Portal Wali Santri',
    title: 'Profil Wali Santri',
    shortTitle: 'Profil Saya',
    keywords: 'password akun foto wa',
  },
};

const ADMIN_SEARCH_ROUTES: AppRoute[] = [
  'dashboard',
  'santri',
  'wali-list',
  'pembayaran',
  'tunggakan',
  'tabungan',
  'laporan',
  'riwayat',
  'pengumuman',
  'tentang-pondok',
  'pengguna',
  'profil',
  'pengaturan-supabase',
  'panduan-supabase',
  'rencana-apsi',
];

const WALI_SEARCH_ROUTES: AppRoute[] = [
  'wali-dashboard',
  'wali-tunggakan',
  'wali-tabungan',
  'wali-tentang-pondok',
  'wali-profil',
];

export function Topbar({ user, activeRoute, onQuickPay }: TopbarProps) {
  const {
    darkMode,
    toggleDarkMode,
    listSantri,
    listTunggakan,
    pengumumanList,
    openSantriDetail,
    setActiveRoute,
    navigateWithIntent,
    logout,
  } = useSipondokData();

  const shouldReduceMotion = useReducedMotion();
  const meta = ROUTE_TITLES[activeRoute];
  const isAdmin = user.role === 'admin';

  // Live Indonesian Date & Time
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const liveDateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(now),
    [now]
  );

  const liveTimeLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(now),
    [now]
  );

  // Command Search Palette (Cross-menu + Santri via cmdk)
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<SantriRow[]>([]);
  const [searchingSantri, setSearchingSantri] = useState(false);

  // Notifications & Profile popovers
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifRead, setNotifRead] = useState(false);
  const [alerts, setAlerts] = useState<TunggakanRow[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((v) => !v);
        setNotifOpen(false);
        setProfileOpen(false);
      }
      if (e.key === 'Escape') {
        setSearchModalOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!searchModalOpen) {
      setSearchTerm('');
      setSearchResults([]);
    }
  }, [searchModalOpen]);

  useEffect(() => {
    let active = true;
    async function loadNotifs() {
      try {
        const list = await listTunggakan();
        if (!active) return;
        const important = isAdmin
          ? list.filter(
              (t) =>
                t.status_lunas !== 'lunas' &&
                (isPastDueDate(t) || !isValidWhatsAppContact(t.no_wa_wali ?? ''))
            )
          : list.filter(
              (t) => t.status_lunas !== 'lunas' && Number(t.sisa_nominal) > 0
            );
        setAlerts(important.slice(0, 5));
      } catch {
        // Abaikan jika tabel belum siap
      }
    }
    void loadNotifs();
    return () => {
      active = false;
    };
  }, [isAdmin, listTunggakan]);

  useEffect(() => {
    if (!isAdmin || !searchModalOpen) return;
    const term = searchTerm.trim();
    if (!term) {
      setSearchResults([]);
      setSearchingSantri(false);
      return;
    }
    let active = true;
    setSearchingSantri(true);
    const timer = window.setTimeout(async () => {
      try {
        const rows = await listSantri(term, '');
        if (active) setSearchResults(rows.slice(0, 6));
      } catch {
        if (active) setSearchResults([]);
      } finally {
        if (active) setSearchingSantri(false);
      }
    }, 140);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isAdmin, searchModalOpen, searchTerm, listSantri]);

  const routePool = isAdmin ? ADMIN_SEARCH_ROUTES : WALI_SEARCH_ROUTES;
  const latestAnnouncement = pengumumanList[0] ?? null;
  const totalNotifItems = alerts.length + (latestAnnouncement ? 1 : 0);
  const unreadCount = notifRead ? 0 : totalNotifItems;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#123D32] via-[#C6A66B] to-[#762F3B]"
        />
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2.5 px-3.5 sm:px-6 lg:px-8">
          {/* Left: SidebarTrigger + Breadcrumb Hierarchy */}
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
            <SidebarTrigger />
            <Separator
              orientation="vertical"
              className="mx-0.5 hidden h-4 sm:block"
            />
            <SipondokLogo size="xs" className="lg:hidden" decorative />

            <div className="min-w-0 flex-1">
              <div className="hidden items-center gap-1.5 text-[11px] text-muted-foreground sm:flex">
                <span className="font-semibold text-primary">SIPONDOK</span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{meta.section}</span>
              </div>
              <h1 className="truncate text-sm font-bold tracking-tight text-foreground sm:text-base">
                <span className="sm:hidden">{meta.shortTitle}</span>
                <span className="hidden sm:inline">{meta.title}</span>
              </h1>
            </div>
          </div>

          {/* Right: Live WIB Clock, Command Search, Theme, Notifications, Profile, CTA */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Live Date & WIB Time */}
            <div className="hidden xl:flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground">
              <CalendarClock
                className="h-3.5 w-3.5 shrink-0 text-[#C6A66B]"
                aria-hidden="true"
              />
              <span className="whitespace-nowrap">{liveDateLabel}</span>
              <span aria-hidden="true" className="text-[#C6A66B]">
                ·
              </span>
              <span className="font-bold tabular-nums text-primary">
                {liveTimeLabel} WIB
              </span>
            </div>

            {/* Command Search Trigger */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchModalOpen(true);
                setNotifOpen(false);
                setProfileOpen(false);
              }}
              aria-label="Pencarian cepat menu dan santri"
              title="Pencarian cepat (Ctrl+K)"
              className="h-9 gap-2 px-2.5 sm:px-3"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="hidden md:inline text-muted-foreground">
                {isAdmin ? 'Cari menu atau santri...' : 'Cari menu...'}
              </span>
              <kbd className="hidden lg:inline-block rounded-sm border border-border bg-background px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                ⌘K
              </kbd>
            </Button>

            {/* Light Ivory <-> Dark Deep Emerald Toggle */}
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={toggleDarkMode}
              aria-label={
                darkMode
                  ? 'Aktifkan tema terang Ivory'
                  : 'Aktifkan tema gelap Deep Emerald'
              }
              title={darkMode ? 'Tema Terang Ivory' : 'Tema Gelap Deep Emerald'}
              className="h-9 w-9"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-[#C6A66B]" />
              ) : (
                <Moon className="h-4 w-4 text-primary" />
              )}
            </Button>

            {/* Notifications Dropdown */}
            <div ref={notifRef} className="relative">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Notifikasi administrasi"
                aria-expanded={notifOpen}
                className="relative h-9 w-9"
              >
                <Bell className="h-4 w-4 text-foreground" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-sm bg-[#762F3B] px-1 text-[10px] font-bold text-[#FFFDF8] tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </Button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={
                      shouldReduceMotion
                        ? false
                        : { opacity: 0, y: 6, scale: 0.98 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      shouldReduceMotion
                        ? undefined
                        : { opacity: 0, y: 4, scale: 0.98 }
                    }
                    transition={{ duration: 0.16 }}
                    role="region"
                    aria-label="Daftar notifikasi"
                    className="fixed inset-x-3 top-16 z-40 flex max-h-[75vh] flex-col overflow-hidden rounded-xl border border-[#C6A66B]/45 bg-popover text-popover-foreground shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-88"
                  >
                    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
                      <div>
                        <p className="text-xs font-bold text-foreground">
                          Pusat Notifikasi
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Pembaruan langsung dari Supabase
                        </p>
                      </div>
                      {totalNotifItems > 0 && (
                        <button
                          type="button"
                          onClick={() => setNotifRead(true)}
                          className="shrink-0 text-[11px] font-semibold text-primary hover:underline"
                        >
                          Tandai dibaca
                        </button>
                      )}
                    </div>

                    <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
                      {latestAnnouncement && (
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            setActiveRoute(
                              isAdmin ? 'pengumuman' : 'wali-dashboard'
                            );
                          }}
                          className="flex w-full items-start gap-2.5 bg-background/70 px-4 py-3 text-left transition-colors hover:bg-secondary"
                        >
                          <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-[#C6A66B]" />
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#C6A66B]">
                              Pengumuman Terbaru
                            </p>
                            <p className="mt-0.5 truncate text-xs font-bold text-foreground">
                              {latestAnnouncement.judul}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {formatTanggalIndonesia(
                                latestAnnouncement.tanggal
                              )}
                            </p>
                          </div>
                        </button>
                      )}

                      {alerts.length === 0 ? (
                        <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                          {isAdmin
                            ? 'Tidak ada tunggakan lewat batas atau kontak WA bermasalah.'
                            : 'Tidak ada tagihan aktif saat ini.'}
                        </p>
                      ) : (
                        alerts.map((t) => {
                          const badWa =
                            isAdmin &&
                            !isValidWhatsAppContact(t.no_wa_wali ?? '');
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                if (isAdmin) {
                                  openSantriDetail(t.santri_id);
                                } else {
                                  setActiveRoute('wali-tunggakan');
                                }
                              }}
                              className="flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-secondary"
                            >
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#762F3B] dark:text-[#E89AA6]" />
                              <div className="min-w-0 flex-1">
                                <p className="break-words text-xs font-bold text-foreground">
                                  {t.nama_santri}{' '}
                                  <span className="font-normal text-muted-foreground">
                                    ({t.nomor_induk})
                                  </span>
                                </p>
                                <p className="mt-0.5 break-words text-[11px] leading-snug text-muted-foreground">
                                  {badWa
                                    ? 'Nomor WA wali tidak valid — perlu perbaikan'
                                    : `${t.jenis_tagihan} · Sisa ${formatRupiah(Number(t.sisa_nominal))}`}
                                </p>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="shrink-0 border-t border-border bg-background px-4 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          setActiveRoute(
                            isAdmin ? 'tunggakan' : 'wali-tunggakan'
                          );
                        }}
                        className="text-xs font-bold text-primary hover:underline"
                      >
                        {isAdmin
                          ? 'Buka Daftar Tunggakan'
                          : 'Lihat Rincian Tagihan'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                aria-label="Menu profil pengguna"
                aria-expanded={profileOpen}
                className="h-9 gap-1.5 px-1.5 sm:px-2.5 text-left"
              >
                <UserAvatar
                  name={user.nama_lengkap}
                  src={user.foto_profil}
                  seed={user.username}
                  size="xs"
                  alt={`Foto ${user.nama_lengkap}`}
                />
                <span className="hidden max-w-[120px] truncate text-xs font-semibold text-foreground sm:inline">
                  {user.nama_lengkap}
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#C6A66B]" />
              </Button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={
                      shouldReduceMotion
                        ? false
                        : { opacity: 0, y: 6, scale: 0.98 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      shouldReduceMotion
                        ? undefined
                        : { opacity: 0, y: 4, scale: 0.98 }
                    }
                    transition={{ duration: 0.16 }}
                    className="fixed inset-x-3 top-16 z-40 overflow-hidden rounded-xl border border-[#C6A66B]/45 bg-popover text-popover-foreground shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64"
                  >
                    <div className="flex items-center gap-3 border-b border-border px-4 py-3">
                      <UserAvatar
                        name={user.nama_lengkap}
                        src={user.foto_profil}
                        seed={user.username}
                        size="sm"
                        alt={`Foto ${user.nama_lengkap}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-foreground">
                          {user.nama_lengkap}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          @{user.username} ·{' '}
                          {isAdmin ? 'Staf Administrasi' : 'Wali Santri'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-0.5 p-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          navigateWithIntent(
                            isAdmin ? 'profil' : 'wali-profil',
                            { profileTab: 'pribadi' }
                          );
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-foreground hover:bg-secondary"
                      >
                        <User className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span>Profil Saya</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          navigateWithIntent(
                            isAdmin ? 'profil' : 'wali-profil',
                            { profileTab: 'akun' }
                          );
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-foreground hover:bg-secondary"
                      >
                        <Users className="h-3.5 w-3.5 shrink-0 text-[#C6A66B]" />
                        <span>Pengaturan Akun</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          void logout();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 font-semibold text-[#762F3B] hover:bg-[#762F3B]/10 dark:text-[#E89AA6] dark:hover:bg-[#762F3B]/30"
                      >
                        <LogOut className="h-3.5 w-3.5 shrink-0" />
                        <span>Keluar</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Primary CTA (Admin) */}
            {isAdmin && activeRoute !== 'pembayaran' && (
              <Button
                type="button"
                variant="burgundy"
                size="sm"
                onClick={onQuickPay}
                className="hidden h-9 whitespace-nowrap shrink-0 sm:inline-flex"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>Catat Pembayaran</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Palet Pencarian Cepat cmdk (Lintas Menu & Santri) */}
      <AnimatePresence>
        {searchModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-16 sm:p-6 sm:pt-20"
            role="dialog"
            aria-modal="true"
            aria-label="Pencarian cepat lintas menu dan santri"
          >
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0 }}
              onClick={() => setSearchModalOpen(false)}
              className="fixed inset-0 bg-[#0B261F]/65 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <motion.div
              initial={
                shouldReduceMotion ? false : { opacity: 0, y: -10, scale: 0.98 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                shouldReduceMotion
                  ? undefined
                  : { opacity: 0, y: -6, scale: 0.98 }
              }
              transition={{ duration: 0.16 }}
              className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-[#C6A66B]/55 bg-popover shadow-2xl"
            >
              <Command shouldFilter={false}>
                <CommandInput
                  autoFocus
                  value={searchTerm}
                  onValueChange={setSearchTerm}
                  placeholder={
                    isAdmin
                      ? 'Ketik nama menu, NIS, atau nama santri...'
                      : 'Ketik nama menu layanan wali...'
                  }
                />
                <CommandList>
                  <CommandGroup heading="Navigasi Halaman">
                    {(() => {
                      const q = searchTerm.trim().toLowerCase();
                      const filtered = q
                        ? routePool.filter((r) => {
                            const info = ROUTE_TITLES[r];
                            return (
                              info.title.toLowerCase().includes(q) ||
                              info.shortTitle.toLowerCase().includes(q) ||
                              (info.keywords ?? '').toLowerCase().includes(q)
                            );
                          })
                        : routePool.slice(0, 7);

                      if (filtered.length === 0) {
                        return (
                          <p className="px-3 py-2 text-xs text-muted-foreground">
                            Tidak ada menu yang cocok.
                          </p>
                        );
                      }

                      return filtered.map((routeId) => {
                        const info = ROUTE_TITLES[routeId];
                        return (
                          <CommandItem
                            key={routeId}
                            value={`${info.title} ${info.keywords ?? ''}`}
                            onSelect={() => {
                              setSearchModalOpen(false);
                              setActiveRoute(routeId);
                            }}
                            className="justify-between"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Compass className="h-4 w-4 shrink-0 text-primary" />
                              <div className="min-w-0">
                                <p className="truncate font-bold text-foreground">
                                  {info.title}
                                </p>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  {info.section}
                                </p>
                              </div>
                            </div>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#C6A66B]" />
                          </CommandItem>
                        );
                      });
                    })()}
                  </CommandGroup>

                  {isAdmin && searchTerm.trim().length > 0 && (
                    <>
                      <CommandSeparator />
                      <CommandGroup heading="Data Santri Supabase">
                        {searchingSantri ? (
                          <p className="px-3 py-3 text-xs text-muted-foreground">
                            Mencari data santri...
                          </p>
                        ) : searchResults.length === 0 ? (
                          <CommandEmpty>
                            Santri dengan kata kunci tersebut tidak ditemukan.
                          </CommandEmpty>
                        ) : (
                          searchResults.map((s) => (
                            <CommandItem
                              key={s.id}
                              value={`${s.nama_santri} ${s.nomor_induk}`}
                              onSelect={() => {
                                setSearchModalOpen(false);
                                openSantriDetail(s.id);
                              }}
                              className="justify-between"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-bold text-foreground">
                                  {s.nama_santri}
                                </p>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  NIS {s.nomor_induk} · Kelas {s.kelas} · Wali{' '}
                                  {s.nama_wali}
                                </p>
                              </div>
                              <span className="shrink-0 font-bold text-primary tabular-nums">
                                {formatRupiah(Number(s.saldo_tabungan))}
                              </span>
                            </CommandItem>
                          ))
                        )}
                      </CommandGroup>
                    </>
                  )}
                </CommandList>
              </Command>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
