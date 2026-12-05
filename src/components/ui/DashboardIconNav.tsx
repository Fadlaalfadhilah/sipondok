import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface DashboardIconNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  tone?: 'gold' | 'soft';
  onClick: () => void;
}

interface DashboardIconNavProps {
  eyebrow: string;
  title: string;
  description?: string;
  items: DashboardIconNavItem[];
  columnsClassName?: string;
  ariaLabel?: string;
}

export function DashboardIconNav({
  eyebrow,
  title,
  description,
  items,
  columnsClassName = 'grid-cols-4 sm:grid-cols-6',
  ariaLabel,
}: DashboardIconNavProps) {
  return (
    <section
      aria-label={ariaLabel ?? title}
      className="rounded-xl border border-border bg-card shadow-[0_2px_12px_-6px_rgba(18,61,50,0.08)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-baseline gap-2">
          <p className="shrink-0 text-[10px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
            {eyebrow}
          </p>
          <span aria-hidden="true" className="hidden text-muted-foreground sm:inline">
            ·
          </span>
          <h3 className="hidden truncate text-sm font-bold tracking-tight text-foreground sm:block">
            {title}
          </h3>
        </div>
        {description && (
          <p className="hidden text-[11px] text-muted-foreground md:block">
            {description}
          </p>
        )}
      </div>

      <div
        className={cn(
          'grid gap-x-2 gap-y-4 px-3 py-4 sm:gap-x-4 sm:gap-y-5 sm:px-6 sm:py-5',
          columnsClassName
        )}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isGold = item.tone === 'gold';

          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="group flex flex-col items-center justify-start gap-2 rounded-lg p-1 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6A66B] cursor-pointer"
            >
              <span
                className={cn(
                  'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-all duration-200 group-hover:-translate-y-0.5 group-hover:scale-105 group-active:scale-95',
                  isGold
                    ? 'border border-[#B5924E]/45 bg-gradient-to-br from-[#E2BE6E] to-[#C6A66B] text-[#123D32] shadow-[0_6px_14px_-4px_rgba(198,166,107,0.55)] group-hover:shadow-[0_10px_20px_-5px_rgba(198,166,107,0.68)]'
                    : 'border border-[#123D32]/10 bg-[#F4F8F5] text-[#123D32] shadow-[0_4px_12px_-3px_rgba(18,61,50,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] group-hover:border-[#C6A66B]/60 group-hover:bg-[#EBF3EE] group-hover:shadow-[0_8px_16px_-4px_rgba(18,61,50,0.16)] dark:border-[#C6A66B]/25 dark:bg-[#194B3C]/75 dark:text-[#F8F5ED] dark:shadow-[0_4px_12px_-3px_rgba(0,0,0,0.38)] dark:group-hover:border-[#C6A66B] dark:group-hover:bg-[#1F5A48]'
                )}
              >
                <Icon className="h-5 w-5 stroke-[1.8]" aria-hidden="true" />
              </span>

              <span className="line-clamp-2 max-w-[96px] text-[11px] font-semibold leading-tight text-foreground transition-colors group-hover:text-primary sm:text-xs">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
