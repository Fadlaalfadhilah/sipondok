import { useEffect } from 'react';
import {
  BarChart3,
  BellRing,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSpreadsheet,
  FileText,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  Megaphone,
  ReceiptText,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AdminRoute,
  AppRoute,
  AuthUser,
  WaliRoute,
} from '../../types/sipondok';
import { UserAvatar } from '../ui/UserAvatar';

interface SidebarProps {
  user: AuthUser;
  activeRoute: AppRoute;
  onSelectRoute: (route: AppRoute) => void;
  onLogout: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const ADMIN_NAV: {
  id: AdminRoute;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'santri', label: 'Data Santri', icon: Users },
  { id: 'wali-list', label: 'Wali Santri', icon: UserCheck },
  { id: 'tunggakan', label: 'Tunggakan', icon: BellRing },
  { id: 'pembayaran', label: 'Pembayaran', icon: ReceiptText },
  { id: 'tabungan', label: 'Tabungan', icon: Wallet },
  { id: 'laporan', label: 'Laporan', icon: BarChart3 },
  { id: 'riwayat', label: 'Riwayat', icon: History },
  { id: 'pengumuman', label: 'Pengumuman', icon: Megaphone },
  { id: 'pengguna', label: 'Manajemen Pengguna', icon: ShieldCheck },
];

const ADMIN_SYSTEM_NAV: {
  id: AdminRoute;
  label: string;
  icon: typeof Database;
}[] = [
  { id: 'profil', label: 'Profil Saya', icon: User },
  { id: 'pengaturan-supabase', label: 'Status Supabase', icon: Database },
  { id: 'panduan-supabase', label: 'Panduan Supabase', icon: BookOpen },
  { id: 'rencana-apsi', label: 'Analisis & Rencana APSI', icon: FileText },
];

const WALI_NAV: { id: WaliRoute; label: string; icon: typeof Home }[] = [
  { id: 'wali-dashboard', label: 'Beranda Wali', icon: Home },
  { id: 'wali-tunggakan', label: 'Tunggakan Anak', icon: FileSpreadsheet },
  { id: 'wali-tabungan', label: 'Tabungan Anak', icon: Wallet },
  { id: 'wali-profil', label: 'Profil Saya', icon: User },
];

