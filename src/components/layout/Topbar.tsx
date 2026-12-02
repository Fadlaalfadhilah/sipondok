import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  AppRoute,
  AuthUser,
  SantriRow,
  TunggakanRow,
} from '../../types/sipondok';
import {
  formatRupiah,
  isPastDueDate,
  isValidWhatsAppContact,
} from '../../utils/sipondokLogic';
import { SipondokLogo } from '../ui/SipondokLogo';
import { UserAvatar } from '../ui/UserAvatar';

interface TopbarProps {
  user: AuthUser;
  activeRoute: AppRoute;
  onOpenMobile: () => void;
  onQuickPay: () => void;
}

const ROUTE_TITLES: Record<
  AppRoute,
  { section: string; title: string; shortTitle: string }
> = {
  dashboard: {
    section: 'Administrasi Pondok',
    title: 'Dashboard Ringkasan',
    shortTitle: 'Dashboard',
  },
  santri: {
    section: 'Administrasi Pondok',
    title: 'Data Santri',
    shortTitle: 'Data Santri',
  },
  'wali-list': {
    section: 'Administrasi Pondok',
    title: 'Direktori Wali Santri',
    shortTitle: 'Wali Santri',
  },
  tunggakan: {
    section: 'Administrasi Pondok',
    title: 'Tunggakan & Pengingat',
    shortTitle: 'Tunggakan',
  },
  pembayaran: {
    section: 'Administrasi Pondok',
    title: 'Pencatatan Pembayaran',
    shortTitle: 'Pembayaran',
  },
  tabungan: {
    section: 'Administrasi Pondok',
    title: 'Tabungan Santri',
    shortTitle: 'Tabungan',
  },
  laporan: {
    section: 'Administrasi Pondok',
    title: 'Laporan Keuangan',
    shortTitle: 'Laporan',
  },
  riwayat: {
    section: 'Administrasi Pondok',
    title: 'Riwayat Transaksi',
    shortTitle: 'Riwayat',
  },
  pengumuman: {
    section: 'Administrasi Pondok',
    title: 'Pengumuman Pesantren',
    shortTitle: 'Pengumuman',
  },
  'tentang-pondok': {
    section: 'Profil Lembaga',
    title: 'Tentang Pondok Pesantren',
    shortTitle: 'Tentang Pondok',
  },
  pengguna: {
    section: 'Administrasi Pondok',
    title: 'Manajemen Pengguna',
    shortTitle: 'Pengguna',
  },
  profil: {
    section: 'Akun Pengguna',
    title: 'Profil Admin',
    shortTitle: 'Profil Saya',
  },
  'pengaturan-supabase': {
    section: 'Sistem & Konfigurasi',
    title: 'Status & Koneksi Supabase',
    shortTitle: 'Status Supabase',
  },
  'panduan-supabase': {
    section: 'Sistem & Konfigurasi',
    title: 'Panduan Setup Supabase',
    shortTitle: 'Panduan Supabase',
  },
  'rencana-apsi': {
    section: 'Dokumentasi APSI',
    title: 'Analisis & Rencana Sistem',
    shortTitle: 'Rencana APSI',
  },
  'wali-dashboard': {
    section: 'Portal Wali Santri',
    title: 'Beranda Wali Santri',
    shortTitle: 'Beranda Wali',
  },
  'wali-tunggakan': {
    section: 'Portal Wali Santri',
    title: 'Rincian Tunggakan Anak',
    shortTitle: 'Tagihan Anak',
  },
  'wali-tabungan': {
    section: 'Portal Wali Santri',
    title: 'Saldo & Riwayat Tabungan',
    shortTitle: 'Tabungan Anak',
  },
  'wali-tentang-pondok': {
    section: 'Portal Wali Santri',
    title: 'Tentang Pondok Pesantren',
    shortTitle: 'Tentang Pondok',
  },
  'wali-profil': {
    section: 'Portal Wali Santri',
    title: 'Profil Wali Santri',
    shortTitle: 'Profil Saya',
  },
};

