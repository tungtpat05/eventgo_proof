import * as React from 'react';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

const buttonBaseStyles =
  'inline-flex items-center justify-center whitespace-nowrap rounded-xl text-sm font-medium transition-colors outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--cust-ring-focus,rgba(24,24,27,0.14))] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';

const buttonVariantStyles = {
  default:
    'bg-[var(--cust-primary,#18181b)] text-[var(--cust-primary-fg,#ffffff)] hover:bg-[var(--cust-primary-hover,#3f3f46)] shadow-2xs',
  brand:
    'bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] hover:bg-[var(--cust-brand-tile-hover,#d4e33c)] font-semibold shadow-2xs',
  destructive:
    'bg-[var(--cust-danger-bg,#fff1f2)] text-[var(--cust-danger,#be123c)] border border-[#fecdd3] hover:bg-[#ffe4e6]',
  outline:
    'border border-[var(--cust-border-strong,#e4e4e7)] bg-white text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-surface-hover,#f8f8fa)]',
  secondary:
    'bg-[var(--cust-secondary,#e7e8ec)] text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-secondary-hover,#d8dae0)]',
  ghost:
    'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-item-hover,#f1f1f3)] hover:text-[var(--cust-fg,#18181b)]',
  link: 'text-[var(--cust-fg,#18181b)] underline underline-offset-4 hover:opacity-80 p-0 h-auto',
  success:
    'bg-[var(--cust-success,#065f46)] text-white hover:opacity-90 shadow-2xs',
} as const;

const buttonSizeStyles = {
  default: 'h-10 px-4 py-2',
  sm: 'h-9 rounded-xl px-3 text-xs',
  lg: 'h-12 rounded-xl px-6 text-sm',
  icon: 'h-10 w-10',
} as const;

export type ButtonVariant = keyof typeof buttonVariantStyles;
export type ButtonSize = keyof typeof buttonSizeStyles;

export interface ButtonVariantsOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

export function buttonVariants({
  variant = 'default',
  size = 'default',
  className,
}: ButtonVariantsOptions = {}): string {
  return cn(buttonBaseStyles, buttonVariantStyles[variant], buttonSizeStyles[size], className);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', isLoading = false, children, disabled, ...props }, ref) => {
    return (
      <button
        className={buttonVariants({ variant, size, className })}
        ref={ref}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';
