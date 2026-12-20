'use client';

import React from 'react';
import { Transaction, TransactionStatus } from '@/domain/entities';
import { Badge } from '@/components/ui/badge';
import { formatDateTime } from '@/lib/utils';
import { CreditCard, CheckCircle2, Clock, XCircle, AlertCircle } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';

interface TransactionHistoryTableProps {
  transactions: Transaction[];
}

export function TransactionHistoryTable({ transactions }: TransactionHistoryTableProps) {
  const t = useTranslations('billing.transactions');
  const locale = useLocale();

  if (transactions.length === 0) {
    return (
      <div className="text-center py-10 bg-[var(--cust-surface,#ffffff)] rounded-2xl border border-[var(--cust-border,#e4e4e7)] p-6">
        <CreditCard className="h-9 w-9 text-[var(--cust-muted,#52525b)]/40 mx-auto mb-2" />
        <p className="text-sm font-medium text-[var(--cust-fg,#18181b)]">{t('empty')}</p>
        <p className="text-xs text-[var(--cust-muted,#52525b)] mt-1">{t('emptyDesc')}</p>
      </div>
    );
  }

  const getStatusBadge = (status: TransactionStatus) => {
    switch (status) {
      case TransactionStatus.SUCCESS:
        return (
          <Badge variant="success" className="gap-1 text-xs">
            <CheckCircle2 className="h-3 w-3" />
            {t('statusSuccess')}
          </Badge>
        );
      case TransactionStatus.PENDING:
        return (
          <Badge variant="warning" className="gap-1 text-xs">
            <Clock className="h-3 w-3" />
            {t('statusPending')}
          </Badge>
        );
      case TransactionStatus.CANCELLED:
        return (
          <Badge variant="secondary" className="gap-1 text-xs">
            <XCircle className="h-3 w-3" />
            {t('statusCancelled')}
          </Badge>
        );
      case TransactionStatus.REFUNDED:
        return (
          <Badge variant="outline" className="gap-1 text-xs">
            <AlertCircle className="h-3 w-3" />
            {t('statusRefunded')}
          </Badge>
        );
      default:
        return (
          <Badge variant="destructive" className="gap-1 text-xs">
            <XCircle className="h-3 w-3" />
            {t('statusFailed')}
          </Badge>
        );
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)]">
      {/* Mobile Card List (< md) */}
      <div className="md:hidden divide-y divide-[var(--cust-border,#e4e4e7)]">
        {transactions.map((txn) => (
          <div key={txn.id} className="p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-[var(--cust-fg,#18181b)]">
                {txn.transactionCode}
              </span>
              {getStatusBadge(txn.status)}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[var(--cust-muted,#52525b)]">
                {txn.plan} • {txn.provider === 'PAYOS_VIETQR' ? t('gatewayPayos') : t('gatewayTransfer')}
              </span>
              <span className="font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                {txn.amount.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN')} {txn.currency}
              </span>
            </div>
            <div className="text-[11px] text-[var(--cust-muted,#52525b)]">
              <span>{formatDateTime(txn.createdAt, locale)}</span>
              {txn.paidAt && (
                <span className="ml-2 text-emerald-700 font-medium">
                  • {t('paidAt', { time: formatDateTime(txn.paidAt, locale) })}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/70 text-[var(--cust-muted,#52525b)] font-semibold">
              <th className="py-3 px-4">{t('thOrderCode')}</th>
              <th className="py-3 px-4">{t('thPlan')}</th>
              <th className="py-3 px-4">{t('thAmount')}</th>
              <th className="py-3 px-4">{t('thGateway')}</th>
              <th className="py-3 px-4">{t('thStatus')}</th>
              <th className="py-3 px-4">{t('thTime')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--cust-border,#e4e4e7)]">
            {transactions.map((txn) => (
              <tr key={txn.id} className="hover:bg-[var(--cust-hover,#f0f0f3)]/40 transition-colors">
                <td className="py-3 px-4 font-mono font-medium text-[var(--cust-fg,#18181b)]">
                  {txn.transactionCode}
                </td>
                <td className="py-3 px-4">
                  <span className="inline-flex items-center rounded-full bg-[var(--cust-surface-2,#f1f1f3)] px-2.5 py-0.5 text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                    {txn.plan}
                  </span>
                </td>
                <td className="py-3 px-4 font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                  {txn.amount.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN')} {txn.currency}
                </td>
                <td className="py-3 px-4 text-[var(--cust-muted,#52525b)]">
                  {txn.provider === 'PAYOS_VIETQR' ? t('gatewayPayos') : t('gatewayTransfer')}
                </td>
                <td className="py-3 px-4">{getStatusBadge(txn.status)}</td>
                <td className="py-3 px-4 text-[var(--cust-muted,#52525b)]">
                  <p className="font-medium text-[var(--cust-fg,#18181b)]">
                    {formatDateTime(txn.createdAt, locale)}
                  </p>
                  {txn.paidAt && (
                    <p className="text-[11px] text-emerald-700 font-medium">
                      {t('paidAt', { time: formatDateTime(txn.paidAt, locale) })}
                    </p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
