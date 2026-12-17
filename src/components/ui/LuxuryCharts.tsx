import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from 'recharts';
import { motion, useReducedMotion } from 'motion/react';
import type { MonthlyChartPoint } from '../../types/sipondok';
import {
  formatRupiah,
  type MonthlySavingsPoint,
  type SantriDistributionSummary,
} from '../../utils/sipondokLogic';
import { Button } from './button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './card';
import {
  AnimatedChartTooltipContent,
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from './chart';
import { Tabs, TabsList, TabsTrigger } from './tabs';

function formatCompactAxis(value: number): string {
  if (value === 0) return '0';
  if (value >= 1_000_000) {
    const jt = value / 1_000_000;
    return `${Number.isInteger(jt) ? jt : jt.toFixed(1)} Jt`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)} Rb`;
  }
  return String(value);
}

/* ============================================================================
 * 1. GRAFIK PEMBAYARAN BULANAN VS TUNGGAKAN (RECHARTS)
 * ============================================================================ */
interface MonthlyPaymentsChartProps {
  data: MonthlyChartPoint[];
  isPreviewData?: boolean;
  range?: '3m' | '6m';
  onRangeChange?: (range: '3m' | '6m') => void;
  embedded?: boolean;
}

const paymentsChartConfig: ChartConfig = {
  pembayaran: {
    label: 'Pembayaran Sah',
    color: 'var(--chart-1)',
  },
  tunggakan: {
    label: 'Sisa Tunggakan',
    color: 'var(--chart-3)',
  },
};

export function MonthlyPaymentsChart({
  data,
  isPreviewData = false,
  range: controlledRange,
  onRangeChange,
  embedded = false,
}: MonthlyPaymentsChartProps) {
  const [internalRange, setInternalRange] = useState<'3m' | '6m'>('6m');
  const shouldReduceMotion = useReducedMotion();

  const range = controlledRange ?? internalRange;
  const setRange = (val: '3m' | '6m') => {
    if (onRangeChange) {
      onRangeChange(val);
    } else {
      setInternalRange(val);
    }
  };

  const visibleData = range === '3m' ? data.slice(-3) : data;
  const totalPembayaran = visibleData.reduce(
    (sum, item) => sum + item.pembayaran,
    0
  );
  const totalTunggakan = visibleData.reduce(
    (sum, item) => sum + item.tunggakan,
    0
  );

  const inner = (
    <>
      <CardHeader className="flex-wrap border-b border-border">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
            Realisasi Keuangan
          </p>
          <CardTitle className="mt-0.5">
            Grafik Pembayaran vs Tunggakan Bulanan
          </CardTitle>
          <CardDescription className="mt-0.5">
            Perbandingan pemasukan sah terhadap sisa tunggakan
            {isPreviewData && ' · Pratinjau'}
          </CardDescription>
        </div>

        <CardAction>
          <Tabs
            value={range}
            onValueChange={(v) => setRange(v as '3m' | '6m')}
          >
            <TabsList>
              <TabsTrigger value="3m">3 Bulan</TabsTrigger>
              <TabsTrigger value="6m">6 Bulan</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Ringkasan Periodik */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="institutional-inset px-4 py-3">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                style={{ backgroundColor: 'var(--chart-1)' }}
              />
              <span>Total Pemasukan ({range === '3m' ? '3 Bln' : '6 Bln'})</span>
            </div>
            <p className="mt-0.5 text-base font-bold text-foreground tabular-nums">
              {formatRupiah(totalPembayaran)}
            </p>
          </div>
          <div className="institutional-inset px-4 py-3">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                style={{ backgroundColor: 'var(--chart-3)' }}
              />
              <span>Akumulasi Sisa Tagihan</span>
            </div>
            <p className="mt-0.5 text-base font-bold text-[#762F3B] tabular-nums dark:text-[#E89AA6]">
              {formatRupiah(totalTunggakan)}
            </p>
          </div>
        </div>

        {/* Recharts BarChart */}
        <ChartContainer config={paymentsChartConfig} className="h-[240px]">
          <BarChart
            data={visibleData}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            barGap={6}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="bulan"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={52}
              tickFormatter={(v) => formatCompactAxis(Number(v))}
            />
            <ChartTooltip
              cursor={{ fill: 'rgba(198, 166, 107, 0.12)' }}
              content={
                <AnimatedChartTooltipContent
                  config={paymentsChartConfig}
                  formatValue="rupiah"
                />
              }
            />
            <Bar
              dataKey="pembayaran"
              name="Pembayaran Sah"
              fill="var(--color-pembayaran)"
              radius={[3, 3, 0, 0]}
              maxBarSize={32}
              isAnimationActive={!shouldReduceMotion}
            />
            <Bar
              dataKey="tunggakan"
              name="Sisa Tunggakan"
              fill="var(--color-tunggakan)"
              radius={[3, 3, 0, 0]}
              maxBarSize={32}
              isAnimationActive={!shouldReduceMotion}
            />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </>
  );

  if (embedded) {
    return <div className="flex h-full flex-col bg-transparent">{inner}</div>;
  }

  return <Card className="overflow-hidden rounded-2xl">{inner}</Card>;
}

/* ============================================================================
 * 2. GRAFIK PERKEMBANGAN TABUNGAN SANTRI (RECHARTS AREA CHART)
 * ============================================================================ */
interface SavingsGrowthChartProps {
  data: MonthlySavingsPoint[];
  totalSaldo: number;
  embedded?: boolean;
}

const savingsChartConfig: ChartConfig = {
  saldoKumulatif: {
    label: 'Saldo Kumulatif',
    color: '#123D32',
  },
  setoran: {
    label: 'Setoran',
    color: 'var(--chart-2)',
  },
  penarikan: {
    label: 'Penarikan',
    color: 'var(--chart-3)',
  },
};

export function SavingsGrowthChart({
  data,
  totalSaldo,
  embedded = false,
}: SavingsGrowthChartProps) {
  const shouldReduceMotion = useReducedMotion();
  const safeData = data.length > 0 ? data : [];
  const totalSetoran = safeData.reduce((s, d) => s + d.setoran, 0);
  const totalPenarikan = safeData.reduce((s, d) => s + d.penarikan, 0);

  const inner = (
    <>
      <CardHeader className="flex-wrap border-b border-border">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
            Uang Saku Santri
          </p>
          <CardTitle className="mt-0.5">Perkembangan Tabungan</CardTitle>
          <CardDescription className="mt-0.5">
            Akumulasi saldo serta arus setoran dan penarikan 6 bulan terakhir
          </CardDescription>
        </div>

        <div className="text-right">
          <p className="text-[11px] text-muted-foreground">Total Saldo</p>
          <p className="text-base font-bold text-primary tabular-nums">
            {formatRupiah(totalSaldo)}
          </p>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between space-y-4">
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="institutional-inset px-3.5 py-2.5">
            <span className="text-[11px] text-muted-foreground">
              Total Setoran
            </span>
            <p className="font-bold text-[#123D32] tabular-nums dark:text-[#98E2C6]">
              +{formatRupiah(totalSetoran)}
            </p>
          </div>
          <div className="institutional-inset px-3.5 py-2.5">
            <span className="text-[11px] text-muted-foreground">
              Total Penarikan
            </span>
            <p className="font-bold text-[#762F3B] tabular-nums dark:text-[#E89AA6]">
              -{formatRupiah(totalPenarikan)}
            </p>
          </div>
        </div>

        <ChartContainer config={savingsChartConfig} className="h-[220px]">
          <AreaChart
            data={safeData}
            margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient
                id="sipSavingsAreaGrad"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="5%" stopColor="#123D32" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#123D32" stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="bulan"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={52}
              tickFormatter={(v) => formatCompactAxis(Number(v))}
            />
            <ChartTooltip
              content={
                <AnimatedChartTooltipContent
                  config={savingsChartConfig}
                  formatValue="rupiah"
                />
              }
            />
            <Area
              type="monotone"
              dataKey="saldoKumulatif"
              name="Saldo Kumulatif"
              stroke="#123D32"
              strokeWidth={2.25}
              fill="url(#sipSavingsAreaGrad)"
              isAnimationActive={!shouldReduceMotion}
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </>
  );

  if (embedded) {
    return <div className="flex h-full flex-col bg-transparent">{inner}</div>;
  }

  return <Card className="overflow-hidden rounded-2xl">{inner}</Card>;
}

/* ============================================================================
 * 3. GRAFIK STATISTIK SANTRI (RECHARTS DONUT + SEBARAN KELAS)
 * ============================================================================ */
interface SantriStatsChartProps {
  summary: SantriDistributionSummary;
  onSelectSantri?: () => void;
  embedded?: boolean;
}

const santriChartConfig: ChartConfig = {
  Aktif: { label: 'Aktif', color: '#123D32' },
  Lulus: { label: 'Lulus', color: '#C6A66B' },
  Nonaktif: { label: 'Nonaktif', color: '#762F3B' },
};

export function SantriStatsChart({
  summary,
  onSelectSantri,
  embedded = false,
}: SantriStatsChartProps) {
  const shouldReduceMotion = useReducedMotion();

  const segments = [
    { name: 'Aktif', value: summary.aktif, color: '#123D32' },
    { name: 'Lulus', value: summary.lulus, color: '#C6A66B' },
    { name: 'Nonaktif', value: summary.nonaktif, color: '#762F3B' },
  ];

  const nonZeroSegments = segments.filter((s) => s.value > 0);
  const pieData =
    nonZeroSegments.length > 0
      ? nonZeroSegments
      : [{ name: 'Belum Ada', value: 1, color: '#DED4C1' }];

  const topClasses = summary.kelasBreakdown.slice(0, 5);
  const maxClassCount = Math.max(1, ...topClasses.map((k) => k.count));

  const inner = (
    <>
      <CardHeader className="flex-wrap border-b border-border">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
            Demografi Pesantren
          </p>
          <CardTitle className="mt-0.5">Statistik Santri</CardTitle>
          <CardDescription className="mt-0.5">
            Komposisi status kepesantrenan dan sebaran kelas aktif
          </CardDescription>
        </div>

        {onSelectSantri && (
          <CardAction>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onSelectSantri}
            >
              Direktori Santri
            </Button>
          </CardAction>
        )}
      </CardHeader>

      <CardContent className="grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
        {/* Recharts Donut */}
        <div className="flex flex-col items-center justify-center sm:col-span-5">
          <div className="relative h-40 w-40">
            <ChartContainer config={santriChartConfig} className="h-40 w-40">
              <PieChart>
                <ChartTooltip
                  content={
                    <AnimatedChartTooltipContent
                      config={santriChartConfig}
                      formatValue="number"
                      hideLabel
                    />
                  }
                />
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={44}
                  outerRadius={62}
                  paddingAngle={nonZeroSegments.length > 1 ? 2 : 0}
                  stroke="none"
                  isAnimationActive={!shouldReduceMotion}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-bold text-foreground tabular-nums">
                {summary.total}
              </span>
              <span className="text-[11px] text-muted-foreground">
                Santri
              </span>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
            {segments.map((seg) => (
              <span
                key={seg.name}
                className="inline-flex items-center gap-1.5 text-foreground"
              >
                <span
                  className="h-2.5 w-2.5 rounded-[2px]"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="text-muted-foreground">{seg.name}:</span>
                <strong className="tabular-nums">{seg.value}</strong>
              </span>
            ))}
          </div>
        </div>

        {/* Sebaran per Kelas */}
        <div className="space-y-3 sm:col-span-7">
          <p className="text-xs font-bold text-foreground">
            Sebaran Santri per Kelas
          </p>
          {topClasses.length === 0 ? (
            <p className="border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              Belum ada data kelas santri tercatat.
            </p>
          ) : (
            <div className="space-y-2.5">
              {topClasses.map((k, idx) => {
                const widthPct = Math.max(
                  10,
                  Math.round((k.count / maxClassCount) * 100)
                );
                return (
                  <div key={k.kelas} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">
                        Kelas {k.kelas}
                      </span>
                      <span className="font-bold text-primary tabular-nums">
                        {k.count} santri
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
                      <motion.div
                        initial={shouldReduceMotion ? false : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{
                          duration: shouldReduceMotion ? 0 : 0.55,
                          delay: shouldReduceMotion ? 0 : idx * 0.06,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        style={{
                          width: `${widthPct}%`,
                          transformOrigin: 'left',
                        }}
                        className="h-full rounded-full bg-gradient-to-r from-[#123D32] via-[#194B3C] to-[#C6A66B]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </>
  );

  if (embedded) {
    return <div className="flex h-full flex-col bg-transparent">{inner}</div>;
  }

  return <Card className="overflow-hidden rounded-2xl">{inner}</Card>;
}
