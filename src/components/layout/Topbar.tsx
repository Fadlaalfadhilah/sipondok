import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  LogOut,
  Megaphone,
  Moon,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Sun,
  User,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  AppRoute,
  AuthUser,
  SantriRow,
  UnifiedNotificationItem,
} from '../../types/sipondok';
import {
  formatRupiah,
  formatTanggalIndonesia,
  formatWaktuIndonesia,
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

function getBellItemIcon(item: UnifiedNotificationItem) {
  switch (item.category) {
    case 'Wali Baru Terdaftar':
    case 'Pengajuan Wali':
      return UserCheck;
    case 'Verifikasi Pembayaran':
    case 'Mendekati Jatuh Tempo':
    case 'Tagihan Aktif':
      return Clock;
    case 'Lewat Batas Bayar':
    case 'Kontak WA Tidak Valid':
      return AlertTriangle;
    case 'Pembayaran Ditolak':
      return XCircle;
    case 'Pembayaran Terverifikasi':
      return CheckCircle2;
    case 'Pengumuman Pondok':
      return Megaphone;
    case 'Mutasi Tabungan':
      return Wallet;
    case 'Pembayaran Terbaru':
      return item.isUrgent ? XCircle : ReceiptText;
    default:
      return item.isUrgent ? AlertTriangle : Bell;
  }
}

export function Topbar({ user, activeRoute, onQuickPay }: TopbarProps) {
  const {
    darkMode,
    toggleDarkMode,
    listSantri,
    openSantriDetail,
    setActiveRoute,
    navigateWithIntent,
    setSelectedWaliSantriId,
    notifications,
    readNotificationIds,
    unreadNotificationCount,
    notificationsLoading,
    refreshNotifications,
    markNotificationsRead,
    markAllNotificationsRead,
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
  const [notifTab, setNotifTab] = useState<'unread' | 'history'>('unread');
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
  const readSet = useMemo(
    () => new Set(readNotificationIds),
    [readNotificationIds]
  );
  const unreadNotifications = useMemo(
    () => notifications.filter((item) => !readSet.has(item.id)),
    [notifications, readSet]
  );
  const displayedNotifications =
    notifTab === 'unread' ? unreadNotifications : notifications;

  function handleSelectNotification(item: UnifiedNotificationItem) {
    void markNotificationsRead([item.id]);
    setNotifOpen(false);
    if (item.openPengumumanModal) {
      navigateWithIntent('wali-dashboard', { openPengumumanModal: true });
      return;
    }
    if (!isAdmin && item.santriId) {
      setSelectedWaliSantriId(item.santriId);
      navigateWithIntent(item.route, { santriId: item.santriId });
      return;
    }
    if (
      isAdmin &&
      item.category === 'Kontak WA Tidak Valid' &&
      item.santriId
    ) {
      setActiveRoute('santri');
      openSantriDetail(item.santriId);
      return;
    }
    setActiveRoute(item.route);
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#E5DCCB] bg-[#FFFDF8] dark:border-[#C6A66B]/20 dark:bg-[#123D32]">
        <div
          aria-hidden="true"
          className="h-[2px] w-full pondok-accent-line"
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
            <div className="hidden xl:flex items-center gap-2 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] px-3 py-1.5 text-xs text-foreground dark:border-[#C6A66B]/25 dark:bg-[#0B261F]">
              <CalendarClock
                className="h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="whitespace-nowrap">{liveDateLabel}</span>
              <span aria-hidden="true" className="text-primary/60">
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
              <kbd className="hidden lg:inline-block rounded-md border border-[#E5DCCB] bg-[#F2ECE0] px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground dark:border-[#C6A66B]/25 dark:bg-[#0B261F]">
                ⌘K
              </kbd>
            </Button>

            {/* Light / Dark Toggle */}
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={toggleDarkMode}
              aria-label={
                darkMode
                  ? 'Aktifkan mode terang'
                  : 'Aktifkan mode gelap'
              }
              title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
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
                  setNotifOpen((v) => {
                    const next = !v;
                    if (next) {
                      setNotifTab(
                        unreadNotificationCount > 0 ? 'unread' : 'history'
                      );
                      void refreshNotifications({ silent: true });
                    }
                    return next;
                  });
                  setProfileOpen(false);
                }}
                aria-label="Pusat notifikasi"
                aria-expanded={notifOpen}
                className="relative h-9 w-9"
              >
                <Bell className="h-4 w-4 text-foreground" />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-sm bg-[#762F3B] px-1 text-[10px] font-bold text-[#FFFDF8] tabular-nums shadow-xs">
                    {unreadNotificationCount > 99
                      ? '99+'
                      : unreadNotificationCount}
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
                    className="fixed inset-x-3 top-16 z-40 flex max-h-[78vh] flex-col overflow-hidden rounded-2xl border border-[#E5DCCB] bg-[#FFFDF8] text-popover-foreground shadow-xl dark:border-[#C6A66B]/25 dark:bg-[#123D32] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
                  >
                    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
                      <div>
                        <p className="text-xs font-bold text-foreground">
                          Pusat Notifikasi
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {unreadNotificationCount > 0
                            ? `${unreadNotificationCount} notifikasi belum dibaca`
                            : 'Semua notifikasi telah dibaca'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {unreadNotificationCount > 0 && (
                          <button
                            type="button"
                            onClick={() => void markAllNotificationsRead()}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            <span>Tandai semua dibaca</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void refreshNotifications({ silent: false })}
                          aria-label="Muat ulang notifikasi"
                          title="Segarkan notifikasi"
                          className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${
                              notificationsLoading ? 'animate-spin' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="flex shrink-0 gap-1.5 border-b border-border bg-[#F2ECE0]/70 px-2 py-1.5 dark:bg-[#0B261F]">
                      <button
                        type="button"
                        onClick={() => setNotifTab('unread')}
                        className={`flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                          notifTab === 'unread'
                            ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                            : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                        }`}
                      >
                        Belum Dibaca ({unreadNotificationCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotifTab('history')}
                        className={`flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                          notifTab === 'history'
                            ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                            : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                        }`}
                      >
                        Riwayat ({notifications.length})
                      </button>
                    </div>

                    <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
                      {displayedNotifications.length === 0 ? (
                        <div className="px-4 py-8 text-center">
                          <Bell className="mx-auto h-6 w-6 text-[#C6A66B]" />
                          <p className="mt-2 text-xs font-semibold text-foreground">
                            {notifTab === 'unread'
                              ? 'Tidak ada notifikasi belum dibaca'
                              : 'Belum ada riwayat notifikasi'}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {notifTab === 'unread' && notifications.length > 0
                              ? 'Buka tab Riwayat untuk melihat notifikasi yang sudah dibaca.'
                              : 'Pembaruan baru akan muncul otomatis secara langsung.'}
                          </p>
                        </div>
                      ) : (
                        displayedNotifications.map((item) => {
                          const Icon = getBellItemIcon(item);
                          const isRead = readSet.has(item.id);
                          const dateLabel = item.dateIso
                            ? formatTanggalIndonesia(item.dateIso)
                            : '';
                          const timeLabel = formatWaktuIndonesia(
                            item.createdAt || item.dateIso
                          );
                          const dateTimeText = [dateLabel, timeLabel]
                            .filter(Boolean)
                            .join(' · ');

                          return (
                            <div
                              key={item.id}
                              className={`flex items-start gap-2.5 px-4 py-3 transition-colors ${
                                isRead
                                  ? 'bg-[#FFFDF8] opacity-85 hover:bg-[#F2ECE0]/50 dark:bg-[#123D32] dark:hover:bg-[#16473A]'
                                  : item.isUrgent
                                    ? 'bg-[#762F3B]/[0.06] hover:bg-[#762F3B]/[0.12] dark:bg-[#762F3B]/20'
                                    : 'bg-[#C6A66B]/[0.08] hover:bg-secondary'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSelectNotification(item)}
                                className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                              >
                                <div
                                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                                    item.isUrgent
                                      ? 'border-[#762F3B]/35 bg-[#762F3B]/10 text-[#762F3B] dark:text-[#E89AA6]'
                                      : item.category === 'Pengumuman Pondok'
                                        ? 'border-[#C6A66B]/45 bg-[#C6A66B]/15 text-[#8C6D32] dark:text-[#C6A66B]'
                                        : 'border-primary/25 bg-primary/10 text-primary'
                                  }`}
                                >
                                  <Icon className="h-3.5 w-3.5" />
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center justify-between gap-1">
                                    <div className="flex items-center gap-1.5">
                                      {!isRead && (
                                        <span
                                          aria-label="Belum dibaca"
                                          className="h-2 w-2 shrink-0 rounded-full bg-[#762F3B] dark:bg-[#C6A66B]"
                                        />
                                      )}
                                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6D32] dark:text-[#C6A66B]">
                                        {isAdmin
                                          ? item.category
                                          : item.badgeLabel}
                                      </span>
                                    </div>
                                    {dateTimeText && (
                                      <span className="text-[10px] tabular-nums text-muted-foreground">
                                        {dateTimeText}
                                      </span>
                                    )}
                                  </div>

                                  <p className="mt-0.5 break-words text-xs font-bold text-foreground">
                                    {item.title}
                                  </p>
                                  <p className="mt-0.5 line-clamp-2 break-words text-[11px] leading-snug text-muted-foreground">
                                    {item.description}
                                  </p>
                                  {item.amountLabel && (
                                    <p className="mt-1 text-[11px] font-bold tabular-nums text-primary">
                                      {item.amountLabel}
                                    </p>
                                  )}
                                </div>
                              </button>

                              {!isRead ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void markNotificationsRead([item.id]);
                                  }}
                                  title="Tandai sudah dibaca"
                                  aria-label={`Tandai notifikasi ${item.title} sudah dibaca`}
                                  className="mt-0.5 shrink-0 rounded-md border border-border bg-background p-1.5 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                                >
                                  <Check className="h-3 w-3" />
                                </button>
                              ) : (
                                <span
                                  title="Sudah dibaca"
                                  className="mt-1 shrink-0 text-[10px] font-medium text-muted-foreground"
                                >
                                  Dibaca
                                </span>
                              )}
                            </div>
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
                          ? 'Buka Daftar Tunggakan & Verifikasi'
                          : 'Lihat Rincian Tagihan Anak'}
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
                    className="fixed inset-x-3 top-16 z-40 overflow-hidden rounded-2xl border border-[#E5DCCB] bg-[#FFFDF8] text-popover-foreground shadow-xl dark:border-[#C6A66B]/25 dark:bg-[#123D32] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64"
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
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 font-semibold text-[#762F3B] hover:bg-[#762F3B]/10 dark:text-[#E89AA6] dark:hover:bg-[#762F3B]/25"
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
              className="fixed inset-0 bg-[#0B261F]/65"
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
              className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[#E5DCCB] bg-[#FFFDF8] shadow-2xl dark:border-[#C6A66B]/25 dark:bg-[#123D32]"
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
