import * as React from 'react';
import { ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import { cn } from '../../lib/utils';
import { formatRupiah } from '../../utils/sipondokLogic';

export type ChartConfig = Record<
  string,
  {
    label: string;
    color: string;
  }
>;

interface ChartContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  config: ChartConfig;
  children: React.ReactElement;
}

function ChartContainer({
  config,
  className,
  children,
  style,
  ...props
}: ChartContainerProps) {
  const cssVars = React.useMemo(() => {
    const vars: Record<string, string> = {};
    for (const [key, entry] of Object.entries(config)) {
      vars[`--color-${key}`] = entry.color;
    }
    return vars;
  }, [config]);

  return (
    <div
      data-slot="chart"
      style={{ ...cssVars, ...style } as React.CSSProperties}
      className={cn(
        'w-full min-w-0 text-xs [&_.recharts-cartesian-axis-tick_text]:fill-[var(--muted-foreground)] [&_.recharts-cartesian-grid_line]:stroke-[var(--border)]',
        className
      )}
      {...props}
    >
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

const ChartTooltip = RechartsTooltip;

interface TooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
  type?: string;
}

interface AnimatedChartTooltipContentProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  config?: ChartConfig;
  formatValue?: 'rupiah' | 'number';
  hideLabel?: boolean;
}

function AnimatedChartTooltipContent({
  active,
  payload,
  label,
  config,
  formatValue = 'rupiah',
  hideLabel = false,
}: AnimatedChartTooltipContentProps) {
  if (!active || !payload?.length) return null;
  const items = payload.filter(
    (item) => item.type !== 'none' && item.value !== undefined
  );
  if (!items.length) return null;

  return (
    <div className="min-w-40 rounded-xl border border-[#E5DCCB] bg-[#FFFDF8] px-3 py-2 text-xs text-popover-foreground shadow-lg dark:border-[#C6A66B]/25 dark:bg-[#123D32]">
      {!hideLabel && label && (
        <div className="mb-1.5 border-b border-border pb-1 font-bold text-primary">
          {label}
        </div>
      )}
      <div className="space-y-1">
        {items.map((item, index) => {
          const key = String(item.dataKey ?? item.name ?? index);
          const conf = config?.[key];
          const numVal = Number(item.value ?? 0);
          return (
            <div key={key} className="flex items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                style={{ backgroundColor: conf?.color ?? item.color }}
              />
              <span className="text-muted-foreground">
                {conf?.label ?? item.name}
              </span>
              <span className="ml-auto font-bold tabular-nums text-foreground">
                {formatValue === 'rupiah'
                  ? formatRupiah(numVal)
                  : numVal.toLocaleString('id-ID')}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export { ChartContainer, ChartTooltip, AnimatedChartTooltipContent };
