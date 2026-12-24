'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import type { AdminOverviewData } from '@/features/admin/queries/admin-queries';
import { TransactionStatus } from '@/domain/enums';
import { Receipt } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

export interface AdminDashboardViewProps {
  initialData: AdminOverviewData;
}

function formatAxisTick(value: number): string {
  if (value <= 0) return '0';
  if (value >= 1_000_000_000) {
    const b = value / 1_000_000_000;
    return Number.isInteger(b) ? `${b}B` : `${b.toFixed(1)}B`;
  }
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return Number.isInteger(m) ? `${m}M` : `${m.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}K`;
  }
  return String(value);
}

function computeChartScale(amounts: number[]): { max: number; ticks: string[] } {
  const peak = Math.max(...amounts, 0);
  if (peak <= 0) {
    return { max: 30_000, ticks: ['30K', '20K', '10K', '0'] };
  }

  const rawStep = peak / 3;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const fraction = rawStep / magnitude;
  let niceStep = magnitude;
  if (fraction > 5) niceStep = 10 * magnitude;
  else if (fraction > 2) niceStep = 5 * magnitude;
  else if (fraction > 1) niceStep = 2 * magnitude;

  const max = Math.max(niceStep * 3, 3000);
  const ticks = [max, Math.round((max * 2) / 3), Math.round(max / 3), 0].map(formatAxisTick);
  return { max, ticks };
}

