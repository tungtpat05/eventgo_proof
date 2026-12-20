import * as React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  helperText?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, error, helperText, id, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    const describedByIds = [
      error ? errorId : null,
      helperText ? helperId : null,
      ariaDescribedBy,
    ]
      .filter(Boolean)
      .join(' ') || undefined;

    return (
      <div className="w-full">
        <input
          id={inputId}
          type={type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByIds}
          className={cn(
            'flex h-10 w-full rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-3.5 py-2 text-sm text-[var(--cust-fg,#18181b)] transition-colors placeholder:text-[var(--cust-muted,#52525b)]/75 outline-hidden focus-visible:border-[var(--cust-border-focus,#18181b)] focus-visible:ring-2 focus-visible:ring-[var(--cust-ring-focus,rgba(24,24,27,0.14))] disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-[var(--cust-bg,#f4f4f6)]',
            error && 'border-[#be123c] focus-visible:ring-[#be123c]/15 focus-visible:border-[#be123c]',
            className
          )}
          ref={ref}
          {...props}
        />
        {helperText && !error && (
          <p id={helperId} className="mt-1.5 text-xs text-[var(--cust-muted,#52525b)]">
            {helperText}
          </p>
        )}
        {error && (
          <p id={errorId} role="alert" className="mt-1.5 text-xs text-[#be123c] font-medium">
            {error}
          </p>
        )}
      </div>
    );
  }
);
Input.displayName = 'Input';
