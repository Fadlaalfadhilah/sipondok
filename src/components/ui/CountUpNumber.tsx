import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { formatRupiah } from '../../utils/sipondokLogic';

interface CountUpNumberProps {
  value: number;
  format?: 'number' | 'rupiah';
  durationMs?: number;
  className?: string;
}

export function CountUpNumber({
  value,
  format = 'number',
  durationMs = 850,
  className = '',
}: CountUpNumberProps) {
  const shouldReduceMotion = useReducedMotion();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(
    shouldReduceMotion ? safeTarget : 0
  );

  useEffect(() => {
    if (shouldReduceMotion) {
      setDisplayValue(safeTarget);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const initial = 0;

    function tick(now: number) {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for dignified luxury deceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(initial + (safeTarget - initial) * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [safeTarget, durationMs, shouldReduceMotion]);

  const formatted =
    format === 'rupiah'
      ? formatRupiah(displayValue)
      : new Intl.NumberFormat('id-ID').format(displayValue);

  return <span className={`tabular-nums ${className}`}>{formatted}</span>;
}
