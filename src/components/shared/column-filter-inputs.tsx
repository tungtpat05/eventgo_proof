'use client';

import React from 'react';
import { Search, X, Filter } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';
import { SelectMenu } from '@/components/ui/select-menu';

export interface ColumnSearchInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}

export function ColumnSearchInput({
  value,
  onChange,
  placeholder,
  className,
}: ColumnSearchInputProps) {
  const t = useTranslations('common.filters');
  const isFiltered = Boolean(value && value.trim().length > 0);
  const placeholderText = placeholder || t('searchPlaceholder');

  return (
    <div className={cn('relative w-full min-w-[120px]', className)}>
      <Search
        className={cn(
          'absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 transition-colors pointer-events-none',
          isFiltered ? 'text-[var(--cust-fg,#18181b)]' : 'text-[var(--cust-muted,#52525b)]'
        )}
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholderText}
        className={cn(
          'w-full h-8 pl-8 pr-7 text-xs rounded-lg border transition-all text-[var(--cust-fg,#18181b)] placeholder:text-[var(--cust-muted,#52525b)]/75 font-normal focus:outline-none focus:ring-2',
          isFiltered
            ? 'border-[var(--cust-fg,#18181b)] bg-[var(--cust-surface,#ffffff)] ring-2 ring-[var(--cust-fg,#18181b)]/10'
            : 'border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] focus:border-[var(--cust-fg,#18181b)] focus:ring-[var(--cust-fg,#18181b)]/10'
        )}
      />
      {isFiltered && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)] p-0.5 rounded transition-colors cursor-pointer"
          title={t('clearSearch')}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

export interface ColumnSelectOption {
  value: string;
  label: string;
}

export interface ColumnSelectProps {
  value: string;
  onChange: (val: string) => void;
  options: ColumnSelectOption[];
  allLabel?: string;
  className?: string;
}

export function ColumnSelect({
  value,
  onChange,
  options,
  allLabel,
  className,
}: ColumnSelectProps) {
  const t = useTranslations('common.filters');
  const isFiltered = Boolean(value && value !== 'ALL' && value !== '');
  const displayAllLabel = allLabel || t('allOption');

  const menuOptions = [
    { value: 'ALL', label: displayAllLabel },
    ...options,
  ];

  return (
    <div className={cn('w-full min-w-[120px]', className)}>
      <SelectMenu
        size="sm"
        value={value || 'ALL'}
        onValueChange={onChange}
        options={menuOptions}
        buttonClassName={cn(
          'font-normal',
          isFiltered && 'border-[var(--cust-fg,#18181b)] font-medium'
        )}
      />
    </div>
  );
}

export interface ColumnHeaderTitleProps {
  label: string;
  isFiltered?: boolean;
  className?: string;
}

export function ColumnHeaderTitle({
  label,
  isFiltered = false,
  className,
}: ColumnHeaderTitleProps) {
  const t = useTranslations('common.filters');

  return (
    <div className={cn('flex items-center gap-1.5 font-semibold text-[var(--cust-fg,#18181b)]', className)}>
      <span>{label}</span>
      {isFiltered && (
        <span
          className="inline-flex items-center justify-center p-0.5 rounded-full bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] text-[10px]"
          title={t('filterApplied')}
        >
          <Filter className="h-2.5 w-2.5" />
        </span>
      )}
    </div>
  );
}
