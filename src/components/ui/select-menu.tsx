'use client';

import React, { useState, useRef, useEffect, useId } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export interface SelectMenuOption {
  value: string;
  label: string;
  description?: string;
}

export interface SelectMenuProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectMenuOption[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  size?: 'default' | 'sm' | 'lg';
}

export function SelectMenu({
  value,
  onValueChange,
  options,
  placeholder,
  disabled = false,
  id,
  'aria-label': ariaLabel,
  className,
  buttonClassName,
  menuClassName,
  size = 'default',
}: SelectMenuProps) {
  const t = useTranslations('common');
  const effectivePlaceholder = placeholder ?? t('actions.selectPlaceholder');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const controlId = id || generatedId;

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const sizeClass =
    size === 'sm' ? 'h-8 px-2.5 text-xs rounded-lg' : size === 'lg' ? 'h-11 px-3.5 text-sm rounded-xl' : 'h-10 px-3 text-sm rounded-xl';

  return (
    <div ref={rootRef} className={cn('relative w-full', className)}>
      <button
        id={controlId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={cn(
          'flex w-full items-center justify-between gap-2 border border-[var(--cust-border-strong,#e4e4e7)] bg-white text-left text-[var(--cust-fg,#18181b)] outline-hidden transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-[var(--cust-bg,#f4f4f6)]',
          open
            ? 'border-[var(--cust-border-focus,#18181b)] ring-2 ring-[var(--cust-ring-focus,rgba(24,24,27,0.14))]'
            : 'hover:bg-[var(--cust-surface-hover,#f8f8fa)]',
          sizeClass,
          buttonClassName
        )}
      >
        <span className={cn('truncate', !selectedOption && 'text-[var(--cust-muted,#52525b)]')}>
          {selectedOption ? selectedOption.label : effectivePlaceholder}
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-[var(--cust-muted,#52525b)] transition-transform duration-150',
            open && 'rotate-180'
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-labelledby={controlId}
          className={cn(
            'absolute left-0 z-50 mt-1.5 max-h-64 min-w-full overflow-y-auto rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white p-1 shadow-[var(--cust-shadow-popover)]',
            menuClassName
          )}
        >
          {options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-[var(--cust-muted,#52525b)]">—</div>
          ) : (
            options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onValueChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs sm:text-sm transition-colors cursor-pointer',
                    isSelected
                      ? 'bg-[var(--cust-tab-selected,#e7e8ec)] font-medium text-[var(--cust-fg,#18181b)]'
                      : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-item-hover,#f1f1f3)] hover:text-[var(--cust-fg,#18181b)]'
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{opt.label}</span>
                    {opt.description && (
                      <span className="block truncate text-[11px] text-[var(--cust-muted,#52525b)]">
                        {opt.description}
                      </span>
                    )}
                  </span>
                  {isSelected && (
                    <Check className="size-3.5 shrink-0 text-[var(--cust-fg,#18181b)]" aria-hidden="true" />
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
