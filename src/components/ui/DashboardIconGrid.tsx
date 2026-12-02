import type { LucideIcon } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { Tooltip } from './Tooltip';

export interface DashboardMenuTile {
  id: string;
  label: string;
  tooltipTitle: string;
  tooltipDescription: string;
  icon: LucideIcon;
  tone?: 'emerald' | 'crimson' | 'gold';
  onClick: () => void;
}

interface DashboardIconGridProps {
  items: DashboardMenuTile[];
  columnsDesktop?: 4 | 5;
  ariaLabel: string;
}

export function DashboardIconGrid({
  items,
  columnsDesktop = 5,
  ariaLabel,
}: DashboardIconGridProps) {
  const shouldReduceMotion = useReducedMotion();

  const gridClass =
    columnsDesktop === 5
      ? 'grid grid-cols-4 gap-x-1.5 gap-y-4 min-[400px]:gap-x-3 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-5'
      : 'grid grid-cols-4 gap-x-1.5 gap-y-4 min-[400px]:gap-x-3 sm:gap-x-6 sm:gap-y-7';

  return (
    <nav aria-label={ariaLabel} className={gridClass}>
      {items.map((item) => {
        const Icon = item.icon;
        const isCrimson = item.tone === 'crimson';
        const isGold = item.tone === 'gold';

        return (
          <Tooltip
            key={item.id}
            label={item.tooltipTitle}
            description={item.tooltipDescription}
          >
            {(triggerProps) => (
              <button
                type="button"
                {...triggerProps}
                onClick={item.onClick}
                className={`group flex min-h-[44px] min-w-0 w-full flex-col items-center justify-start rounded-2xl px-0.5 py-1 sm:p-1.5 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#09110e] ${
                  shouldReduceMotion
                    ? ''
                    : 'transition-transform duration-150 active:scale-95'
                }`}
              >
                <span
                  className={`flex h-12 w-12 min-[400px]:h-14 min-[400px]:w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl border shadow-xs ${
                    shouldReduceMotion
                      ? ''
                      : 'transition-all duration-150 group-hover:-translate-y-0.5 group-hover:shadow-md'
                  } ${
                    isCrimson
                      ? 'border-red-200/85 bg-red-50/85 text-red-700 group-hover:border-red-400 group-hover:bg-red-100/85 dark:border-red-800/60 dark:bg-red-950/45 dark:text-red-300 dark:group-hover:border-red-500 dark:group-hover:bg-red-900/50'
                      : isGold
                        ? 'border-amber-200/80 bg-amber-50/90 text-amber-700 group-hover:border-amber-400 group-hover:bg-amber-100/80 dark:border-amber-800/60 dark:bg-amber-950/45 dark:text-amber-300 dark:group-hover:border-amber-600 dark:group-hover:bg-amber-900/50'
                        : 'border-emerald-200/80 bg-emerald-50/90 text-emerald-700 group-hover:border-emerald-400 group-hover:bg-emerald-100/80 dark:border-emerald-800/60 dark:bg-emerald-950/55 dark:text-emerald-300 dark:group-hover:border-emerald-500 dark:group-hover:bg-emerald-900/60'
                  }`}
                >
                  <Icon
                    className="h-5 w-5 min-[400px]:h-6 min-[400px]:w-6 sm:h-7 sm:w-7 stroke-[1.8]"
                    aria-hidden="true"
                  />
                </span>
                <span
                  className={`mt-1.5 sm:mt-2 line-clamp-2 w-full max-w-[92px] text-[10px] min-[390px]:text-[11px] sm:text-xs font-medium leading-tight tracking-[-0.01em] sm:tracking-normal text-slate-700 dark:text-slate-200 ${
                    isCrimson
                      ? 'group-hover:text-red-700 dark:group-hover:text-red-300'
                      : 'group-hover:text-emerald-800 dark:group-hover:text-emerald-300'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            )}
          </Tooltip>
        );
      })}
    </nav>
  );
}
