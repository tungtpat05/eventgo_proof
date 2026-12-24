'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { ExtendedTransaction } from '@/features/admin/queries/admin-queries';
import { reviewManualTransactionAction } from '@/features/admin/actions/admin-actions';
import type { ManualTransactionDecision } from '@/features/admin/lib/manual-transaction-review';
import { TransactionStatus } from '@/domain/enums';
import { cn, formatDateTime } from '@/lib/utils';
import {
  Download,
  RotateCcw,
  FilterX,
  ChevronDown,
  Check,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { TablePagination } from '@/components/shared/table-pagination';
import { DataTableToolbar } from '@/components/shared/data-table-toolbar';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { useTranslations } from 'next-intl';

export interface AdminTransactionsViewProps {
  initialTransactions: ExtendedTransaction[];
}

interface ReviewTarget {
  txn: ExtendedTransaction;
  decision: ManualTransactionDecision;
}

export function AdminTransactionsView({ initialTransactions }: AdminTransactionsViewProps) {
  const t = useTranslations('admin.transactions');
  const router = useRouter();
  const transactions = initialTransactions;

  const ITEMS_PER_PAGE = 8;
  const [currentPage, setCurrentPage] = useState(1);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterPlan, setFilterPlan] = useState<string>('ALL');
  const [filterProvider, setFilterProvider] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterTime, setFilterTime] = useState<string>('ALL');
  const [mobileStatusOpen, setMobileStatusOpen] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3500);
  };

  const openReviewDialog = (txn: ExtendedTransaction, decision: ManualTransactionDecision) => {
    setReviewTarget({ txn, decision });
    setReviewNotes('');
    setReviewError(null);
  };

  const closeReviewDialog = () => {
    if (isSubmitting) return;
    setReviewTarget(null);
    setReviewNotes('');
    setReviewError(null);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || isSubmitting) return;

    const trimmedNotes = reviewNotes.trim();
    if (reviewTarget.decision === 'REJECT' && !trimmedNotes) {
      setReviewError(t('rejectReasonRequired'));
      return;
    }

    setIsSubmitting(true);
    setReviewError(null);

    try {
      await reviewManualTransactionAction(
        reviewTarget.txn.id,
        reviewTarget.decision,
        trimmedNotes || undefined
      );
      const code = reviewTarget.txn.transactionCode;
      const decision = reviewTarget.decision;
      setReviewTarget(null);
      setReviewNotes('');
      showToast(
        decision === 'APPROVE'
          ? t('approveSuccessToast', { code })
          : t('rejectSuccessToast', { code })
      );
      router.refresh();
    } catch (err: unknown) {
      setReviewError(err instanceof Error ? err.message : t('reviewErrorFallback'));
    } finally {
      setIsSubmitting(false);
    }
  };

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
      value: TransactionStatus.FAILED,
      label: t('statusFailed'),
      count: transactions.filter((x) => x.status === TransactionStatus.FAILED).length,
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
      case TransactionStatus.FAILED:
        return t('statusFailed');
      case TransactionStatus.CANCELLED:
        return t('statusCancelled');
      case TransactionStatus.REFUNDED:
        return t('statusRefunded');
      default:
        return String(status);
    }
  };

  const renderStatusPill = (status: TransactionStatus) => {
    const isFailed = status === TransactionStatus.FAILED;
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
          isFailed
            ? 'bg-[var(--ad-error-bg)] text-[var(--ad-error-text)]'
            : 'bg-[var(--ad-neutral-bg)] text-[var(--ad-neutral-fg)]'
        )}
      >
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
        <span>{getStatusLabel(status)}</span>
      </span>
    );
  };

  const renderPendingActions = (tx: ExtendedTransaction) => {
    if (tx.status !== TransactionStatus.PENDING) {
      return <span className="text-xs text-[var(--ad-muted)]" aria-hidden="true">—</span>;
    }

    return (
      <div className="inline-flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => openReviewDialog(tx, 'APPROVE')}
          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[var(--ad-primary)] px-2.5 text-xs font-medium text-[var(--ad-primary-fg)] transition-colors hover:bg-[var(--ad-primary-hover)]"
        >
          <Check className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t('approveBtn')}</span>
        </button>
        <button
          type="button"
          onClick={() => openReviewDialog(tx, 'REJECT')}
          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-2.5 text-xs font-medium text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-btn-hover)]"
        >
          <X className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t('rejectBtn')}</span>
        </button>
      </div>
    );
  };

  const activeStatusLabel =
    statusTabs.find((tab) => tab.value === filterStatus)?.label || t('allTab');

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-[var(--ad-primary)] px-4 py-3 text-xs text-[var(--ad-primary-fg)] shadow-[var(--ad-shadow-modal)] sm:text-sm"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}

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
                <th className="py-3 px-3 text-right whitespace-nowrap">{t('colTime')}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{t('colActions')}</th>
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
                  <td className="py-3 px-3 text-right whitespace-nowrap text-xs tabular-nums text-[var(--ad-muted)]">
                    <p className="text-[var(--ad-fg)]">{formatDateTime(tx.createdAt)}</p>
                    {tx.paidAt && (
                      <p className="mt-0.5 text-[var(--ad-muted)]">
                        {t('paidAt', { date: formatDateTime(tx.paidAt) })}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {renderPendingActions(tx)}
                  </td>
                </tr>
              ))}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-16 text-center">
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
          <div key={tx.id} className="p-4 space-y-2.5">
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
            {tx.status === TransactionStatus.PENDING && (
              <div className="flex items-center justify-end gap-2 pt-1">
                {renderPendingActions(tx)}
              </div>
            )}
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

      {/* Manual Review Confirmation Dialog */}
      {reviewTarget && (
        <Dialog
          open={!!reviewTarget}
          onOpenChange={(open) => {
            if (!open) closeReviewDialog();
          }}
        >
          <DialogContent className="sm:max-w-md rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-white p-6">
            <form onSubmit={handleSubmitReview}>
              <DialogHeader>
                <DialogTitle className="text-base font-semibold text-[#2c2c2c]">
                  {reviewTarget.decision === 'APPROVE'
                    ? t('approveDialogTitle')
                    : t('rejectDialogTitle')}
                </DialogTitle>
                <DialogDescription className="text-xs text-[#6e6e73] mt-1">
                  {reviewTarget.decision === 'APPROVE'
                    ? t('approveDialogDesc', {
                        plan: reviewTarget.txn.plan,
                        amount: `${reviewTarget.txn.amount.toLocaleString('vi-VN')} ${reviewTarget.txn.currency}`,
                        customer: reviewTarget.txn.userFullName,
                        code: reviewTarget.txn.transactionCode,
                      })
                    : t('rejectDialogDesc', {
                        code: reviewTarget.txn.transactionCode,
                        customer: reviewTarget.txn.userFullName,
                        amount: `${reviewTarget.txn.amount.toLocaleString('vi-VN')} ${reviewTarget.txn.currency}`,
                      })}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-3">
                {reviewError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[var(--ad-error-border,#ffc9c9)] bg-[var(--ad-error-bg,#fef2f2)] px-3 py-2.5 text-xs text-[var(--ad-error-text,#c10007)]"
                  >
                    <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{reviewError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="manual-review-notes"
                    className="block text-xs font-medium text-[#2c2c2c] mb-1.5"
                  >
                    {reviewTarget.decision === 'APPROVE'
                      ? t('auditNoteLabel')
                      : t('rejectReasonLabel')}
                  </label>
                  <textarea
                    id="manual-review-notes"
                    rows={3}
                    value={reviewNotes}
                    disabled={isSubmitting}
                    onChange={(e) => {
                      setReviewNotes(e.target.value);
                      if (reviewError) setReviewError(null);
                    }}
                    placeholder={
                      reviewTarget.decision === 'APPROVE'
                        ? t('auditNotePlaceholder')
                        : t('rejectReasonPlaceholder')
                    }
                    className="w-full rounded-xl border border-[#e4e4e7] bg-white px-3.5 py-2.5 text-sm text-[#2c2c2c] placeholder:text-[#6e6e73] outline-hidden focus:border-[#181818] focus:ring-2 focus:ring-black/10 disabled:opacity-60"
                  />
                </div>
              </div>

              <DialogFooter className="flex sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeReviewDialog}
                  disabled={isSubmitting}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-[#e4e4e7] bg-white px-4 text-sm font-medium text-[#2c2c2c] hover:bg-[#f1f1f3] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {t('cancelBtn')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#181818] px-4 text-sm font-medium text-white hover:bg-[#3f3f46] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                  <span>
                    {reviewTarget.decision === 'APPROVE'
                      ? t('confirmApproveBtn')
                      : t('confirmRejectBtn')}
                  </span>
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