export function Topbar({
  user,
  activeRoute,
  onOpenMobile,
  onQuickPay,
}: TopbarProps) {
  const {
    darkMode,
    toggleDarkMode,
    listSantri,
    listTunggakan,
    openSantriDetail,
    setActiveRoute,
    navigateWithIntent,
    logout,
  } = useSipondokData();

  const meta = ROUTE_TITLES[activeRoute];
  const isAdmin = user.role === 'admin';

  // Global Quick Search (Desktop + Mobile popover)
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<SantriRow[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);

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
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (
        mobileSearchRef.current &&
        !mobileSearchRef.current.contains(target)
      ) {
        setMobileSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setMobileSearchOpen(false);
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
    if (mobileSearchOpen) {
      window.setTimeout(() => mobileSearchInputRef.current?.focus(), 40);
    }
  }, [mobileSearchOpen]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    async function loadNotifs() {
      try {
        const list = await listTunggakan();
        if (!active) return;
        const important = list.filter(
          (t) =>
            t.status_lunas !== 'lunas' &&
            (isPastDueDate(t) || !isValidWhatsAppContact(t.no_wa_wali ?? ''))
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
    if (!isAdmin || !searchTerm.trim()) {
      setSearchResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const rows = await listSantri(searchTerm.trim(), '');
        if (active) setSearchResults(rows.slice(0, 6));
      } catch {
        if (active) setSearchResults([]);
      }
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isAdmin, searchTerm, listSantri]);

  const unreadCount = notifRead ? 0 : alerts.length;

  function renderSearchResultsList(onSelectDone: () => void) {
    if (searchTerm.trim().length === 0) {
      return (
        <p className="px-4 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
          Ketik NIS atau nama santri untuk melihat data.
        </p>
      );
    }
    if (searchResults.length === 0) {
      return (
        <p className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
          Santri tidak ditemukan.
        </p>
      );
    }
    return (
      <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
        {searchResults.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => {
                onSelectDone();
                setSearchTerm('');
                openSantriDetail(s.id);
              }}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-emerald-50/70 dark:hover:bg-slate-800"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {s.nama_santri}
                </p>
                <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {s.nomor_induk} · {s.kelas}
                </p>
              </div>
              <span className="shrink-0 font-mono text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatRupiah(Number(s.saldo_tabungan))}
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
      <div aria-hidden="true" className="pondok-accent-line h-0.5 w-full" />
      <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-2.5 sm:px-6 lg:px-8">
        {/* Left: Mobile Trigger + Official Logo (< lg) + Breadcrumb & Title */}
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onOpenMobile}
            aria-label="Buka menu navigasi"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Menu className="h-5 w-5" />
          </button>

          <SipondokLogo size="xs" className="lg:hidden" decorative />

          <div className="min-w-0 flex-1">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="truncate">{meta.section}</span>
              <span aria-hidden="true">/</span>
              <span className="truncate font-medium text-emerald-700 dark:text-emerald-400">
                {meta.title}
              </span>
            </div>
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100">
              <span className="sm:hidden">{meta.shortTitle}</span>
              <span className="hidden sm:inline">{meta.title}</span>
            </h1>
          </div>
        </div>

        {/* Right: Quick Search (Admin) + Controls */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Desktop Search */}
          {isAdmin && (
            <div ref={searchRef} className="relative hidden md:block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <label htmlFor="topbar-search" className="sr-only">
                Cari cepat santri berdasarkan NIS atau nama
              </label>
              <input
                id="topbar-search"
                type="text"
                value={searchTerm}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Cari NIS atau nama santri..."
                className="w-52 lg:w-64 rounded-lg border border-slate-200 bg-slate-50/80 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              />

              {searchOpen && searchTerm.trim().length > 0 && (
                <div className="absolute right-0 top-full z-40 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="border-b border-slate-100 px-3.5 py-2 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Hasil Pencarian Cepat
                  </div>
                  {renderSearchResultsList(() => setSearchOpen(false))}
                </div>
              )}
            </div>
          )}

          {/* Mobile Quick Search Button (Admin) */}
          {isAdmin && (
            <div ref={mobileSearchRef} className="relative md:hidden">
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen((v) => !v);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                aria-label="Cari cepat santri"
                aria-expanded={mobileSearchOpen}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Search className="h-4 w-4" />
              </button>

              {mobileSearchOpen && (
                <div className="fixed inset-x-3 top-16 z-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5 dark:border-slate-800">
                    <Search className="h-4 w-4 shrink-0 text-slate-400" />
                    <input
                      ref={mobileSearchInputRef}
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Cari NIS atau nama santri..."
                      className="min-w-0 flex-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setMobileSearchOpen(false)}
                      aria-label="Tutup pencarian"
                      className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {renderSearchResultsList(() => setMobileSearchOpen(false))}
                </div>
              )}
            </div>
          )}

          {/* Dark Mode Toggle */}
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {darkMode ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {/* Notifications Dropdown (Admin) */}
          {isAdmin && (
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                  setMobileSearchOpen(false);
                }}
                aria-label="Notifikasi administrasi"
                aria-expanded={notifOpen}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-md bg-[#c81e1e] px-1 font-mono text-[10px] font-bold text-white dark:bg-red-500">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Daftar notifikasi administrasi"
                  className="fixed inset-x-3 top-16 z-40 flex max-h-[75vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Perhatian Administrasi
                    </p>
                    {alerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setNotifRead(true)}
                        className="shrink-0 text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        Tandai dibaca
                      </button>
                    )}
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto">
                    {alerts.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        Tidak ada tunggakan lewat batas atau kontak WA bermasalah.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                        {alerts.map((t) => {
                          const badWa = !isValidWhatsAppContact(
                            t.no_wa_wali ?? ''
                          );
                          return (
                            <li key={t.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  openSantriDetail(t.santri_id);
                                }}
                                className="flex w-full items-start gap-2.5 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                              >
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                                <div className="min-w-0 flex-1">
                                  <p className="break-words text-xs font-semibold text-slate-900 dark:text-slate-100">
                                    {t.nama_santri}{' '}
                                    <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                                      ({t.nomor_induk})
                                    </span>
                                  </p>
                                  <p className="mt-0.5 break-words text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                                    {badWa
                                      ? 'Nomor WA wali tidak valid — perlu perbaikan'
                                      : `${t.jenis_tagihan} melewati batas bayar`}
                                  </p>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="shrink-0 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-center dark:border-slate-800 dark:bg-slate-800/60">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        setActiveRoute('tunggakan');
                      }}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                    >
                      Buka Halaman Tunggakan
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Profile Dropdown */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
                setMobileSearchOpen(false);
              }}
              aria-label="Menu profil pengguna"
              aria-expanded={profileOpen}
              className="inline-flex h-9 items-center gap-1 sm:gap-1.5 rounded-lg border border-slate-200 bg-white px-1.5 sm:px-2.5 text-left hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <UserAvatar
                name={user.nama_lengkap}
                src={user.foto_profil}
                seed={user.username}
                size="xs"
                alt={`Foto ${user.nama_lengkap}`}
              />
              <span className="hidden sm:inline max-w-[130px] truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                {user.nama_lengkap}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </button>

            {profileOpen && (
              <div className="fixed inset-x-3 top-16 z-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                  <UserAvatar
                    name={user.nama_lengkap}
                    src={user.foto_profil}
                    seed={user.username}
                    size="sm"
                    alt={`Foto ${user.nama_lengkap}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {user.nama_lengkap}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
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
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <User className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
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
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>Pengaturan Akun</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      void logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" />
                    <span>Keluar</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Primary CTA (Desktop/Tablet) */}
          {isAdmin && activeRoute !== 'pembayaran' && (
            <button
              type="button"
              onClick={onQuickPay}
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#c81e1e] px-3.5 text-xs font-medium text-white hover:bg-[#b91c1c] transition-colors whitespace-nowrap shrink-0 dark:bg-red-600 dark:hover:bg-red-700"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>Catat Pembayaran</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
