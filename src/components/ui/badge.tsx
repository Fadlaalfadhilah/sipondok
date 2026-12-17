import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default:
          'border-[#194B3C]/25 bg-[#194B3C]/10 text-[#123D32] dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/50 dark:text-[#C6A66B]',
        emerald:
          'border-[#194B3C]/25 bg-[#194B3C]/10 text-[#123D32] dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/50 dark:text-[#D5EFE4]',
        gold:
          'border-[#C6A66B]/50 bg-[#C6A66B]/18 text-[#8C6D32] dark:border-[#C6A66B]/40 dark:bg-[#C6A66B]/18 dark:text-[#C6A66B]',
        destructive:
          'border-[#762F3B]/35 bg-[#762F3B]/10 text-[#762F3B] dark:border-[#762F3B]/45 dark:bg-[#762F3B]/25 dark:text-[#E89AA6]',
        outline:
          'border-[#E5DCCB] bg-[#FFFDF8] text-foreground dark:border-[#C6A66B]/25 dark:bg-[#0B261F]',
        secondary:
          'border-[#E5DCCB] bg-[#F2ECE0] text-secondary-foreground dark:border-[#C6A66B]/20 dark:bg-[#16473A]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