export function AdminDashboardView({ initialData }: AdminDashboardViewProps) {
  const t = useTranslations('admin.dashboard');
  const locale = useLocale();
  const numberLocale = locale === 'en' ? 'en-US' : 'vi-VN';
  const currencyUnit = t('currencyUnit');
  const [data, setData] = useState<AdminOverviewData>(initialData);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const conversionRate =
    data.totalUsers > 0 ? Math.round((data.paidSubscriptions / data.totalUsers) * 100) : 0;

  const growthNum = data.revenueGrowthRate || 0;
  const growthText = `${growthNum >= 0 ? '+' : ''}${growthNum}%`;

  const kpis = [
    {
      id: 'revenue',
      label: t('kpiTotalRevenue'),
      value: `${data.totalRevenue.toLocaleString(numberLocale)}\u00A0${currencyUnit}`,
      sub: t('vsPreviousMonth', { growth: growthText }),
    },
    {
      id: 'users',
      label: t('kpiTotalUsers'),
      value: data.totalUsers.toString(),
      sub: null,
    },
    {
      id: 'campaigns',
      label: t('kpiActiveCampaigns'),
      value: data.activeCampaigns.toString(),
      sub: null,
    },
    {
      id: 'paid',
      label: t('kpiPaidSubscribers'),
      value: data.paidSubscriptions.toString(),
      sub: t('kpiConversionRateBadge', { rate: conversionRate }),
    },
  ];

  const monthlyRevenue = data.monthlyRevenue || [];
  const { max: chartMax, ticks: yTicks } = computeChartScale(monthlyRevenue.map((m) => m.amount));

  const planDist = data.planDistribution || { free: 0, starter: 0, pro: 0 };
  const totalSubCount = planDist.free + planDist.starter + planDist.pro;
  const freePct = totalSubCount > 0 ? Math.round((planDist.free / totalSubCount) * 100) : 0;
  const proPct = totalSubCount > 0 ? Math.round((planDist.pro / totalSubCount) * 100) : 0;
  const starterPct = totalSubCount > 0 ? Math.round((planDist.starter / totalSubCount) * 100) : 0;

  const tierRows = [
    { tier: 'FREE', label: t('freePlanLabel'), count: planDist.free, pct: freePct },
    { tier: 'PRO', label: t('proPlanLabel'), count: planDist.pro, pct: proPct },
    { tier: 'STARTER', label: t('starterPlanLabel'), count: planDist.starter, pct: starterPct },
  ];

  const renderStatusPill = (status: TransactionStatus | string) => {
    let label = status;
    if (status === TransactionStatus.SUCCESS) label = t('statusSuccess');
    else if (status === TransactionStatus.PENDING) label = t('statusPending');

    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--ad-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--ad-neutral-fg)]">
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Minimal Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ad-fg)]">
          {t('title')}
        </h1>
        <Link
          href="/admin/transactions"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[var(--ad-primary)] px-4 text-sm font-medium text-[var(--ad-primary-fg)] transition-colors duration-75 hover:bg-[var(--ad-primary-hover)] w-fit"
        >
          <Receipt className="size-4 shrink-0" aria-hidden="true" />
          <span>{t('reconcileVietQR')}</span>
        </Link>
      </div>

      {/* Shared 4-Metric Hairline Card */}
      <section className="grid grid-cols-2 divide-x divide-y divide-[var(--ad-border)] overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] lg:grid-cols-4 lg:divide-y-0">
        {kpis.map((kpi) => (
          <div key={kpi.id} className="min-w-0 p-4 sm:p-5">
            <p className="truncate text-sm font-medium text-[var(--ad-muted)]">{kpi.label}</p>
            <p className="mt-2 whitespace-nowrap text-2xl font-semibold tabular-nums text-[var(--ad-fg)]">
              {kpi.value}
            </p>
            {kpi.sub && (
              <p className="mt-1 text-xs text-pretty text-[var(--ad-muted)]">{kpi.sub}</p>
            )}
          </div>
        ))}
      </section>

      {/* Asymmetric 2:1 Analytics Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 items-stretch">
        {/* Left (2 cols): 6-Month Revenue Bar Chart with True Y-Axis */}
        <section className="lg:col-span-2 flex flex-col rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] p-5">
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-balance text-[var(--ad-fg)]">
                {t('revenueGrowthTitle')}
              </h2>
              <div className="mt-1 flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
                <p className="text-2xl font-semibold tabular-nums whitespace-nowrap text-[var(--ad-fg)]">
                  {data.totalRevenue.toLocaleString(numberLocale)}&nbsp;{currencyUnit}
                </p>
                <span className="inline-flex items-center rounded-full bg-[var(--ad-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--ad-neutral-fg)] whitespace-nowrap">
                  {t('vsPreviousMonth', { growth: `${growthNum > 0 ? '+' : ''}${growthNum}%` })}
                </span>
              </div>
            </div>
          </header>

          {monthlyRevenue.length > 0 ? (
            <div className="mt-5 flex flex-1 gap-3 min-h-[13rem] min-w-0">
              {/* Real Y-Axis */}
              <div className="flex flex-col justify-between pb-7 text-right text-xs tabular-nums text-[var(--ad-muted)] select-none shrink-0">
                {yTicks.map((tk, i) => (
                  <span key={`${tk}-${i}`}>{tk}</span>
                ))}
              </div>

              {/* Gridlines + Column Bars */}
              <div className="relative flex flex-1 flex-col min-w-0 overflow-hidden">
                <div className="pointer-events-none absolute inset-x-0 top-2 bottom-7 flex flex-col justify-between">
                  {yTicks.map((_, i) => (
                    <div key={i} className="border-t border-[var(--ad-border)]" />
                  ))}
                </div>

                <div className="relative z-10 flex flex-1 items-end gap-2 sm:gap-3 pt-2 min-w-0">
                  {monthlyRevenue.map((item, idx) => {
                    const pct =
                      item.amount > 0 ? Math.max(8, Math.round((item.amount / chartMax) * 100)) : 2;
                    const valueLabel = item.amount > 0 ? formatAxisTick(item.amount) : '0';

                    return (
                      <div
                        key={idx}
                        title={`${item.fullMonthName}: ${item.amount.toLocaleString(numberLocale)} ${currencyUnit} (${item.count})`}
                        className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                      >
                        <span
                          className={`max-w-full truncate text-xs font-medium tabular-nums ${
                            item.amount > 0 ? 'text-[var(--ad-fg)]' : 'text-[var(--ad-muted)]'
                          }`}
                        >
                          {valueLabel}
                        </span>
                        <div
                          className={`mx-auto w-full max-w-8 rounded-t-md ${
                            item.amount === 0
                              ? 'bg-black/10'
                              : item.isCurrent
                              ? 'bg-[var(--ad-chart-fill)]/50'
                              : 'bg-[var(--ad-chart-fill)]'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="mt-2 flex gap-2 sm:gap-3 border-t border-[var(--ad-border)] pt-2 min-w-0">
                  {monthlyRevenue.map((item, idx) => (
                    <span
                      key={idx}
                      className={`min-w-0 flex-1 truncate text-center text-xs ${
                        item.isCurrent ? 'font-medium text-[var(--ad-fg)]' : 'text-[var(--ad-muted)]'
                      }`}
                    >
                      {item.month}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 min-h-[12rem] items-center justify-center text-xs text-[var(--ad-muted)]">
              {t('noRecentTxns')}
            </div>
          )}
        </section>

        {/* Right (1 col): Plan Distribution */}
        <section className="flex flex-col rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] p-5">
          <header className="mb-4 flex min-h-8 items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-balance text-[var(--ad-fg)]">
              {t('planDistTitle')}
            </h2>
            <Link
              href="/admin/subscriptions"
              className="inline-flex h-8 shrink-0 items-center text-sm font-medium whitespace-nowrap text-[var(--ad-fg)]/75 transition-colors hover:text-[var(--ad-fg)] hover:underline"
            >
              {t('viewSubscriptions')}
            </Link>
          </header>

          <ul className="space-y-4">
            {tierRows.map((row) => (
              <li key={row.tier}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium text-[var(--ad-fg)]">{row.label}</span>
                  <span className="shrink-0 text-xs tabular-nums text-[var(--ad-muted)]">
                    <strong className="font-medium text-[var(--ad-fg)]">{row.count}</strong> ({row.pct}%)
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/5">
                  <div
                    className="h-full rounded-full bg-[var(--ad-chart-fill)]"
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Bottom Section: Recent PayOS Transactions */}
      <section className="flex flex-col overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)]">
        <header className="flex items-center justify-between gap-3 border-b border-[var(--ad-border)] px-5 py-4">
          <h2 className="text-base font-semibold text-balance text-[var(--ad-fg)]">
            {t('recentTxnTitle')}
          </h2>
          <Link
            href="/admin/transactions"
            className="inline-flex h-8 shrink-0 items-center text-sm font-medium whitespace-nowrap text-[var(--ad-fg)]/75 transition-colors hover:text-[var(--ad-fg)] hover:underline"
          >
            {t('viewAll')}
          </Link>
        </header>

        {data.recentTransactions && data.recentTransactions.length > 0 ? (
          <ul className="divide-y divide-[var(--ad-border)]">
            {data.recentTransactions.map((tx) => (
              <li key={tx.id} className="px-5 py-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="truncate font-mono text-xs font-semibold text-[var(--ad-fg)]"
                      title={tx.transactionCode}
                    >
                      {tx.transactionCode}
                    </span>
                    <span className="shrink-0 rounded-full bg-[var(--ad-bg)] px-2 py-0.5 text-xs font-medium text-[var(--ad-muted)]">
                      {tx.plan}
                    </span>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums whitespace-nowrap text-[var(--ad-fg)]">
                    {tx.amount.toLocaleString(numberLocale)}&nbsp;{currencyUnit}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p
                    className="min-w-0 truncate text-xs text-[var(--ad-muted)]"
                    title={tx.customerEmail ? `${tx.customerName} (${tx.customerEmail})` : tx.customerName}
                  >
                    <span className="font-medium text-[var(--ad-fg)]/80">{tx.customerName}</span>
                  </p>
                  <div className="shrink-0">{renderStatusPill(tx.status)}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="p-8 text-center text-xs text-[var(--ad-muted)]">
            {t('noRecentTxns')}
          </div>
        )}
      </section>
    </div>
  );
}
