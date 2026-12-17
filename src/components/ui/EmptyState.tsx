import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="flex h-13 w-13 items-center justify-center rounded-2xl border border-[#E5DCCB] bg-[#F2ECE0] text-[#123D32] dark:border-[#C6A66B]/25 dark:bg-[#0B261F] dark:text-[#C6A66B]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-bold text-foreground">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="luxury-btn-emerald mt-5 inline-flex items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
