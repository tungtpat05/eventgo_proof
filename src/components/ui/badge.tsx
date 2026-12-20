import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'lime' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning';
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const variants: Record<string, string> = {
    default: 'bg-[var(--cust-secondary,#e7e8ec)] text-[var(--cust-fg,#18181b)] border-transparent',
    lime: 'bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] border-transparent font-semibold',
    secondary: 'bg-[#f4f4f5] text-[var(--cust-muted,#52525b)] border-transparent',
    destructive: 'bg-[var(--cust-danger-bg,#fff1f2)] text-[var(--cust-danger,#be123c)] border-[#fecdd3]',
    outline: 'bg-white text-[var(--cust-fg,#18181b)] border-[var(--cust-border-strong,#e4e4e7)]',
    success: 'bg-[var(--cust-success-bg,#ecfdf5)] text-[var(--cust-success,#065f46)] border-[#a7f3d0]',
    warning: 'bg-[var(--cust-warning-bg,#fffbeb)] text-[var(--cust-warning,#92400e)] border-[#fde68a]',
  };

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors',
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
