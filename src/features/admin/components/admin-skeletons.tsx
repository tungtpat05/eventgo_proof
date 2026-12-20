'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const WIDTH_CYCLE = ['w-2/5', 'w-1/2', 'w-1/3', 'w-3/5', 'w-2/5', 'w-1/2', 'w-1/3', 'w-2/5'];
const SUB_WIDTH_CYCLE = ['w-1/3', 'w-2/5', 'w-1/4', 'w-1/3', 'w-1/4', 'w-2/5', 'w-1/3', 'w-1/4'];

function Bone({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse motion-reduce:animate-none rounded bg-[var(--ad-fg,#2c2c2c)]/[0.06]',
        className
      )}
    />
  );
}

function AdminSkeletonFrame({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const tCommon = useTranslations('common');

  return (
    <div aria-busy="true" className={className}>
      {children}
      <span className="sr-only" role="status">
        {tCommon('actions.loading')}
      </span>
    </div>
  );
}

function AdminTablePageSkeleton({
  hasStatusTabs = false,
  hasCheckbox = false,
  filterCount = 2,
  hasRightAction = false,
}: {
  hasStatusTabs?: boolean;
  hasCheckbox?: boolean;
  filterCount?: number;
  hasRightAction?: boolean;
}) {
  const rows = [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <AdminSkeletonFrame className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Bone className="h-7 w-44 rounded-md" />
        <Bone className="h-3.5 w-24 rounded-md" />
      </div>

      {/* Optional Status Tabs (Transactions) */}
      {hasStatusTabs && (
        <div>
          <Bone className="sm:hidden h-10 w-44 rounded-xl" />
          <div className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-[var(--ad-border-strong,#e4e4e7)] bg-[var(--ad-surface,#ffffff)] p-1">
            {['w-16', 'w-24', 'w-24', 'w-16', 'w-24'].map((wClass, idx) => (
              <Bone key={idx} className={cn('h-8 rounded-lg', wClass)} />
            ))}
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <Bone className="h-10 w-full sm:w-48 xl:w-56 rounded-xl" />
          {Array.from({ length: filterCount }).map((_, idx) => (
            <Bone key={idx} className="h-10 w-36 rounded-xl" />
          ))}
        </div>
        {hasRightAction && <Bone className="h-10 w-36 rounded-xl" />}
      </div>

      {/* Mobile Cards (< sm) */}
      <div className="sm:hidden space-y-3">
        {rows.slice(0, 5).map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)] p-4 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {hasCheckbox && <Bone className="size-4.5 shrink-0 rounded" />}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Bone className={cn('h-3.5', WIDTH_CYCLE[idx])} />
                  <Bone className={cn('h-3', SUB_WIDTH_CYCLE[idx])} />
                </div>
              </div>
              <Bone className="h-7 w-16 shrink-0 rounded-lg" />
            </div>
            <div className="flex items-center justify-between border-t border-[var(--ad-border,#f0f0f3)] pt-2">
              <Bone className="h-3 w-20" />
              <Bone className="h-5 w-24 rounded-full" />
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Data Table (>= sm) */}
      <div className="hidden sm:block overflow-hidden rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)]">
        <div className="flex items-center gap-4 border-b border-[var(--ad-border,#f0f0f3)] px-4 py-3.5">
          {hasCheckbox && <Bone className="size-4.5 shrink-0 rounded" />}
          <Bone className="h-3 w-24" />
          <Bone className="h-3 w-36 flex-1 max-w-[200px]" />
          <Bone className="h-3 w-24" />
          <Bone className="h-3 w-20" />
          <Bone className="h-3 w-24 ml-auto" />
        </div>

        <ul className="divide-y divide-[var(--ad-border,#f0f0f3)]">
          {rows.map((idx) => (
            <li key={idx} className="flex items-center gap-4 px-4 py-3.5">
              {hasCheckbox && <Bone className="size-4.5 shrink-0 rounded" />}
              <Bone className={cn('h-3', idx % 2 === 0 ? 'w-32' : 'w-28')} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Bone className={cn('h-3', WIDTH_CYCLE[idx])} />
                <Bone className={cn('h-3', SUB_WIDTH_CYCLE[idx])} />
              </div>
              <Bone className="h-3 w-20 shrink-0" />
              <Bone className="h-5 w-24 shrink-0 rounded-full" />
              <Bone className="h-8 w-16 shrink-0 rounded-lg" />
            </li>
          ))}
        </ul>

        {/* Pagination Footer */}
        <div className="flex items-center justify-between border-t border-[var(--ad-border,#f0f0f3)] px-4 py-3">
          <Bone className="h-3 w-40" />
          <div className="flex items-center gap-1.5">
            <Bone className="size-8 rounded-lg" />
            <Bone className="size-8 rounded-lg" />
            <Bone className="size-8 rounded-lg" />
          </div>
        </div>
      </div>
    </AdminSkeletonFrame>
  );
}

export function AdminDashboardSkeleton() {
  return (
    <AdminSkeletonFrame className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Bone className="h-7 w-48 rounded-md" />
        <Bone className="h-10 w-36 rounded-xl" />
      </div>

      {/* 4-KPI Hairline Strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[var(--ad-border,#f0f0f3)] overflow-hidden rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)] lg:grid-cols-4 lg:divide-y-0">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-4 sm:p-5 space-y-2.5">
            <Bone className="h-3 w-24" />
            <Bone className="h-7 w-28 rounded-md" />
          </div>
        ))}
      </div>

      {/* 2:1 Chart + Tier Distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)] p-5 space-y-4">
          <Bone className="h-4 w-44" />
          <Bone className="h-8 w-32 rounded-md" />
          <div className="mt-4 flex h-48 items-end gap-4 pt-4">
            {[28, 18, 24, 82, 22, 36].map((h, idx) => (
              <div
                key={idx}
                className="flex-1 animate-pulse motion-reduce:animate-none rounded-t-md bg-[var(--ad-fg,#2c2c2c)]/[0.06]"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)] p-5 space-y-4">
          <Bone className="h-4 w-36" />
          {[1, 2, 3].map((item) => (
            <div key={item} className="space-y-2 pt-2">
              <div className="flex justify-between">
                <Bone className="h-3 w-20" />
                <Bone className="h-3 w-12" />
              </div>
              <Bone className="h-2 w-full rounded-full" />
            </div>
          ))}
        </div>
      </div>

      {/* Recent PayOS Transactions */}
      <div className="overflow-hidden rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)]">
        <div className="flex items-center justify-between border-b border-[var(--ad-border,#f0f0f3)] px-5 py-4">
          <Bone className="h-4 w-44" />
          <Bone className="h-3.5 w-20" />
        </div>
        <ul className="divide-y divide-[var(--ad-border,#f0f0f3)]">
          {[0, 1, 2, 3, 4].map((idx) => (
            <li key={idx} className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div className="space-y-1.5 min-w-0 flex-1">
                <Bone className={cn('h-3.5', WIDTH_CYCLE[idx])} />
                <Bone className={cn('h-3', SUB_WIDTH_CYCLE[idx])} />
              </div>
              <div className="space-y-1.5 flex flex-col items-end shrink-0">
                <Bone className="h-3.5 w-20" />
                <Bone className="h-5 w-24 rounded-full" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </AdminSkeletonFrame>
  );
}

export function AdminTransactionsSkeleton() {
  return (
    <AdminTablePageSkeleton
      hasStatusTabs
      filterCount={3}
      hasRightAction
    />
  );
}

export function AdminSubscriptionsSkeleton() {
  return (
    <AdminTablePageSkeleton
      hasCheckbox
      filterCount={2}
    />
  );
}

export function AdminPlansSkeleton() {
  return (
    <AdminSkeletonFrame className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Bone className="h-7 w-48 rounded-md" />
        <Bone className="h-9 w-24 rounded-xl" />
      </div>

      {/* Mobile Cards (< sm) */}
      <div className="sm:hidden space-y-4">
        {[0, 1, 2].map((cardIdx) => (
          <div
            key={cardIdx}
            className="rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)] p-5 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <Bone className="h-4 w-24" />
                <Bone className="h-6 w-28 rounded-md" />
              </div>
              <Bone className="h-5 w-24 rounded-full" />
            </div>
            <div className="divide-y divide-[var(--ad-border,#f0f0f3)] border-t border-[var(--ad-border,#f0f0f3)]">
              {[0, 1, 2].map((r) => (
                <div key={r} className="flex justify-between py-2.5">
                  <Bone className={cn('h-3', WIDTH_CYCLE[r])} />
                  <Bone className="h-3 w-16" />
                </div>
              ))}
            </div>
            <Bone className="h-10 w-full rounded-xl" />
          </div>
        ))}
      </div>

      {/* Desktop 4-Column Comparison Matrix (>= sm) */}
      <div className="hidden sm:block overflow-hidden rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)]">
        {/* Matrix Header Row */}
        <div className="grid grid-cols-4 border-b border-[var(--ad-border,#f0f0f3)]">
          <div className="px-5 py-4 flex items-center">
            <Bone className="h-3 w-32" />
          </div>
          {[0, 1, 2].map((col) => (
            <div
              key={col}
              className="border-l border-[var(--ad-border,#f0f0f3)] px-4 py-4 flex flex-col items-center gap-2"
            >
              <Bone className="h-4 w-20" />
              <Bone className="h-5 w-24 rounded-full" />
            </div>
          ))}
        </div>

        {/* Group 1 Band */}
        <div className="border-b border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-bg,#f4f4f6)]/70 px-5 py-2.5">
          <Bone className="h-3 w-28" />
        </div>
        <div className="grid grid-cols-4 border-b border-[var(--ad-border,#f0f0f3)]">
          <div className="px-5 py-3.5">
            <Bone className="h-3 w-32" />
          </div>
          {[0, 1, 2].map((col) => (
            <div
              key={col}
              className="border-l border-[var(--ad-border,#f0f0f3)] px-4 py-3.5 flex justify-center"
            >
              <Bone className="h-3.5 w-20" />
            </div>
          ))}
        </div>

        {/* Group 2 Band + Limit & Feature Rows */}
        <div className="border-b border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-bg,#f4f4f6)]/70 px-5 py-2.5">
          <Bone className="h-3 w-32" />
        </div>
        {[0, 1, 2, 3, 4, 5].map((r) => (
          <div
            key={r}
            className="grid grid-cols-4 border-b border-[var(--ad-border,#f0f0f3)] last:border-b-0"
          >
            <div className="px-5 py-3.5">
              <Bone className={cn('h-3', WIDTH_CYCLE[r])} />
            </div>
            {[0, 1, 2].map((col) => (
              <div
                key={col}
                className="border-l border-[var(--ad-border,#f0f0f3)] px-4 py-3.5 flex justify-center"
              >
                <Bone className="h-3 w-14" />
              </div>
            ))}
          </div>
        ))}

        {/* Actions Footer Row */}
        <div className="grid grid-cols-4 border-t border-[var(--ad-border,#f0f0f3)]">
          <div className="px-5 py-4 flex items-center">
            <Bone className="h-3 w-28" />
          </div>
          {[0, 1, 2].map((col) => (
            <div
              key={col}
              className="border-l border-[var(--ad-border,#f0f0f3)] px-4 py-4 flex justify-center"
            >
              <Bone className="h-8 w-20 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </AdminSkeletonFrame>
  );
}

export function AdminPaymentSettingsSkeleton() {
  return (
    <AdminSkeletonFrame className="max-w-3xl space-y-6">
      <Bone className="h-7 w-64 rounded-md" />

      {/* Card 1: Beneficiary Bank Account */}
      <div className="overflow-hidden rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)]">
        <div className="border-b border-[var(--ad-border,#f0f0f3)] px-5 py-4">
          <Bone className="h-4 w-48" />
        </div>
        <div className="divide-y divide-[var(--ad-border,#f0f0f3)]">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-5 py-3.5"
            >
              <Bone className={cn('h-3', row % 2 === 0 ? 'w-28' : 'w-32')} />
              <Bone className={cn('h-3.5', row === 0 ? 'w-52' : 'w-36')} />
            </div>
          ))}
        </div>
      </div>

      {/* Card 2: PayOS Gateway */}
      <div className="overflow-hidden rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)]">
        <div className="flex items-center justify-between border-b border-[var(--ad-border,#f0f0f3)] px-5 py-4">
          <Bone className="h-4 w-44" />
          <Bone className="h-5 w-24 rounded-full" />
        </div>
        <div className="divide-y divide-[var(--ad-border,#f0f0f3)]">
          {[0, 1].map((row) => (
            <div
              key={row}
              className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-5 py-3.5"
            >
              <Bone className="h-3 w-28" />
              <Bone className={cn('h-3.5', row === 0 ? 'w-40' : 'w-60')} />
            </div>
          ))}
        </div>
      </div>
    </AdminSkeletonFrame>
  );
}

export function AdminTemplatesSkeleton() {
  return (
    <AdminSkeletonFrame className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Bone className="h-7 w-56 rounded-md" />
        <Bone className="h-10 w-36 rounded-xl" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[0, 1].map((card) => (
          <div
            key={card}
            className="rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)] p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1.5 flex-1">
                <Bone className="h-3 w-32" />
                <Bone className="h-4 w-48" />
              </div>
              <Bone className="size-8 rounded-lg shrink-0" />
            </div>
            <Bone className="h-3 w-3/4" />
            <div className="space-y-2 border-t border-[var(--ad-border,#f0f0f3)] pt-3">
              {[0, 1, 2].map((item) => (
                <div key={item} className="flex items-center justify-between gap-3">
                  <Bone className={cn('h-3', WIDTH_CYCLE[item])} />
                  <Bone className="h-3 w-16 shrink-0" />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-[var(--ad-border,#f0f0f3)] pt-3">
              <Bone className="h-3 w-20" />
              <Bone className="h-3 w-28" />
            </div>
          </div>
        ))}
      </div>
    </AdminSkeletonFrame>
  );
}

export function AdminTemplateNewSkeleton() {
  return (
    <AdminSkeletonFrame className="max-w-3xl space-y-6 pb-12">
      <Bone className="h-8 w-36 rounded-lg" />

      {/* Step 1 Card */}
      <div className="rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)] p-5 sm:p-6 space-y-4">
        <Bone className="h-4 w-44" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Bone className="h-3 w-24" />
            <Bone className="h-10 w-full rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <Bone className="h-3 w-24" />
            <Bone className="h-10 w-full rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Bone className="h-3 w-32" />
            <Bone className="h-10 w-full rounded-xl" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Bone className="h-3 w-36" />
          <Bone className="h-16 w-full rounded-xl" />
        </div>
      </div>

      {/* Step 2 Criteria Card */}
      <div className="rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Bone className="h-4 w-44" />
          <Bone className="h-8 w-28 rounded-lg" />
        </div>
        <div className="divide-y divide-[var(--ad-border,#f0f0f3)]">
          {[0, 1].map((idx) => (
            <div key={idx} className="space-y-3 py-4 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between">
                <Bone className="h-3.5 w-20" />
                <Bone className="size-8 rounded-lg" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Bone className="h-10 w-full sm:col-span-2 rounded-xl" />
                <Bone className="h-10 w-full rounded-xl" />
              </div>
              <Bone className="h-10 w-full rounded-xl" />
            </div>
          ))}
        </div>
      </div>

      {/* Footer Submit Bar */}
      <div className="flex items-center justify-end gap-2 pt-2">
        <Bone className="h-10 w-20 rounded-xl" />
        <Bone className="h-10 w-44 rounded-xl" />
      </div>
    </AdminSkeletonFrame>
  );
}

export function AdminMembersSkeleton() {
  return (
    <AdminSkeletonFrame className="max-w-4xl space-y-6">
      <Bone className="h-7 w-48 rounded-md" />

      {/* Invite Form Card */}
      <div className="rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)] p-5 space-y-3">
        <Bone className="h-4 w-40" />
        <Bone className="h-3 w-72 max-w-full" />
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Bone className="h-11 sm:h-10 w-full sm:flex-1 rounded-xl" />
          <Bone className="h-11 sm:h-10 w-full sm:w-36 rounded-xl" />
        </div>
      </div>

      {/* Active Admins List */}
      <div className="overflow-hidden rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)]">
        <div className="border-b border-[var(--ad-border,#f0f0f3)] px-5 py-4">
          <Bone className="h-4 w-48" />
        </div>
        <ul className="divide-y divide-[var(--ad-border,#f0f0f3)]">
          {[0, 1].map((idx) => (
            <li key={idx} className="flex items-center justify-between gap-3 px-5 py-3.5">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Bone className="size-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Bone className={cn('h-3.5', WIDTH_CYCLE[idx])} />
                  <Bone className={cn('h-3', SUB_WIDTH_CYCLE[idx])} />
                </div>
              </div>
              <Bone className="h-7 w-24 shrink-0 rounded-lg" />
            </li>
          ))}
        </ul>
      </div>

      {/* Invites List */}
      <div className="overflow-hidden rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)]">
        <div className="border-b border-[var(--ad-border,#f0f0f3)] px-5 py-4">
          <Bone className="h-4 w-44" />
        </div>
        <ul className="divide-y divide-[var(--ad-border,#f0f0f3)]">
          {[0, 1].map((idx) => (
            <li key={idx} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1.5">
                <Bone className={cn('h-3.5', WIDTH_CYCLE[idx])} />
                <Bone className={cn('h-3', SUB_WIDTH_CYCLE[idx])} />
              </div>
              <Bone className="h-6 w-24 shrink-0 rounded-full" />
            </li>
          ))}
        </ul>
      </div>
    </AdminSkeletonFrame>
  );
}

export function AdminProfileSkeleton() {
  return (
    <AdminSkeletonFrame className="max-w-3xl space-y-6">
      <Bone className="h-7 w-40 rounded-md" />

      <div className="overflow-hidden rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)]">
        <div className="flex items-center gap-4 border-b border-[var(--ad-border,#f0f0f3)] p-5">
          <Bone className="size-14 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Bone className="h-4 w-44" />
            <Bone className="h-3 w-52" />
          </div>
        </div>
        <div className="divide-y divide-[var(--ad-border,#f0f0f3)]">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 px-5 py-3.5">
              <Bone className="h-3 w-20" />
              <Bone className={cn('h-3.5', row === 2 ? 'w-24 rounded-full' : 'w-44')} />
            </div>
          ))}
        </div>
        <div className="flex justify-end border-t border-[var(--ad-border,#f0f0f3)] px-5 py-4">
          <Bone className="h-9 w-28 rounded-lg" />
        </div>
      </div>
    </AdminSkeletonFrame>
  );
}

export function AdminGenericSkeleton() {
  return (
    <AdminSkeletonFrame className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Bone className="h-7 w-48 rounded-md" />
        <Bone className="h-9 w-28 rounded-xl" />
      </div>
      <div className="overflow-hidden rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-[var(--ad-surface,#ffffff)] p-5 space-y-4">
        <Bone className="h-4 w-40" />
        <div className="divide-y divide-[var(--ad-border,#f0f0f3)]">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-center justify-between py-3.5">
              <Bone className={cn('h-3', WIDTH_CYCLE[idx])} />
              <Bone className={cn('h-3', SUB_WIDTH_CYCLE[idx])} />
            </div>
          ))}
        </div>
      </div>
    </AdminSkeletonFrame>
  );
}
