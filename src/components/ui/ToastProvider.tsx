import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  title: string;
  message?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const shouldReduceMotion = useReducedMotion();

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, message, variant }: Omit<ToastItem, 'id'>) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, title, message, variant }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}

      <div
        aria-live="polite"
        aria-label="Notifikasi sistem"
        className="pointer-events-none fixed bottom-20 left-3 right-3 z-[60] flex flex-col gap-2 sm:left-auto sm:bottom-5 sm:right-5 sm:w-full sm:max-w-sm"
      >
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              role="status"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-xl ${
                t.variant === 'success'
                  ? 'border-[#194B3C]/45 bg-[#FFFDF8] text-[#252822] dark:border-[#C6A66B]/45 dark:bg-[#123D32] dark:text-[#F8F5ED]'
                  : t.variant === 'error'
                    ? 'border-[#762F3B]/55 bg-[#FFFDF8] text-[#252822] dark:border-[#A14A58]/70 dark:bg-[#2A1418] dark:text-[#F8F5ED]'
                    : 'border-[#C6A66B]/60 bg-[#FFFDF8] text-[#252822] dark:border-[#C6A66B]/45 dark:bg-[#123D32] dark:text-[#F8F5ED]'
              }`}
            >
              {t.variant === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#194B3C] dark:text-[#C6A66B]" />
              ) : t.variant === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#762F3B] dark:text-[#E89AA6]" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#C6A66B]" />
              )}

              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold">{t.title}</p>
                {t.message && (
                  <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    {t.message}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Tutup notifikasi"
                className="rounded-md p-1 text-[#5A5C52] hover:bg-[#F2ECE0] hover:text-[#252822] dark:text-[#C9C2B0] dark:hover:bg-[#194B3C]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast harus digunakan di dalam ToastProvider');
  }
  return ctx;
}
