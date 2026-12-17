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
      className="luxury-card rounded-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-baseline gap-2">
          <p className="shrink-0 text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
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
          const isAccent = item.tone === 'gold';

          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="group flex flex-col items-center justify-start gap-2 rounded-xl p-1.5 text-center transition-colors hover:bg-[#F2ECE0]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6A66B]/60 dark:hover:bg-[#194B3C]/60 cursor-pointer"
            >
              <span
                className={cn(
                  'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-all duration-200 group-hover:-translate-y-0.5 group-hover:scale-105 group-active:scale-95',
                  isAccent
                    ? 'border border-[#C6A66B]/45 bg-[#123D32] text-[#C6A66B] shadow-sm dark:bg-[#194B3C]'
                    : 'border border-[#E5DCCB] bg-[#F2ECE0] text-[#123D32] shadow-xs group-hover:border-[#C6A66B] group-hover:bg-[#FFFDF8] group-hover:text-[#0B261F] dark:border-[#C6A66B]/20 dark:bg-[#16473A] dark:text-[#F8F5ED] dark:group-hover:border-[#C6A66B]/50 dark:group-hover:bg-[#194B3C] dark:group-hover:text-[#C6A66B]'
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
