import { useState } from 'react';
import type { MonthlyChartPoint } from '../../types/sipondok';
import { formatRupiah } from '../../utils/sipondokLogic';

interface PaymentArrearsChartProps {
  data: MonthlyChartPoint[];
  isPreviewData?: boolean;
}

export function PaymentArrearsChart({
  data,
  isPreviewData = false,
}: PaymentArrearsChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [range, setRange] = useState<'6m' | '3m'>('6m');

  const visibleData = range === '3m' ? data.slice(-3) : data;
  const maxVal = Math.max(
    1000000,
    ...visibleData.flatMap((d) => [d.pembayaran, d.tunggakan])
  );

  const activePoint =
    hoveredIdx !== null && visibleData[hoveredIdx]
      ? visibleData[hoveredIdx]
      : visibleData[visibleData.length - 1];

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Grafik Pembayaran &amp; Tunggakan
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Perbandingan realisasi pembayaran masuk terhadap sisa tunggakan bulanan
            {isPreviewData && ' · Data contoh preview UI'}
          </p>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setRange('3m');
              setHoveredIdx(null);
            }}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              range === '3m'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            3 Bulan
          </button>
          <button
            type="button"
            onClick={() => {
              setRange('6m');
              setHoveredIdx(null);
            }}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              range === '6m'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            6 Bulan
          </button>
        </div>
      </div>

      {/* Ringkasan Hover Interaktif */}
      {activePoint && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-800/60">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            Periode {activePoint.bulan} 2026
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-emerald-700 dark:bg-emerald-500" />
              Pembayaran:{' '}
              <strong className="font-mono">{formatRupiah(activePoint.pembayaran)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-amber-500" />
              Tunggakan:{' '}
              <strong className="font-mono">{formatRupiah(activePoint.tunggakan)}</strong>
            </span>
          </div>
        </div>
      )}

      {/* Bar Chart SVG Responsif & Interaktif */}
      <div className="mt-5 min-w-0">
        <div
          className={`grid ${
            range === '3m' ? 'grid-cols-3' : 'grid-cols-6'
          } gap-1.5 sm:gap-4 items-end h-48 pt-4`}
        >
          {visibleData.map((point, idx) => {
            const payPct = Math.max(6, Math.round((point.pembayaran / maxVal) * 100));
            const arrPct = Math.max(4, Math.round((point.tunggakan / maxVal) * 100));
            const isHovered = hoveredIdx === idx;

            return (
              <button
                key={point.bulan}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                className={`group flex h-full min-w-0 flex-col justify-end rounded-lg px-1 sm:px-1.5 pb-1 pt-2 text-center transition-colors focus:outline-none ${
                  isHovered
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex h-36 w-full items-end justify-center gap-1 sm:gap-1.5">
                  <div
                    style={{ height: `${payPct}%` }}
                    className="w-3 sm:w-5 rounded-t-md bg-emerald-700 transition-all duration-200 group-hover:bg-emerald-600 dark:bg-emerald-600 dark:group-hover:bg-emerald-500"
                    title={`Pembayaran ${point.bulan}: ${formatRupiah(point.pembayaran)}`}
                  />
                  <div
                    style={{ height: `${arrPct}%` }}
                    className="w-3 sm:w-5 rounded-t-md bg-amber-500/90 transition-all duration-200 group-hover:bg-amber-400"
                    title={`Tunggakan ${point.bulan}: ${formatRupiah(point.tunggakan)}`}
                  />
                </div>
                <span className="mt-2 block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400">
                  {point.bulan}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
