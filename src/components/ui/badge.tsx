import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-sm border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default:
          'border-[#123D32]/25 bg-[#123D32]/10 text-[#123D32] dark:border-[#C6A66B]/35 dark:bg-[#C6A66B]/15 dark:text-[#C6A66B]',
        emerald:
          'border-[#123D32]/25 bg-[#EDF5F1] text-[#123D32] dark:border-[#52A88B]/35 dark:bg-[#194B3C] dark:text-[#D5EFE4]',
        gold:
          'border-[#C6A66B]/55 bg-[#FBF6EA] text-[#7A591B] dark:border-[#C6A66B]/45 dark:bg-[#194B3C] dark:text-[#E5C98B]',
        destructive:
          'border-[#762F3B]/35 bg-[#FDF5F6] text-[#762F3B] dark:border-[#E89AA6]/35 dark:bg-[#762F3B]/30 dark:text-[#F4D0D6]',
        outline:
          'border-border bg-card text-foreground',
        secondary:
          'border-border bg-secondary text-secondary-foreground',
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
