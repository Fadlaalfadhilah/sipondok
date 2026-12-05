import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent text-xs font-semibold whitespace-nowrap transition-all duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-[#C6A66B] active:translate-y-px disabled:pointer-events-none disabled:opacity-50 cursor-pointer [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-[#123D32] text-[#FFFDF8] border-[#194B3C] hover:bg-[#194B3C] dark:bg-[#C6A66B] dark:text-[#0B261F] dark:border-[#C6A66B] dark:hover:bg-[#D5B87E]',
        burgundy:
          'bg-[#762F3B] text-[#FFFDF8] border-[#8A3947] hover:bg-[#632530]',
        gold:
          'bg-[#C6A66B] text-[#123D32] border-[#B69354] hover:bg-[#D5B87E]',
        outline:
          'border-border bg-card text-foreground hover:border-[#C6A66B] hover:bg-secondary',
        secondary:
          'bg-secondary text-secondary-foreground border-border hover:bg-muted',
        ghost:
          'bg-transparent text-foreground hover:bg-secondary',
        destructive:
          'bg-[#762F3B]/10 text-[#762F3B] border-[#762F3B]/30 hover:bg-[#762F3B]/18 dark:bg-[#762F3B]/25 dark:text-[#F4D0D6]',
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
