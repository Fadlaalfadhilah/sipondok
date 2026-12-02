import {
  BellRing,
  FileSpreadsheet,
  Home,
  LayoutDashboard,
  Menu,
  ReceiptText,
  Users,
  Wallet,
} from 'lucide-react';
import type { AppRoute, DbUserRole } from '../../types/sipondok';

interface MobileBottomNavProps {
  role: DbUserRole;
  activeRoute: AppRoute;
  onSelectRoute: (route: AppRoute) => void;
  onOpenDrawer: () => void;
}

export function MobileBottomNav({
  role,
  activeRoute,
  onSelectRoute,
  onOpenDrawer,
}: MobileBottomNavProps) {
  const adminItems: Array<{
    id: AppRoute;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
    { id: 'santri', label: 'Santri', icon: Users },
    { id: 'tunggakan', label: 'Tunggakan', icon: BellRing },
    { id: 'pembayaran', label: 'Bayar', icon: ReceiptText },
  ];

  const waliItems: Array<{
    id: AppRoute;
    label: string;
    icon: typeof Home;
  }> = [
    { id: 'wali-dashboard', label: 'Beranda', icon: Home },
    { id: 'wali-tunggakan', label: 'Tunggakan', icon: FileSpreadsheet },
    { id: 'wali-tabungan', label: 'Tabungan', icon: Wallet },
  ];

  const items = role === 'admin' ? adminItems : waliItems;

  return (
    <nav
      aria-label="Navigasi cepat mobile"
      className="fixed inset-x-0 bottom-0 z-30 flex h-14 items-center justify-around border-t border-slate-200 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm lg:hidden dark:border-slate-800 dark:bg-slate-900/95"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeRoute === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectRoute(item.id)}
            className={`relative flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 text-[10px] sm:text-[11px] font-medium transition-colors ${
              active
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute top-0 h-0.5 w-7 rounded-full bg-[#c81e1e] dark:bg-red-400"
              />
            )}
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="max-w-full truncate leading-tight">
              {item.label}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={onOpenDrawer}
        className="flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 text-[10px] sm:text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
      >
        <Menu className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="max-w-full truncate leading-tight">Menu</span>
      </button>
    </nav>
  );
}
