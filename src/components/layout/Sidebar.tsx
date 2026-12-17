import { useEffect, useState } from 'react';
import {
  BarChart3,
  BellRing,
  Building2,
  ChevronDown,
  FileSpreadsheet,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  Megaphone,
  ReceiptText,
  User,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type {
  AdminRoute,
  AppRoute,
  AuthUser,
  WaliRoute,
} from '../../types/sipondok';
import { cn } from '../../lib/utils';
import {
  Sidebar as PrimitiveSidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  useSidebar,
} from '../ui/sidebar';
import { SipondokLogo } from '../ui/SipondokLogo';
import { UserAvatar } from '../ui/UserAvatar';

interface SidebarProps {
  user: AuthUser;
  activeRoute: AppRoute;
  onSelectRoute: (route: AppRoute) => void;
  onLogout: () => void;
}

interface NavItem<T extends AppRoute = AppRoute> {
  id: T;
  label: string;
  icon: typeof LayoutDashboard;
}

const ADMIN_GROUPS: Array<{
  key: string;
  label: string;
  items: NavItem<AdminRoute>[];
}> = [
  {
    key: 'lembaga',
    label: 'Ringkasan & Lembaga',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'santri', label: 'Data Santri', icon: Users },
      { id: 'wali-list', label: 'Wali Santri', icon: UserCheck },
      { id: 'pengumuman', label: 'Pengumuman', icon: Megaphone },
      { id: 'tentang-pondok', label: 'Tentang Pondok', icon: Building2 },
    ],
  },
  {
    key: 'keuangan',
    label: 'Operasional Keuangan',
    items: [
      { id: 'pembayaran', label: 'Pembayaran', icon: ReceiptText },
      { id: 'tunggakan', label: 'Tunggakan', icon: BellRing },
      { id: 'tabungan', label: 'Tabungan', icon: Wallet },
      { id: 'laporan', label: 'Laporan', icon: BarChart3 },
      { id: 'riwayat', label: 'Riwayat', icon: History },
    ],
  },
];

const WALI_NAV: NavItem<WaliRoute>[] = [
  { id: 'wali-dashboard', label: 'Beranda Wali', icon: Home },
  { id: 'wali-tunggakan', label: 'Tunggakan Anak', icon: FileSpreadsheet },
  { id: 'wali-tabungan', label: 'Tabungan Anak', icon: Wallet },
  { id: 'wali-tentang-pondok', label: 'Tentang Pondok', icon: Building2 },
  { id: 'wali-profil', label: 'Profil Saya', icon: User },
];

