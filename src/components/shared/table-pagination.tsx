'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

export interface TablePaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemsPerPage?: number;
  onPageChange: (page: number) => void;
  itemName?: string;
  className?: string;
  variant?: 'default' | 'neutral';
}

export function TablePagination({
  currentPage,
  totalPages,
  totalItems,
  itemsPerPage = 8,
  onPageChange,
  itemName,
  className,
  variant = 'default',
}: TablePaginationProps) {
  const t = useTranslations('common.pagination');
  if (totalItems === 0) return null;

  const startItem = Math.min(totalItems, (currentPage - 1) * itemsPerPage + 1);
  const endItem = Math.min(totalItems, currentPage * itemsPerPage);
  const displayItemName = itemName || t('defaultItemName');

  // Smart page numbers calculation with ellipsis
  const getPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    const pages: (number | string)[] = [];

    if (currentPage <= 4) {
      for (let i = 1; i <= 5; i++) pages.push(i);
      pages.push('...');
      pages.push(totalPages);
    } else if (currentPage >= totalPages - 3) {
      pages.push(1);
      pages.push('...');
      for (let i = totalPages - 4; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      pages.push('...');
      pages.push(currentPage - 1);
      pages.push(currentPage);
      pages.push(currentPage + 1);
      pages.push('...');
      pages.push(totalPages);
    }

    return pages;
  };

  const pageNumbers = getPageNumbers();

  const isNeutral = variant === 'neutral';

  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-3.5 text-xs',
        isNeutral
          ? 'border-t border-[var(--ad-border,#f0f0f3)] text-[var(--ad-muted,#6e6e73)] bg-white'
          : 'border-t border-[var(--cust-border,#f0f0f3)] text-[var(--cust-muted,#52525b)] bg-white',
        className
      )}
    >
      <div>
        {t('showing', {
          start: startItem,
          end: endItem,
          total: totalItems,
          item: displayItemName,
        })}
      </div>

      <div className="flex items-center gap-1 self-end sm:self-auto">
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8 text-slate-600 border-slate-200 hover:bg-slate-100 disabled:opacity-40"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          title={t('prevPage')}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        {pageNumbers.map((p, idx) => {
          if (p === '...') {
            return (
              <span
                key={`ellipsis-${idx}`}
                className="h-8 w-6 flex items-center justify-center text-slate-400 font-semibold select-none"
              >
                ...
              </span>
            );
          }

          const pageNum = Number(p);
          const isActive = pageNum === currentPage;

          return (
            <button
              key={pageNum}
              type="button"
              onClick={() => onPageChange(pageNum)}
              className={cn(
                'h-8 min-w-[32px] px-2 rounded-lg text-xs font-medium transition-colors select-none cursor-pointer',
                isActive
                  ? isNeutral
                    ? 'bg-[var(--ad-primary,#181818)] text-[var(--ad-primary-fg,#ffffff)] font-semibold'
                    : 'bg-[var(--cust-primary,#18181b)] text-white font-semibold'
                  : isNeutral
                  ? 'text-[var(--ad-muted,#6e6e73)] hover:bg-[var(--ad-item-hover,#f4f4f6)] hover:text-[var(--ad-fg,#2c2c2c)]'
                  : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-item-hover,#f1f1f3)] hover:text-[var(--cust-fg,#18181b)]'
              )}
            >
              {pageNum}
            </button>
          );
        })}

        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8 text-slate-600 border-slate-200 hover:bg-slate-100 disabled:opacity-40"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          title={t('nextPage')}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
