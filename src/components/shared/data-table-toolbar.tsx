'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Search, X, RotateCcw, ChevronDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useTranslations } from 'next-intl';

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterConfig {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  allLabel?: string;
}

export interface DataTableToolbarProps {
  searchPlaceholder?: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  filters?: FilterConfig[];
  activeFiltersCount?: number;
  onResetFilters?: () => void;
  // Batch selection support
  selectedCount?: number;
  onClearSelection?: () => void;
  batchActions?: React.ReactNode;
  // Extra right actions (e.g. Export Excel, Add New)
  actions?: React.ReactNode;
  className?: string;
}

export function DataTableToolbar({
  searchPlaceholder,
  searchValue,
  onSearchChange,
  filters = [],
  activeFiltersCount = 0,
  onResetFilters,
  selectedCount = 0,
  onClearSelection,
  batchActions,
  actions,
  className,
}: DataTableToolbarProps) {
  const t = useTranslations('common.toolbar');
  const [openFilterId, setOpenFilterId] = useState<string | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const isSearchActive = searchValue.trim().length > 0;
  const placeholderText = searchPlaceholder || t('searchPlaceholder');

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(event.target as Node)) {
        setOpenFilterId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenFilterId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div ref={toolbarRef} className={cn('space-y-3', className)}>
      {/* Batch Action Banner */}
      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--ad-border-strong,#e4e4e7)] bg-white px-4 py-2.5">
          <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--ad-fg,#2c2c2c)]">
            <span className="flex size-5 items-center justify-center rounded-full bg-[var(--ad-primary,#181818)] text-white text-xs font-semibold tabular-nums">
              {selectedCount}
            </span>
            <span>{t('selectedRows', { count: selectedCount })}</span>
            {onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                className="text-xs font-medium text-[var(--ad-muted,#6e6e73)] underline hover:text-[var(--ad-fg,#2c2c2c)] ml-1 cursor-pointer"
              >
                {t('clearSelection')}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">{batchActions}</div>
        </div>
      )}

      {/* Main Toolbar Controls */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {/* Custom Search Input */}
          <div className="relative w-full sm:w-48 xl:w-56">
            <Search
              className={cn(
                'pointer-events-none absolute inset-y-0 left-3.5 my-auto size-4 transition-colors',
                isSearchActive ? 'text-[var(--ad-fg,#2c2c2c)]' : 'text-[var(--ad-muted,#6e6e73)]'
              )}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={placeholderText}
              className={cn(
                'h-10 w-full rounded-xl border bg-white pl-10 text-sm text-[var(--ad-fg,#2c2c2c)] placeholder:text-[var(--ad-muted,#6e6e73)] outline-hidden transition-colors [&::-webkit-search-cancel-button]:appearance-none',
                isSearchActive ? 'pr-9' : 'pr-3.5',
                'border-[var(--ad-border-strong,#e4e4e7)] focus:border-[var(--ad-border-focus,#181818)] focus:ring-2 focus:ring-[var(--ad-ring-focus,rgba(24,24,24,0.12))]'
              )}
            />
            {isSearchActive && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute inset-y-0 right-1.5 my-auto flex size-7 items-center justify-center rounded-lg text-[var(--ad-muted,#6e6e73)] hover:bg-[var(--ad-item-hover,#f4f4f6)] hover:text-[var(--ad-fg,#2c2c2c)] transition-colors cursor-pointer"
                title={t('clearSearch')}
                aria-label={t('clearSearch')}
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Custom Popover Filter Dropdowns (replaces native browser select) */}
          {filters.map((f) => {
            const isOpen = openFilterId === f.id;
            const isFiltered = Boolean(f.value && f.value !== 'ALL');
            const defaultLabel = f.allLabel || t('allPrefix', { label: f.label.toLowerCase() });
            const activeOption = f.options.find((o) => o.value === f.value);
            const displayLabel = isFiltered && activeOption ? activeOption.label : defaultLabel;

            return (
              <div key={f.id} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenFilterId((prev) => (prev === f.id ? null : f.id))}
                  aria-expanded={isOpen}
                  aria-haspopup="listbox"
                  className={cn(
                    'inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border bg-white px-3 text-xs sm:text-sm outline-hidden cursor-pointer',
                    isOpen
                      ? 'border-[var(--ad-border-focus,#181818)] ring-2 ring-[var(--ad-ring-focus,rgba(24,24,24,0.12))]'
                      : isFiltered
                      ? 'border-[var(--ad-fg,#2c2c2c)]/30 bg-[var(--ad-bg,#f4f4f6)] font-medium text-[var(--ad-fg,#2c2c2c)]'
                      : 'border-[var(--ad-border-strong,#e4e4e7)] text-[var(--ad-fg,#2c2c2c)]'
                  )}
                >
                  <span className="text-[var(--ad-muted,#6e6e73)]">{f.label}:</span>
                  <span className="font-medium text-[var(--ad-fg,#2c2c2c)]">{displayLabel}</span>
                  <ChevronDown
                    className={cn(
                      'size-4 text-[var(--ad-muted,#6e6e73)] transition-transform duration-150',
                      isOpen && 'rotate-180'
                    )}
                    aria-hidden="true"
                  />
                </button>

                {isOpen && (
                  <div
                    role="listbox"
                    aria-label={f.label}
                    className="absolute left-0 top-12 z-40 min-w-[180px] rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-white p-1 shadow-[var(--ad-shadow-popover,0_10px_15px_-3px_rgb(0_0_0/0.1))]"
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={!isFiltered}
                      onClick={() => {
                        f.onChange('ALL');
                        setOpenFilterId(null);
                      }}
                      className={cn(
                        'flex h-9 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm transition-colors hover:bg-[var(--ad-item-hover,#f4f4f6)] cursor-pointer',
                        !isFiltered
                          ? 'font-medium text-[var(--ad-fg,#2c2c2c)]'
                          : 'text-[var(--ad-fg,#2c2c2c)]/80'
                      )}
                    >
                      <span className="truncate">{defaultLabel}</span>
                      {!isFiltered && <Check className="size-4 shrink-0" aria-hidden="true" />}
                    </button>

                    {f.options.map((opt) => {
                      const selected = f.value === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            f.onChange(opt.value);
                            setOpenFilterId(null);
                          }}
                          className={cn(
                            'flex h-9 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm transition-colors hover:bg-[var(--ad-item-hover,#f4f4f6)] cursor-pointer',
                            selected
                              ? 'font-medium text-[var(--ad-fg,#2c2c2c)]'
                              : 'text-[var(--ad-fg,#2c2c2c)]/80'
                          )}
                        >
                          <span className="truncate">{opt.label}</span>
                          {selected && <Check className="size-4 shrink-0" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Reset Filters Button */}
          {activeFiltersCount > 0 && onResetFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="h-10 rounded-xl px-3 text-xs font-medium text-[var(--ad-danger,#be123c)] hover:bg-[var(--ad-danger-bg,rgb(244_63_94/0.1))] hover:text-[var(--ad-danger,#be123c)] gap-1.5 cursor-pointer"
              title={t('resetFilters', { count: activeFiltersCount })}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>{t('resetFilters', { count: activeFiltersCount })}</span>
            </Button>
          )}
        </div>

        {/* Right: Primary / Export Action */}
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>
    </div>
  );
}
