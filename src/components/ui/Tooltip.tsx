import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useReducedMotion } from 'motion/react';

interface TooltipProps {
  label: string;
  description?: string;
  placement?: 'top' | 'bottom';
  children: (triggerProps: {
    'aria-describedby': string | undefined;
    onMouseEnter: () => void;
    onMouseLeave: () => void;
    onFocus: () => void;
    onBlur: () => void;
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
  }) => ReactNode;
}

export function Tooltip({
  label,
  description,
  placement = 'top',
  children,
}: TooltipProps) {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const [shiftX, setShiftX] = useState(0);
  const timerRef = useRef<number | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const lastPointerTypeRef = useRef<string>('mouse');
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !tooltipRef.current) {
      setShiftX(0);
      return;
    }
    const tip = tooltipRef.current;
    const parent = tip.parentElement;
    if (!parent) return;
    const parentRect = parent.getBoundingClientRect();
    const center = parentRect.left + parentRect.width / 2;
    const halfWidth = tip.offsetWidth / 2;
    const pad = 12;
    const leftEdge = center - halfWidth;
    const rightEdge = center + halfWidth;
    let nextShift = 0;
    if (leftEdge < pad) {
      nextShift = pad - leftEdge;
    } else if (rightEdge > window.innerWidth - pad) {
      nextShift = window.innerWidth - pad - rightEdge;
    }
    setShiftX(nextShift);
  }, [open]);

  function clearPending() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function handleOpenDelayed() {
    if (lastPointerTypeRef.current === 'touch') return;
    clearPending();
    timerRef.current = window.setTimeout(() => {
      setOpen(true);
    }, 110);
  }

  function handleClose() {
    clearPending();
    setOpen(false);
    setShiftX(0);
  }

  return (
    <div className="relative inline-flex w-full min-w-0 flex-col items-center">
      {children({
        'aria-describedby': open ? tooltipId : undefined,
        onPointerDown: (e) => {
          lastPointerTypeRef.current = e.pointerType || 'mouse';
          if (e.pointerType === 'touch') {
            handleClose();
          }
        },
        onMouseEnter: () => {
          lastPointerTypeRef.current = 'mouse';
          handleOpenDelayed();
        },
        onMouseLeave: handleClose,
        onFocus: () => {
          if (lastPointerTypeRef.current === 'touch') return;
          clearPending();
          setOpen(true);
        },
        onBlur: handleClose,
      })}

      {open && (
        <div
          ref={tooltipRef}
          id={tooltipId}
          role="tooltip"
          style={{
            transform: `translateX(calc(-50% + ${shiftX}px))`,
          }}
          className={`pointer-events-none absolute left-1/2 z-40 w-max max-w-[min(220px,calc(100vw-24px))] rounded-xl border border-emerald-700/60 bg-slate-900 px-3 py-2 text-center shadow-lg dark:border-emerald-600/60 dark:bg-emerald-950 ${
            placement === 'top' ? 'bottom-full mb-2.5' : 'top-full mt-2.5'
          } ${
            shouldReduceMotion ? '' : 'animate-[fadeIn_120ms_ease-out]'
          }`}
        >
          <p className="text-[11px] font-semibold leading-snug text-white">
            {label}
          </p>
          {description && (
            <p className="mt-0.5 text-[10px] leading-snug text-emerald-100/85">
              {description}
            </p>
          )}
          <span
            aria-hidden="true"
            style={{
              transform: `translateX(calc(-50% - ${shiftX}px)) rotate(45deg)`,
            }}
            className={`absolute left-1/2 h-2 w-2 border-emerald-700/60 bg-slate-900 dark:border-emerald-600/60 dark:bg-emerald-950 ${
              placement === 'top'
                ? '-bottom-1 border-b border-r'
                : '-top-1 border-l border-t'
            }`}
          />
        </div>
      )}
    </div>
  );
}
