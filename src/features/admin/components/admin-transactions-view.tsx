'use client';

import React, { useState, useEffect } from 'react';
import type { ExtendedTransaction } from '@/features/admin/queries/admin-queries';
import { TransactionStatus } from '@/domain/enums';
import { formatDateTime } from '@/lib/utils';
import { Download, RotateCcw, FilterX, ChevronDown, Check } from 'lucide-react';
import { TablePagination } from '@/components/shared/table-pagination';
import { DataTableToolbar } from '@/components/shared/data-table-toolbar';
import { useTranslations } from 'next-intl';

export interface AdminTransactionsViewProps {
  initialTransactions: ExtendedTransaction[];
}

export function AdminTransactionsView({ initialTransactions }: AdminTransactionsViewProps) {
  const t = useTranslations('admin.transactions');
  const [transactions, setTransactions] = useState<ExtendedTransaction[]>(initialTransactions);

  useEffect(() => {
    setTransactions(initialTransactions);
  }, [initialTransactions]);

  const ITEMS_PER_PAGE = 8;
  const [currentPage, setCurrentPage] = useState(1);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterPlan, setFilterPlan] = useState<string>('ALL');
  const [filterProvider, setFilterProvider] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterTime, setFilterTime] = useState<string>('ALL');
  const [mobileStatusOpen, setMobileStatusOpen] = useState(false);

  const activeFiltersCount =
    (searchQuery.trim() ? 1 : 0) +
    (filterPlan !== 'ALL' ? 1 : 0) +
    (filterProvider !== 'ALL' ? 1 : 0) +
    (filterStatus !== 'ALL' ? 1 : 0) +
    (filterTime !== 'ALL' ? 1 : 0);

  const resetAllFilters = () => {
    setSearchQuery('');
    setFilterPlan('ALL');
    setFilterProvider('ALL');
    setFilterStatus('ALL');
    setFilterTime('ALL');
    setCurrentPage(1);
  };

  const matchesTimeFilter = (createdAtDate: Date | string, filter: string): boolean => {
    if (filter === 'ALL') return true;
    const d = new Date(createdAtDate);
    const now = new Date();

    if (filter === 'TODAY') {
      return (
        d.getDate() === now.getDate() &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear()
      );
    }
    if (filter === 'LAST_7_DAYS') {
      const diff = now.getTime() - d.getTime();
      return diff >= 0 && diff <= 7 * 24 * 60 * 60 * 1000;
    }
    if (filter === 'LAST_30_DAYS') {
      const diff = now.getTime() - d.getTime();
      return diff >= 0 && diff <= 30 * 24 * 60 * 60 * 1000;
    }
    if (filter === 'THIS_MONTH') {
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }
    return true;
  };

  const filtered = transactions.filter((txn) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchCode = txn.transactionCode?.toLowerCase().includes(q);
      const matchName = txn.userFullName?.toLowerCase().includes(q);
      const matchEmail = txn.userEmail?.toLowerCase().includes(q);
      if (!matchCode && !matchName && !matchEmail) return false;
    }
    if (filterPlan !== 'ALL') {
      if (filterPlan === 'PAID') {
        if (txn.amount <= 0) return false;
      } else if (txn.plan !== filterPlan) {
        return false;
      }
    }
    if (filterProvider !== 'ALL' && txn.provider !== filterProvider) return false;
    if (filterStatus !== 'ALL' && txn.status !== filterStatus) return false;
    if (!matchesTimeFilter(txn.createdAt, filterTime)) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paginatedTransactions = filtered.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  const handleExportExcel = async () => {
    if (filtered.length === 0) {
      alert(t('excelNoDataAlert'));
      return;
    }

    const data = filtered.map((item, idx) => ({
      [t('colSTT')]: idx + 1,
      [t('colExcelOrder')]: item.transactionCode,
      [t('colExcelCustomer')]: item.userFullName,
      [t('colExcelEmail')]: item.userEmail,
      [t('colExcelPlan')]: item.plan,
      [t('colExcelAmount')]: item.amount,
      [t('colExcelMethod')]: item.provider === 'PAYOS_VIETQR' ? 'VietQR PayOS' : t('transferManual'),
      [t('colExcelStatus')]: item.status,
      [t('colExcelCreatedAt')]: formatDateTime(item.createdAt),
      [t('colExcelPaidAt')]: item.paidAt ? formatDateTime(item.paidAt) : t('unpaid'),
      [t('colExcelNotes')]: item.notes || '',
    }));

    const XLSX = await import('xlsx');
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Giao_Dich');
    XLSX.writeFile(wb, `EventGo_Transactions_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const statusTabs = [
    { value: 'ALL', label: t('allTab'), count: transactions.length },
    {
      value: TransactionStatus.SUCCESS,
      label: t('statusSuccess'),
      count: transactions.filter((x) => x.status === TransactionStatus.SUCCESS).length,
    },
    {
      value: TransactionStatus.PENDING,
      label: t('statusPending'),
      count: transactions.filter((x) => x.status === TransactionStatus.PENDING).length,
    },
    {
      value: TransactionStatus.CANCELLED,
      label: t('statusCancelled'),
      count: transactions.filter((x) => x.status === TransactionStatus.CANCELLED).length,
    },
    {
      value: TransactionStatus.REFUNDED,
      label: t('statusRefunded'),
      count: transactions.filter((x) => x.status === TransactionStatus.REFUNDED).length,
    },
  ];

  const getStatusLabel = (status: TransactionStatus | string) => {
    switch (status) {
      case TransactionStatus.SUCCESS:
        return t('statusSuccess');
      case TransactionStatus.PENDING:
        return t('statusPending');
      case TransactionStatus.CANCELLED:
        return t('statusCancelled');
      case TransactionStatus.REFUNDED:
        return t('statusRefunded');
      default:
        return String(status);
    }
  };

  const renderStatusPill = (status: TransactionStatus) => (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--ad-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--ad-neutral-fg)]">
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      <span>{getStatusLabel(status)}</span>
    </span>
  );

  const activeStatusLabel =
    statusTabs.find((tab) => tab.value === filterStatus)?.label || t('allTab');

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ad-fg)]">{t('title')}</h1>
        </div>
        <span className="text-xs font-medium tabular-nums text-[var(--ad-muted)]">
          {t('totalTxns', { count: filtered.length })}
        </span>
      </div>

      {/* Boxed Status Tabs (>= sm) & Labeled Status Popover (< sm) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t('filterStatus')}
          className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] p-1"
        >
          {statusTabs.map((tab) => {
            const active = filterStatus === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFilterStatus(tab.value);
                  setCurrentPage(1);
                }}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--ad-tab-selected)] font-semibold text-[var(--ad-fg)]'
                    : 'text-[var(--ad-muted)] hover:text-[var(--ad-fg)]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums ${
                    active ? 'text-[var(--ad-fg)]/80' : 'text-[var(--ad-muted)]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="sm:hidden relative w-fit">
          <button
            type="button"
            onClick={() => setMobileStatusOpen((prev) => !prev)}
            aria-expanded={mobileStatusOpen}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3.5 text-sm"
          >
            <span className="text-[var(--ad-muted)]">{t('filterStatus')}:</span>
            <span className="font-medium text-[var(--ad-fg)]">{activeStatusLabel}</span>
            <ChevronDown className="size-4 text-[var(--ad-muted)]" aria-hidden="true" />
          </button>

          {mobileStatusOpen && (
            <div className="absolute left-0 top-12 z-40 w-52 rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface-overlay)] p-1 shadow-[var(--ad-shadow-popover)]">
              {statusTabs.map((tab) => {
                const active = filterStatus === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => {
                      setFilterStatus(tab.value);
                      setCurrentPage(1);
                      setMobileStatusOpen(false);
                    }}
                    className={`flex h-9 w-full items-center justify-between rounded-xl px-3 text-sm hover:bg-[var(--ad-item-hover)] cursor-pointer ${
                      active ? 'font-medium text-[var(--ad-fg)]' : 'text-[var(--ad-fg)]/80'
                    }`}
                  >
                    <span>
                      {tab.label} ({tab.count})
                    </span>
                    {active && <Check className="size-4" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <DataTableToolbar
        searchPlaceholder={t('searchPlaceholder')}
        searchValue={searchQuery}
        onSearchChange={(v) => {
          setSearchQuery(v);
          setCurrentPage(1);
        }}
        filters={[
          {
            id: 'plan',
            label: t('filterPlan'),
            value: filterPlan,
            onChange: (v) => {
              setFilterPlan(v);
              setCurrentPage(1);
            },
            options: [
              { value: 'FREE', label: t('tierFree') },
              { value: 'STARTER', label: t('tierStarter') },
              { value: 'PRO', label: t('tierPro') },
            ],
            allLabel: t('allPlans'),
          },
          {
            id: 'provider',
            label: t('filterProvider'),
            value: filterProvider,
            onChange: (v) => {
              setFilterProvider(v);
              setCurrentPage(1);
            },
            options: [{ value: 'PAYOS_VIETQR', label: 'VietQR PayOS' }],
            allLabel: t('allGateways'),
          },
          {
            id: 'time',
            label: t('filterTime'),
            value: filterTime,
            onChange: (v) => {
              setFilterTime(v);
              setCurrentPage(1);
            },
            options: [
              { value: 'TODAY', label: t('filterToday') },
              { value: 'LAST_7_DAYS', label: t('filterLast7Days') },
              { value: 'LAST_30_DAYS', label: t('filterLast30Days') },
              { value: 'THIS_MONTH', label: t('filterThisMonth') },
            ],
            allLabel: t('allTimes'),
          },
        ]}
        activeFiltersCount={activeFiltersCount}
        onResetFilters={resetAllFilters}
        actions={
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filtered.length === 0}
            className="inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3.5 text-sm font-medium text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-btn-hover)] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="size-4 shrink-0" aria-hidden="true" />
            <span>{t('exportExcel', { count: filtered.length })}</span>
          </button>
        }
      />

      {/* Desktop Data Table (>= sm) */}
      <div className="hidden sm:block overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--ad-border)] text-xs font-medium text-[var(--ad-muted)]">
                <th className="py-3 px-4 whitespace-nowrap">{t('colCode')}</th>
                <th className="py-3 px-3">{t('colCustomer')}</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">{t('colPlanAmount')}</th>
                <th className="py-3 px-3 whitespace-nowrap">{t('colMethod')}</th>
                <th className="py-3 px-3 whitespace-nowrap">{t('colStatus')}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{t('colTime')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ad-border)]">
              {paginatedTransactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-3 px-4 font-mono text-xs font-semibold whitespace-nowrap text-[var(--ad-fg)]">
                    {tx.transactionCode}
                  </td>
                  <td className="py-3 px-3 min-w-0 max-w-[200px]">
                    <p className="truncate font-medium text-[var(--ad-fg)]">{tx.userFullName}</p>
                    <p className="truncate text-xs text-[var(--ad-muted)] mt-0.5">{tx.userEmail}</p>
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <span className="font-semibold tabular-nums text-[var(--ad-fg)]">
                      {tx.amount.toLocaleString('vi-VN')} {tx.currency}
                    </span>
                    <span className="ml-1.5 inline-block rounded-full bg-[var(--ad-bg)] px-2 py-0.5 text-xs font-medium text-[var(--ad-muted)]">
                      {tx.plan}
                    </span>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-xs text-[var(--ad-muted)]">
                    {tx.provider === 'PAYOS_VIETQR' ? 'VietQR PayOS' : t('transferManual')}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">{renderStatusPill(tx.status)}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap text-xs tabular-nums text-[var(--ad-muted)]">
                    <p className="text-[var(--ad-fg)]">{formatDateTime(tx.createdAt)}</p>
                    {tx.paidAt && (
                      <p className="mt-0.5 text-[var(--ad-muted)]">
                        {t('paidAt', { date: formatDateTime(tx.paidAt) })}
                      </p>
                    )}
                  </td>
                </tr>
              ))}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-16 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FilterX className="size-8 text-[var(--ad-muted)]" aria-hidden="true" />
                      <p className="text-sm font-semibold text-[var(--ad-fg)]">
                        {t('noTransactionsFound')}
                      </p>
                      <p className="text-xs text-[var(--ad-muted)] max-w-sm">
                        {t('noTransactionsHelp')}
                      </p>
                      {activeFiltersCount > 0 && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3 text-xs font-medium text-[var(--ad-fg)] hover:bg-[var(--ad-btn-hover)] cursor-pointer"
                        >
                          <RotateCcw className="size-3.5" aria-hidden="true" />
                          <span>{t('clearAllFilters', { count: activeFiltersCount })}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          variant="neutral"
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filtered.length}
          itemsPerPage={ITEMS_PER_PAGE}
          onPageChange={setCurrentPage}
          itemName={t('itemName')}
        />
      </div>

      {/* Mobile Stacked List (< sm) */}
      <div className="sm:hidden overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] divide-y divide-[var(--ad-border)]">
        {paginatedTransactions.map((tx) => (
          <div key={tx.id} className="p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-xs font-semibold text-[var(--ad-fg)]">
                  {tx.transactionCode}
                </p>
                <p className="mt-0.5 truncate text-xs text-[var(--ad-muted)]">{tx.userFullName}</p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums whitespace-nowrap text-[var(--ad-fg)]">
                {tx.amount.toLocaleString('vi-VN')} {tx.currency}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              {renderStatusPill(tx.status)}
              <span className="text-xs tabular-nums text-[var(--ad-muted)]">
                {formatDateTime(tx.createdAt)}
              </span>
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--ad-fg)]">{t('noTransactionsFound')}</p>
            <p className="text-xs text-[var(--ad-muted)]">{t('noTransactionsHelp')}</p>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3 text-xs font-medium text-[var(--ad-fg)] hover:bg-[var(--ad-btn-hover)] cursor-pointer"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{t('clearAllFilters', { count: activeFiltersCount })}</span>
              </button>
            )}
          </div>
        )}

        <TablePagination
          variant="neutral"
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filtered.length}
          itemsPerPage={ITEMS_PER_PAGE}
          onPageChange={setCurrentPage}
          itemName={t('itemName')}
        />
      </div>
    </div>
  );
}