export function Sidebar({
  user,
  activeRoute,
  onSelectRoute,
  onLogout,
}: SidebarProps) {
  const { open, openMobile, setOpenMobile, isMobile } = useSidebar();
  const isAdmin = user.role === 'admin';
  const shouldReduceMotion = useReducedMotion();

  const isCompact = !open && !openMobile && !isMobile;

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    lembaga: true,
    keuangan: false,
  });

  useEffect(() => {
    if (!isAdmin) return;
    const activeGroup = ADMIN_GROUPS.find((g) =>
      g.items.some((i) => i.id === activeRoute)
    );
    if (!activeGroup) return;
    setOpenGroups((prev) =>
      prev[activeGroup.key] ? prev : { ...prev, [activeGroup.key]: true }
    );
  }, [activeRoute, isAdmin]);

  function toggleGroup(key: string) {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleNavigate(route: AppRoute) {
    onSelectRoute(route);
    setOpenMobile(false);
  }

  return (
    <PrimitiveSidebar>
      {/* Top Gold hairline */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full shrink-0 bg-gradient-to-r from-[#123D32] via-[#C6A66B] to-[#123D32]"
      />

      {/* Brand Header */}
      <SidebarHeader
        className={cn(
          'flex items-center py-3.5',
          isCompact ? 'justify-center px-2.5' : 'justify-between px-4'
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <SipondokLogo size="sm" />
          {!isCompact && (
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold tracking-[0.08em] text-[#FFFDF8]">
                SIPONDOK
              </p>
              <p className="truncate text-[11px] text-[#C6A66B]">
                Ulumul Qur&apos;an Putra
              </p>
            </div>
          )}
        </div>

        {(openMobile || isMobile) && (
          <button
            type="button"
            onClick={() => setOpenMobile(false)}
            aria-label="Tutup menu navigasi"
            className="rounded-lg p-1.5 text-[#E5DCCB] transition-colors hover:bg-[#194B3C] hover:text-[#FFFDF8]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </SidebarHeader>

      {/* Navigation Content */}
      <SidebarContent>
        {isAdmin ? (
          <div className="space-y-3">
            {ADMIN_GROUPS.map((group) => {
              const isOpen = Boolean(openGroups[group.key]);

              return (
                <SidebarGroup key={group.key} className="py-0.5">
                  {!isCompact ? (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.key)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-[#194B3C]/60 cursor-pointer"
                    >
                      <SidebarGroupLabel className="p-0">
                        {group.label}
                      </SidebarGroupLabel>
                      <ChevronDown
                        className={cn(
                          'h-3.5 w-3.5 text-[#C6A66B] transition-transform duration-200',
                          isOpen ? 'rotate-0' : '-rotate-90'
                        )}
                      />
                    </button>
                  ) : (
                    <div
                      aria-hidden="true"
                      className="mx-2 my-1.5 h-px bg-[#C6A66B]/20"
                    />
                  )}

                  <AnimatePresence initial={false}>
                    {(isCompact || isOpen) && (
                      <motion.ul
                        initial={
                          shouldReduceMotion ? false : { opacity: 0, height: 0 }
                        }
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={
                          shouldReduceMotion
                            ? undefined
                            : { opacity: 0, height: 0 }
                        }
                        transition={{ duration: 0.16 }}
                        className="mt-1 space-y-1 overflow-hidden"
                      >
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const active = activeRoute === item.id;
                          return (
                            <li key={item.id}>
                              <button
                                type="button"
                                aria-label={isCompact ? item.label : undefined}
                                title={isCompact ? item.label : undefined}
                                onClick={() => handleNavigate(item.id)}
                                className={cn(
                                  'group relative flex w-full items-center gap-3 rounded-xl py-2.5 text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer',
                                  isCompact ? 'justify-center px-2' : 'px-3',
                                  active
                                    ? 'border border-[#C6A66B]/45 bg-[#194B3C] text-[#FFFDF8] shadow-xs'
                                    : 'border border-transparent text-[#E5DCCB] hover:bg-[#194B3C]/55 hover:text-[#FFFDF8]'
                                )}
                              >
                                {active && !isCompact && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#C6A66B]"
                                  />
                                )}
                                <Icon
                                  className={cn(
                                    'h-4 w-4 shrink-0',
                                    active
                                      ? 'text-[#C6A66B]'
                                      : 'text-[#C9C2B0] group-hover:text-[#FFFDF8]'
                                  )}
                                />
                                {!isCompact && (
                                  <span className="truncate">{item.label}</span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </SidebarGroup>
              );
            })}
          </div>
        ) : (
          <SidebarGroup>
            {!isCompact && (
              <SidebarGroupLabel>Portal Wali Santri</SidebarGroupLabel>
            )}
            <ul className="space-y-1">
              {WALI_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-label={isCompact ? item.label : undefined}
                      title={isCompact ? item.label : undefined}
                      onClick={() => handleNavigate(item.id)}
                      className={cn(
                        'group relative flex w-full items-center gap-3 rounded-xl py-2.5 text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer',
                        isCompact ? 'justify-center px-2' : 'px-3',
                        active
                          ? 'border border-[#C6A66B]/45 bg-[#194B3C] text-[#FFFDF8] shadow-xs'
                          : 'border border-transparent text-[#E5DCCB] hover:bg-[#194B3C]/55 hover:text-[#FFFDF8]'
                      )}
                    >
                      {active && !isCompact && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#C6A66B]"
                        />
                      )}
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          active
                            ? 'text-[#C6A66B]'
                            : 'text-[#C9C2B0] group-hover:text-[#FFFDF8]'
                        )}
                      />
                      {!isCompact && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </SidebarGroup>
        )}
      </SidebarContent>

      {/* NavUser Profile Footer */}
      <SidebarFooter className="space-y-2">
        {!isCompact ? (
          <button
            type="button"
            onClick={() => handleNavigate(isAdmin ? 'profil' : 'wali-profil')}
            className="flex w-full items-center gap-2.5 rounded-xl border border-[#C6A66B]/20 bg-[#123D32]/70 px-2.5 py-2 text-left transition-colors hover:border-[#C6A66B]/45 hover:bg-[#194B3C]"
          >
            <UserAvatar
              name={user.nama_lengkap}
              src={user.foto_profil}
              seed={user.username}
              size="sm"
              alt={`Foto ${user.nama_lengkap}`}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-[#FFFDF8]">
                {user.nama_lengkap}
              </p>
              <p className="truncate text-[11px] text-[#C6A66B]">
                @{user.username} · {isAdmin ? 'Staf Admin' : 'Wali Santri'}
              </p>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleNavigate(isAdmin ? 'profil' : 'wali-profil')}
            title="Profil Saya"
            aria-label="Profil Saya"
            className="mx-auto flex items-center justify-center rounded-full p-0.5 transition-all hover:ring-2 hover:ring-[#C6A66B]"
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
          onClick={() => {
            setOpenMobile(false);
            onLogout();
          }}
          title={isCompact ? 'Keluar Akun' : undefined}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#C6A66B]/25 bg-[#123D32] px-3 py-2 text-xs font-semibold text-[#FFFDF8] transition-colors hover:border-[#C6A66B]/55 hover:bg-[#762F3B] cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          {!isCompact && <span>Keluar Akun</span>}
        </button>
      </SidebarFooter>
    </PrimitiveSidebar>
  );
}
