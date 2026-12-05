import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { PanelLeft } from 'lucide-react';
import { cn } from '../../lib/utils';

interface SidebarContextValue {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  openMobile: boolean;
  setOpenMobile: React.Dispatch<React.SetStateAction<boolean>>;
  isMobile: boolean;
  toggleSidebar: () => void;
}

const SidebarContext = React.createContext<SidebarContextValue | null>(null);

export function useSidebar(): SidebarContextValue {
  const ctx = React.useContext(SidebarContext);
  if (!ctx) {
    throw new Error('useSidebar must be used within a SidebarProvider');
  }
  return ctx;
}

interface SidebarProviderProps {
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export function SidebarProvider({
  defaultOpen = true,
  children,
}: SidebarProviderProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [openMobile, setOpenMobile] = React.useState(false);
  const [isMobile, setIsMobile] = React.useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );

  React.useEffect(() => {
    function handleResize() {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile) setOpenMobile(false);
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const toggleSidebar = React.useCallback(() => {
    if (isMobile) {
      setOpenMobile((prev) => !prev);
    } else {
      setOpen((prev) => !prev);
    }
  }, [isMobile]);

  const value = React.useMemo(
    () => ({
      open,
      setOpen,
      openMobile,
      setOpenMobile,
      isMobile,
      toggleSidebar,
    }),
    [open, openMobile, isMobile, toggleSidebar]
  );

  return (
    <SidebarContext.Provider value={value}>
      <div
        data-slot="sidebar-wrapper"
        className="flex min-h-screen w-full bg-background text-foreground"
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

interface SidebarProps {
  children: React.ReactNode;
  className?: string;
}

export function Sidebar({ children, className }: SidebarProps) {
  const { open, openMobile, setOpenMobile } = useSidebar();
  const shouldReduceMotion = useReducedMotion();

  React.useEffect(() => {
    if (!openMobile) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenMobile(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openMobile, setOpenMobile]);

  return (
    <>
      {/* Desktop Fixed Rail / Expanded Sidebar */}
      <aside
        data-slot="sidebar"
        data-state={open ? 'expanded' : 'collapsed'}
        className={cn(
          'hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col border-r border-[var(--sidebar-border)] bg-[var(--sidebar)] text-[var(--sidebar-foreground)] transition-[width] duration-250 ease-out',
          open ? 'lg:w-64' : 'lg:w-[72px]',
          className
        )}
      >
        {children}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {openMobile && (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Navigasi SIPONDOK"
          >
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
              className="fixed inset-0 bg-[#0B261F]/70 backdrop-blur-[2px]"
              onClick={() => setOpenMobile(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={shouldReduceMotion ? false : { x: -280 }}
              animate={{ x: 0 }}
              exit={shouldReduceMotion ? undefined : { x: -280 }}
              transition={{
                duration: shouldReduceMotion ? 0 : 0.22,
                ease: [0.22, 1, 0.36, 1],
              }}
              className={cn(
                'relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[var(--sidebar-border)] bg-[var(--sidebar)] text-[var(--sidebar-foreground)]',
                className
              )}
            >
              {children}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

export function SidebarInset({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { open } = useSidebar();
  return (
    <div
      data-slot="sidebar-inset"
      className={cn(
        'flex min-h-screen min-w-0 flex-1 flex-col transition-[padding] duration-250 ease-out',
        open ? 'lg:pl-64' : 'lg:pl-[72px]',
        className
      )}
    >
      <div className="flex min-h-screen min-w-0 flex-1 flex-col bg-background lg:m-2 lg:min-h-[calc(100vh-1rem)] lg:border lg:border-border lg:bg-background">
        {children}
      </div>
    </div>
  );
}

export function SidebarTrigger({
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { toggleSidebar, open, isMobile } = useSidebar();
  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label={
        isMobile
          ? 'Buka menu navigasi'
          : open
            ? 'Ciutkan sidebar'
            : 'Perluas sidebar'
      }
      title={
        isMobile
          ? 'Buka menu navigasi'
          : open
            ? 'Ciutkan sidebar'
            : 'Perluas sidebar'
      }
      className={cn(
        'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:border-[#C6A66B] hover:bg-secondary cursor-pointer',
        className
      )}
      {...props}
    >
      <PanelLeft className="h-4 w-4" />
    </button>
  );
}

export function SidebarHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn('shrink-0 border-b border-[var(--sidebar-border)]', className)}
      {...props}
    />
  );
}

export function SidebarContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn('flex-1 overflow-y-auto px-2.5 py-3', className)}
      {...props}
    />
  );
}

export function SidebarFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn(
        'shrink-0 border-t border-[var(--sidebar-border)] bg-black/15 p-3',
        className
      )}
      {...props}
    />
  );
}

export function SidebarGroup({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-group"
      className={cn('py-1.5', className)}
      {...props}
    />
  );
}

export function SidebarGroupLabel({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="sidebar-group-label"
      className={cn(
        'px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#C6A66B]/85',
        className
      )}
      {...props}
    />
  );
}
