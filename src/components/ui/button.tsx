import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-transparent text-xs font-semibold whitespace-nowrap transition-colors duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-[#123D32]/35 dark:focus-visible:ring-[#C6A66B]/45 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 cursor-pointer [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-[#123D32] text-[#FFFDF8] border-[#C6A66B]/35 shadow-xs hover:bg-[#194B3C]',
        burgundy:
          'bg-[#762F3B] text-[#FFFDF8] border-[#C6A66B]/25 shadow-xs hover:bg-[#5E232D]',
        gold:
          'bg-[#C6A66B] text-[#0B261F] border-[#C6A66B]/50 shadow-xs hover:bg-[#B89558]',
        outline:
          'border-[#E5DCCB] bg-[#FFFDF8] text-[#252822] hover:border-[#C6A66B]/60 hover:bg-[#F2ECE0] dark:border-[#C6A66B]/25 dark:bg-[#123D32] dark:text-[#FFFDF8] dark:hover:bg-[#16473A]',
        secondary:
          'bg-[#F2ECE0] text-[#252822] border-[#E5DCCB] hover:bg-[#E8DFCE] dark:bg-[#16473A] dark:text-[#FFFDF8] dark:border-[#C6A66B]/25 dark:hover:bg-[#194B3C]',
        ghost:
          'bg-transparent text-foreground hover:bg-[#F2ECE0] dark:hover:bg-[#16473A]',
        destructive:
          'bg-[#762F3B]/10 text-[#762F3B] border-[#762F3B]/30 hover:bg-[#762F3B]/18 dark:bg-[#762F3B]/25 dark:text-[#E89AA6]',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 px-3 text-xs',
        lg: 'h-10 px-5 text-sm',
        icon: 'h-9 w-9 p-0',
        'icon-sm': 'h-8 w-8 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = 'Button';

export { Button, buttonVariants };
