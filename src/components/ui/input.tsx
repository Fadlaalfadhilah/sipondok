import * as React from 'react';
import { cn } from '../../lib/utils';

const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = 'text', ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    data-slot="input"
    className={cn(
      'flex h-10 w-full rounded-xl border border-[#E5DCCB] bg-[#FFFDF8] px-3.5 py-2 text-sm text-foreground transition-colors file:border-0 file:bg-transparent file:text-xs file:font-semibold placeholder:text-muted-foreground/75 focus-visible:border-[#123D32] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#123D32]/20 dark:border-[#C6A66B]/25 dark:bg-[#0B261F] dark:focus-visible:border-[#C6A66B] dark:focus-visible:ring-[#C6A66B]/25 disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export { Input };
