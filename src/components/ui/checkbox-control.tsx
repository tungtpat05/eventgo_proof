'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CheckboxControlProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function CheckboxControl({
  checked,
  onCheckedChange,
  label,
  disabled = false,
  id,
  className,
}: CheckboxControlProps) {
  return (
    <button
      id={id}
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onCheckedChange(!checked)}
      className={cn(
        'inline-flex items-center gap-2.5 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--cust-ring-focus,rgba(24,24,27,0.14))] rounded-lg py-1',
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-4.5 shrink-0 items-center justify-center rounded-md border transition-colors',
          checked
            ? 'border-[var(--cust-primary,#18181b)] bg-[var(--cust-primary,#18181b)] text-white'
            : 'border-[var(--cust-border-strong,#e4e4e7)] bg-white hover:border-[#a1a1aa]'
        )}
      >
        {checked && <Check className="size-3 stroke-[2.5]" />}
      </span>
      {label && (
        <span className="text-xs sm:text-sm font-medium text-[var(--cust-fg,#18181b)]">
          {label}
        </span>
      )}
    </button>
  );
}
