import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

interface ModalDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: 'drawer' | 'modal';
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}

export function ModalDrawer({
  open,
  onClose,
  title,
  subtitle,
  variant = 'drawer',
  size = 'lg',
  children,
}: ModalDrawerProps) {
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 z-50 flex ${
            variant === 'drawer'
              ? 'justify-end'
              : 'items-center justify-center overflow-y-auto p-3 sm:p-5'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
            className="fixed inset-0 bg-black/55"
            onClick={onClose}
            aria-hidden="true"
          />

          {variant === 'drawer' ? (
            <motion.div
              initial={shouldReduceMotion ? false : { x: 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={shouldReduceMotion ? undefined : { x: 40, opacity: 0 }}
              transition={{
                duration: shouldReduceMotion ? 0 : 0.22,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative z-10 flex h-full w-full flex-col border-l border-[#E5DCCB] bg-[#FFFDF8] text-card-foreground shadow-2xl dark:border-[#C6A66B]/25 dark:bg-[#123D32] sm:max-w-xl"
            >
              <div aria-hidden="true" className="pondok-accent-line h-[2px] w-full shrink-0" />
              <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-bold leading-snug text-foreground">
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="mt-0.5 text-xs text-muted-foreground break-words">
                      {subtitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup panel"
                  className="shrink-0 rounded-xl border border-transparent p-1.5 text-muted-foreground transition-colors hover:border-[#E5DCCB] hover:bg-secondary hover:text-foreground dark:hover:border-[#C6A66B]/30"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 sm:p-6">{children}</div>
            </motion.div>
          ) : (
            <motion.div
              initial={shouldReduceMotion ? false : { scale: 0.96, y: 8, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={shouldReduceMotion ? undefined : { scale: 0.97, y: 6, opacity: 0 }}
              transition={{
                duration: shouldReduceMotion ? 0 : 0.2,
                ease: [0.22, 1, 0.36, 1],
              }}
              className={`relative z-10 my-auto w-full overflow-hidden rounded-2xl border border-[#E5DCCB] bg-[#FFFDF8] text-card-foreground shadow-2xl dark:border-[#C6A66B]/25 dark:bg-[#123D32] ${
                size === 'sm'
                  ? 'max-w-sm'
                  : size === 'md'
                    ? 'max-w-md'
                    : 'max-w-lg'
              }`}
            >
              <div aria-hidden="true" className="pondok-accent-line h-[2px] w-full" />
              <div
                className={`flex items-start justify-between gap-3 border-b border-border ${
                  size === 'md' || size === 'sm'
                    ? 'px-4 py-3 sm:px-5'
                    : 'px-5 py-4 sm:px-6'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <h2
                    className={`font-bold leading-snug text-foreground ${
                      size === 'md' || size === 'sm' ? 'text-base' : 'text-lg'
                    }`}
                  >
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="mt-0.5 text-xs text-muted-foreground break-words">
                      {subtitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup modal"
                  className="shrink-0 rounded-xl border border-transparent p-1.5 text-muted-foreground transition-colors hover:border-[#E5DCCB] hover:bg-secondary hover:text-foreground dark:hover:border-[#C6A66B]/30"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div
                className={`overflow-y-auto ${
                  size === 'md' || size === 'sm'
                    ? 'max-h-[72vh] p-4'
                    : 'max-h-[80vh] p-5 sm:p-6'
                }`}
              >
                {children}
              </div>
            </motion.div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
}
