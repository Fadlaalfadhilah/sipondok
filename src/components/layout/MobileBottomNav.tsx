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
import { useSidebar } from '../ui/sidebar';

interface MobileBottomNavProps {
  role: DbUserRole;
  activeRoute: AppRoute;
  onSelectRoute: (route: AppRoute) => void;
}

export function MobileBottomNav({
  role,
  activeRoute,
  onSelectRoute,
}: MobileBottomNavProps) {
  const { setOpenMobile } = useSidebar();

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
      className="fixed inset-x-0 bottom-0 z-30 flex h-14 items-center justify-around border-t border-[#E5DCCB] bg-[#FFFDF8] px-1 pb-[env(safe-area-inset-bottom)] shadow-sm dark:border-[#C6A66B]/20 dark:bg-[#0B261F] lg:hidden"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeRoute === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectRoute(item.id)}
            className={`relative flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] sm:text-[11px] font-semibold transition-colors ${
              active
                ? 'text-[#123D32] dark:text-[#C6A66B]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[2.5px] w-7 rounded-full bg-[#123D32] dark:bg-[#C6A66B]"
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
        onClick={() => setOpenMobile(true)}
        className="flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 text-[10px] sm:text-[11px] font-semibold text-muted-foreground hover:text-foreground"
      >
        <Menu className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="max-w-full truncate leading-tight">Menu</span>
      </button>
    </nav>
  );
}