export function Sidebar({
  user,
  activeRoute,
  onSelectRoute,
  onLogout,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const isAdmin = user.role === 'admin';

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCloseMobile();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  function renderNavContent(isMobileDrawer: boolean) {
    const isCompact = collapsed && !isMobileDrawer;

    return (
      <div className="flex h-full flex-col bg-emerald-950 text-emerald-50 border-r border-emerald-900/60">
        {/* Brand Header */}
        <div
          className={`flex items-center border-b border-emerald-900/80 py-4 ${
            isCompact ? 'justify-center px-3' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-800/90 border border-amber-400/45 text-amber-300 shadow-sm">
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
            {!isCompact && (
              <div className="min-w-0">
                <p className="text-base font-bold tracking-tight text-white truncate">
                  SIPONDOK
                </p>
                <p className="text-[11px] text-emerald-200/80 truncate">
                  Ulumul Qur&apos;an Putra
                </p>
              </div>
            )}
          </div>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup menu navigasi"
              className="rounded-md p-1.5 text-emerald-200 hover:bg-emerald-900 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            !isCompact && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Ciutkan sidebar"
                title="Ciutkan sidebar"
                className="rounded-md p-1.5 text-emerald-300/80 hover:bg-emerald-900 hover:text-white transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {!isMobileDrawer && isCompact && (
          <div className="flex justify-center border-b border-emerald-900/60 py-2">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Perluas sidebar"
              title="Perluas sidebar"
              className="rounded-md p-1.5 text-emerald-300/80 hover:bg-emerald-900 hover:text-white transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav
          aria-label="Navigasi utama"
          className="flex-1 overflow-y-auto px-2.5 py-4"
        >
          {!isCompact && (
            <p className="px-3 pb-2 text-[11px] font-medium tracking-wide text-emerald-300/75">
              {isAdmin ? 'Menu Staf Administrasi' : 'Portal Wali Santri'}
            </p>
          )}

          <ul className="space-y-1">
            {(isAdmin ? ADMIN_NAV : WALI_NAV).map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-label={isCompact ? item.label : undefined}
                    title={isCompact ? item.label : undefined}
                    onClick={() => {
                      onSelectRoute(item.id);
                      onCloseMobile();
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg py-2.5 text-sm font-medium transition-all whitespace-nowrap ${
                      isCompact ? 'justify-center px-2' : 'px-3'
                    } ${
                      active
                        ? 'bg-emerald-800/95 text-white border border-amber-400/40 shadow-sm'
                        : 'text-emerald-100/80 hover:bg-emerald-900/70 hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-amber-300' : 'text-emerald-300/80'
                      }`}
                    />
                    {!isCompact && <span className="truncate">{item.label}</span>}
                  </button>
                </li>
              );
            })}
          </ul>

          {isAdmin && (
            <div className="mt-5 border-t border-emerald-900/80 pt-4">
              {!isCompact && (
                <p className="px-3 pb-2 text-[11px] font-medium tracking-wide text-emerald-300/75">
                  Sistem &amp; Dokumentasi
                </p>
              )}
              <ul className="space-y-1">
                {ADMIN_SYSTEM_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = activeRoute === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-label={isCompact ? item.label : undefined}
                        title={isCompact ? item.label : undefined}
                        onClick={() => {
                          onSelectRoute(item.id);
                          onCloseMobile();
                        }}
                        className={`flex w-full items-center gap-3 rounded-lg py-2 text-sm font-medium transition-all whitespace-nowrap ${
                          isCompact ? 'justify-center px-2' : 'px-3'
                        } ${
                          active
                            ? 'bg-emerald-800/95 text-white border border-amber-400/40 shadow-sm'
                            : 'text-emerald-100/80 hover:bg-emerald-900/70 hover:text-white border border-transparent'
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-amber-300' : 'text-emerald-300/80'
                          }`}
                        />
                        {!isCompact && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </nav>

        {/* Account Footer */}
        <div className="border-t border-emerald-900/80 p-3 space-y-2.5 bg-emerald-950/90">
          {!isCompact ? (
            <button
              type="button"
              onClick={() => {
                onSelectRoute(isAdmin ? 'profil' : 'wali-profil');
                onCloseMobile();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left hover:bg-emerald-900/70 transition-colors"
            >
              <UserAvatar
                name={user.nama_lengkap}
                src={user.foto_profil}
                seed={user.username}
                size="sm"
                alt={`Foto ${user.nama_lengkap}`}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white truncate">
                  {user.nama_lengkap}
                </p>
                <p className="text-xs text-emerald-200/80 truncate">
                  @{user.username} · {isAdmin ? 'Staf Admin' : 'Wali Santri'}
                </p>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onSelectRoute(isAdmin ? 'profil' : 'wali-profil');
                onCloseMobile();
              }}
              title="Profil Saya"
              aria-label="Profil Saya"
              className="mx-auto flex items-center justify-center rounded-full p-0.5 hover:ring-2 hover:ring-amber-400/60 transition-all"
            >
              <UserAvatar
                name={user.nama_lengkap}
                src={user.foto_profil}
                seed={user.username}
                size="sm"
                alt={`Foto ${user.nama_lengkap}`}
              />
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            title={isCompact ? 'Keluar Akun' : undefined}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-800 bg-emerald-900/70 px-3 py-2 text-xs font-medium text-emerald-50 hover:bg-emerald-800 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!isCompact && <span>Keluar Akun</span>}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <aside
        className={`hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col transition-[width] duration-200 ${
          collapsed ? 'lg:w-20' : 'lg:w-64'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi SIPONDOK"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
