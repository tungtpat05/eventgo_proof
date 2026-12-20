'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const ROW_WIDTHS = ['w-2/5', 'w-1/2', 'w-1/3', 'w-3/5', 'w-2/5', 'w-1/2'];
const SUB_WIDTHS = ['w-1/3', 'w-2/5', 'w-1/4', 'w-1/3', 'w-1/4', 'w-2/5'];

function Bone({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-pulse motion-reduce:animate-none rounded bg-[var(--cust-fg,#18181b)]/[0.06]',
        className
      )}
    />
  );
}

function CustomerSkeletonFrame({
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

export function CustomerDashboardSkeleton() {
  return (
    <CustomerSkeletonFrame className="space-y-6">
      {/* Header + 2 Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <Bone className="h-7 w-56 rounded-lg" />
          <Bone className="h-4 w-72 rounded-md" />
        </div>
        <div className="flex items-center gap-2.5">
          <Bone className="h-9.5 w-28 rounded-xl" />
          <Bone className="h-9.5 w-36 rounded-xl" />
        </div>
      </div>

      {/* Unified 4-Col KPI Hairline Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cust-border,#e4e4e7)] overflow-hidden">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="p-4 sm:p-5 flex items-start justify-between gap-3">
            <div className="space-y-2 flex-1">
              <Bone className="h-3.5 w-24" />
              <Bone className="h-7 w-14 rounded-md" />
              <Bone className="h-3 w-32" />
            </div>
            <Bone className="h-9 w-9 shrink-0 rounded-xl" />
          </div>
        ))}
      </div>

      {/* Action Required Row */}
      <div className="space-y-3">
        <Bone className="h-3.5 w-36" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-4 sm:p-5 flex items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 flex-1">
                <Bone className="h-9 w-9 shrink-0 rounded-xl" />
                <div className="space-y-1.5 flex-1">
                  <Bone className="h-4 w-44" />
                  <Bone className="h-3 w-3/4" />
                </div>
              </div>
              <Bone className="h-8.5 w-24 shrink-0 rounded-xl" />
            </div>
          ))}
        </div>
      </div>

      {/* Campaign Console */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 sm:p-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
          <div className="flex items-center gap-1.5">
            {['w-24', 'w-24', 'w-24', 'w-24'].map((w, idx) => (
              <Bone key={idx} className={cn('h-8 rounded-lg', w)} />
            ))}
          </div>
          <Bone className="h-9 w-full sm:w-72 rounded-xl" />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <Bone className="h-5 w-24 rounded-full" />
                <Bone className="h-5 w-20 rounded-full" />
              </div>
              <div className="space-y-2">
                <Bone className="h-5 w-3/4" />
                <Bone className="h-3 w-full" />
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[var(--cust-border,#e4e4e7)]">
                <Bone className="h-3.5 w-28" />
                <Bone className="h-8 w-24 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerManagedCampaignsSkeleton() {
  return (
    <CustomerSkeletonFrame className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <Bone className="h-3.5 w-28" />
          <Bone className="h-7 w-52 rounded-lg" />
          <Bone className="h-4 w-72" />
        </div>
        <Bone className="h-10 w-36 rounded-xl" />
      </div>

      {/* 4-Col KPI Hairline Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cust-border,#e4e4e7)] overflow-hidden">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="p-4 sm:p-5 space-y-2">
            <Bone className="h-3.5 w-24" />
            <Bone className="h-8 w-14 rounded-md" />
            <Bone className="h-3 w-28" />
          </div>
        ))}
      </div>

      {/* Campaign Table Card */}
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 border-b border-[var(--cust-border,#e4e4e7)]">
          <div className="flex items-center gap-1.5">
            {['w-20', 'w-20', 'w-24', 'w-24'].map((w, idx) => (
              <Bone key={idx} className={cn('h-8 rounded-lg', w)} />
            ))}
          </div>
          <Bone className="h-9 w-full sm:w-72 rounded-xl" />
        </div>

        {/* Mobile rows */}
        <div className="md:hidden divide-y divide-[var(--cust-border,#e4e4e7)]">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5 flex-1">
                  <Bone className={cn('h-4', ROW_WIDTHS[idx])} />
                  <Bone className={cn('h-3', SUB_WIDTHS[idx])} />
                </div>
                <Bone className="h-5 w-20 rounded-full" />
              </div>
              <Bone className="h-2 w-full rounded-full" />
            </div>
          ))}
        </div>

        {/* Desktop table */}
        <div className="hidden md:block divide-y divide-[var(--cust-border,#e4e4e7)]">
          {ROW_WIDTHS.map((w, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Bone className="h-9 w-9 shrink-0 rounded-xl" />
                <div className="space-y-1.5 flex-1">
                  <Bone className={cn('h-4', w)} />
                  <Bone className={cn('h-3', SUB_WIDTHS[idx])} />
                </div>
              </div>
              <Bone className="h-3.5 w-32" />
              <Bone className="h-3.5 w-28" />
              <Bone className="h-3 w-36 rounded-full" />
              <Bone className="h-5 w-20 rounded-full" />
              <Bone className="h-8 w-24 rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    </CustomerSkeletonFrame>
  );
}

function CustomerRoleCampaignListSkeleton({ tabCount = 3 }: { tabCount?: number }) {
  return (
    <CustomerSkeletonFrame className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <Bone className="h-8 w-8 rounded-xl" />
            <Bone className="h-7 w-56 rounded-lg" />
          </div>
          <Bone className="h-4 w-72" />
        </div>
        <Bone className="h-6 w-28 rounded-full" />
      </div>

      {/* Unified 3-Col KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cust-border,#e4e4e7)] overflow-hidden">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="p-4 sm:p-5 flex items-center justify-between gap-3">
            <div className="space-y-2">
              <Bone className="h-3.5 w-24" />
              <Bone className="h-7 w-14 rounded-md" />
            </div>
            <Bone className="h-9 w-9 rounded-xl" />
          </div>
        ))}
      </div>

      {/* Toolbar & Grid */}
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 border-b border-[var(--cust-border,#e4e4e7)]">
          <div className="flex items-center gap-1.5">
            {Array.from({ length: tabCount }).map((_, idx) => (
              <Bone key={idx} className="h-8 w-24 rounded-lg" />
            ))}
          </div>
          <Bone className="h-9 w-full sm:w-72 rounded-xl" />
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <Bone className="h-5 w-24 rounded-full" />
                <Bone className="h-5 w-20 rounded-full" />
              </div>
              <Bone className="h-5 w-3/4" />
              <Bone className="h-9 w-full rounded-xl" />
              <div className="flex items-center justify-between pt-2.5 border-t border-[var(--cust-border,#e4e4e7)]">
                <Bone className="h-3.5 w-28" />
                <Bone className="h-3.5 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerSupervisionListSkeleton() {
  return <CustomerRoleCampaignListSkeleton tabCount={3} />;
}

export function CustomerApprovalListSkeleton() {
  return <CustomerRoleCampaignListSkeleton tabCount={4} />;
}

export function CustomerSupervisionDetailSkeleton() {
  return (
    <CustomerSkeletonFrame className="space-y-6">
      <Bone className="h-8 w-36 rounded-xl" />

      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Bone className="h-5 w-24 rounded-full" />
          <Bone className="h-5 w-20 rounded-full" />
          <Bone className="h-5 w-24 rounded-full" />
        </div>
        <Bone className="h-7 w-72 rounded-lg" />
        <Bone className="h-3.5 w-48" />
      </div>

      <Bone className="h-5 w-44" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((cardIdx) => (
          <div
            key={cardIdx}
            className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden"
          >
            <div className="p-4 border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Bone className="h-8.5 w-8.5 rounded-xl" />
                <div className="space-y-1.5">
                  <Bone className="h-4 w-36" />
                  <Bone className="h-3 w-48" />
                </div>
              </div>
              <Bone className="h-2.5 w-20 rounded-full" />
            </div>

            <div className="p-4 space-y-3.5">
              {[0, 1, 2].map((rowIdx) => (
                <div key={rowIdx} className="flex items-center justify-between gap-2">
                  <div className="space-y-1.5 flex-1">
                    <Bone className="h-4 w-48" />
                    <Bone className="h-3 w-64" />
                  </div>
                  <Bone className="h-8.5 w-24 shrink-0 rounded-xl" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerApprovalDetailSkeleton() {
  return (
    <CustomerSkeletonFrame className="space-y-6">
      <Bone className="h-8 w-36 rounded-xl" />

      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Bone className="h-5 w-24 rounded-full" />
            <Bone className="h-5 w-20 rounded-full" />
          </div>
          <Bone className="h-7 w-72 rounded-lg" />
          <Bone className="h-3.5 w-48" />
        </div>
        <Bone className="h-8 w-36 rounded-xl shrink-0" />
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 sm:p-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
        <div className="flex items-center gap-1.5">
          {['w-24', 'w-28', 'w-24', 'w-20'].map((w, idx) => (
            <Bone key={idx} className={cn('h-8 rounded-lg', w)} />
          ))}
        </div>
        <Bone className="h-9 w-full sm:w-72 rounded-xl" />
      </div>

      {/* Review Panels */}
      {[0, 1].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden"
        >
          <div className="p-5 border-b border-[var(--cust-border,#e4e4e7)] flex items-center justify-between gap-3">
            <div className="space-y-2">
              <Bone className="h-5 w-40 rounded-full" />
              <Bone className="h-5 w-56" />
            </div>
            <Bone className="h-4 w-32" />
          </div>
          <div className="p-5 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((p) => (
                <Bone key={p} className="aspect-square rounded-xl" />
              ))}
            </div>
            <div className="rounded-2xl bg-[var(--cust-surface-2,#f1f1f3)]/60 p-4 space-y-3">
              <Bone className="h-14 w-full rounded-xl" />
              <div className="grid grid-cols-2 gap-2.5">
                <Bone className="h-9.5 rounded-xl" />
                <Bone className="h-9.5 rounded-xl" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </CustomerSkeletonFrame>
  );
}

export function CustomerCampaignDetailSkeleton() {
  return (
    <CustomerSkeletonFrame className="space-y-6 max-w-7xl mx-auto">
      <Bone className="h-8 w-36 rounded-xl" />

      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Bone className="h-5 w-24 rounded-full" />
              <Bone className="h-5 w-20 rounded-full" />
            </div>
            <Bone className="h-7 w-72 rounded-lg" />
          </div>
          <Bone className="h-9 w-36 rounded-xl" />
        </div>
        <div className="pt-4 border-t border-[var(--cust-border,#e4e4e7)] flex gap-6">
          <Bone className="h-4 w-44" />
          <Bone className="h-4 w-48" />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 p-1.5 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
        {[0, 1, 2, 3].map((idx) => (
          <Bone key={idx} className="h-8.5 w-28 rounded-xl" />
        ))}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] divide-x divide-[var(--cust-border,#e4e4e7)]">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="p-4 sm:p-5 space-y-2">
            <Bone className="h-3.5 w-24" />
            <Bone className="h-7 w-16" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-4 space-y-2"
          >
            <Bone className="h-4 w-36" />
            <Bone className="h-3 w-48" />
          </div>
        ))}
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerMembersSkeleton() {
  return (
    <CustomerSkeletonFrame className="space-y-6">
      <Bone className="h-8 w-24 rounded-xl" />
      <div className="space-y-2">
        <Bone className="h-7 w-64 rounded-lg" />
        <Bone className="h-4 w-80" />
      </div>

      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 space-y-4">
        <Bone className="h-5 w-48" />
        <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto]">
          <Bone className="h-10 rounded-xl" />
          <Bone className="h-10 rounded-xl" />
          <Bone className="h-10 w-32 rounded-xl" />
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] divide-y divide-[var(--cust-border,#e4e4e7)]">
        <div className="p-5">
          <Bone className="h-5 w-44" />
        </div>
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="p-4 flex items-center justify-between gap-3">
            <div className="space-y-1.5">
              <Bone className="h-4 w-40" />
              <Bone className="h-3 w-48" />
            </div>
            <div className="flex items-center gap-2">
              <Bone className="h-8.5 w-36 rounded-xl" />
              <Bone className="h-8.5 w-20 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerWizardSkeleton() {
  return (
    <CustomerSkeletonFrame className="space-y-6">
      {/* WizardHeader */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-2">
          <Bone className="h-3.5 w-44" />
          <Bone className="h-7 w-72 rounded-lg" />
          <Bone className="h-4 w-80" />
        </div>
        <Bone className="h-12 w-40 rounded-xl" />
      </div>

      {/* 5-step Stepper */}
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-4 sm:p-5 flex items-center justify-between gap-3">
        {[0, 1, 2, 3, 4].map((idx) => (
          <div key={idx} className="flex items-center gap-2.5 flex-1">
            <Bone className="h-9 w-9 rounded-full shrink-0" />
            <div className="hidden md:block space-y-1 flex-1">
              <Bone className="h-2.5 w-14" />
              <Bone className="h-3 w-20" />
            </div>
          </div>
        ))}
      </div>

      {/* Step Body Card */}
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-6 space-y-5">
        <Bone className="h-5 w-48" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Bone className="h-10 rounded-xl" />
          <Bone className="h-10 rounded-xl" />
        </div>
        <Bone className="h-24 w-full rounded-xl" />
      </div>

      {/* WizardFooter */}
      <div className="flex items-center justify-between pt-4 border-t border-[var(--cust-border,#e4e4e7)]">
        <Bone className="h-9.5 w-24 rounded-xl" />
        <Bone className="h-10 w-32 rounded-xl" />
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerFormSkeleton() {
  return (
    <CustomerSkeletonFrame className="max-w-2xl mx-auto space-y-4">
      <Bone className="h-8 w-36 rounded-xl" />
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
        <div className="p-6 border-b border-[var(--cust-border,#e4e4e7)] space-y-2">
          <Bone className="h-6 w-52" />
          <Bone className="h-3.5 w-80" />
        </div>
        <div className="p-6 space-y-4">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="space-y-1.5">
              <Bone className="h-3 w-28" />
              <Bone className="h-10 w-full rounded-xl" />
            </div>
          ))}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Bone className="h-10 rounded-xl" />
            <Bone className="h-10 rounded-xl" />
          </div>
          <Bone className="h-24 w-full rounded-xl" />
        </div>
        <div className="p-4 border-t border-[var(--cust-border,#e4e4e7)] flex justify-end gap-2.5">
          <Bone className="h-9.5 w-20 rounded-xl" />
          <Bone className="h-9.5 w-32 rounded-xl" />
        </div>
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerLocationsListSkeleton() {
  return (
    <CustomerSkeletonFrame className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <Bone className="h-7 w-48 rounded-lg" />
          <Bone className="h-4 w-72" />
        </div>
        <div className="flex items-center gap-2.5">
          <Bone className="h-9.5 w-28 rounded-xl" />
          <Bone className="h-9.5 w-32 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 space-y-3"
          >
            <Bone className="h-5 w-20 rounded-full" />
            <Bone className="h-5 w-3/4" />
            <Bone className="h-3.5 w-full" />
            <div className="pt-3 border-t border-[var(--cust-border,#e4e4e7)] flex items-center justify-between">
              <Bone className="h-3.5 w-20" />
              <Bone className="h-8 w-24 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerImportSkeleton() {
  return (
    <CustomerSkeletonFrame className="max-w-2xl mx-auto">
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
        <div className="p-6 border-b border-[var(--cust-border,#e4e4e7)] flex items-center gap-3">
          <Bone className="h-9 w-9 rounded-xl" />
          <div className="space-y-1.5">
            <Bone className="h-6 w-52" />
            <Bone className="h-3.5 w-72" />
          </div>
        </div>
        <div className="p-6 space-y-4">
          <Bone className="h-44 w-full rounded-2xl" />
          <Bone className="h-10 w-full rounded-xl" />
        </div>
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerSubmitSkeleton() {
  return (
    <CustomerSkeletonFrame className="max-w-xl mx-auto space-y-4">
      <Bone className="h-8 w-44 rounded-xl" />
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
        <div className="p-6 border-b border-[var(--cust-border,#e4e4e7)] space-y-2">
          <Bone className="h-5 w-32 rounded-full" />
          <Bone className="h-6 w-60" />
          <Bone className="h-3.5 w-72" />
        </div>
        <div className="p-6 space-y-5">
          <Bone className="h-11 w-full rounded-xl" />
          <Bone className="h-11 w-full rounded-xl" />
          <Bone className="h-24 w-full rounded-xl" />
          <Bone className="h-11 w-full rounded-xl" />
        </div>
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerReportsSkeleton() {
  return (
    <CustomerSkeletonFrame className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <Bone className="h-7 w-52 rounded-lg" />
          <Bone className="h-4 w-72" />
        </div>
        <div className="flex items-center gap-2.5">
          <Bone className="h-9.5 w-32 rounded-xl" />
          <Bone className="h-9.5 w-28 rounded-xl" />
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-6 sm:p-8 space-y-7">
        <div className="flex flex-col sm:flex-row justify-between gap-4 pb-6 border-b border-[var(--cust-border,#e4e4e7)]">
          <div className="flex items-center gap-2.5">
            <Bone className="h-8 w-8 rounded-lg" />
            <Bone className="h-5 w-32" />
          </div>
          <div className="space-y-1.5">
            <Bone className="h-3.5 w-28" />
            <Bone className="h-3.5 w-24" />
          </div>
        </div>

        <Bone className="h-20 w-full rounded-xl" />

        <div className="rounded-xl border border-[var(--cust-border,#e4e4e7)] divide-y divide-[var(--cust-border,#e4e4e7)]">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div key={idx} className="p-3.5 flex items-center justify-between gap-3">
              <Bone className="h-4 w-44" />
              <Bone className="h-4 w-48 hidden sm:block" />
              <Bone className="h-5 w-24 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerBillingSkeleton() {
  return (
    <CustomerSkeletonFrame className="space-y-8 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <Bone className="h-8 w-8 rounded-xl" />
            <Bone className="h-7 w-56 rounded-lg" />
          </div>
          <Bone className="h-4 w-72" />
        </div>
        <Bone className="h-9 w-28 rounded-xl" />
      </div>

      {/* Quota Card */}
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
        <div className="p-5 border-b border-[var(--cust-border,#e4e4e7)] flex items-center justify-between">
          <div className="space-y-2">
            <Bone className="h-3 w-24" />
            <Bone className="h-6 w-36" />
          </div>
          <Bone className="h-5 w-28" />
        </div>
        <div className="p-6 grid md:grid-cols-2 gap-6 items-center">
          <div className="space-y-2.5">
            <Bone className="h-4 w-40" />
            <Bone className="h-2.5 w-full rounded-full" />
            <Bone className="h-3 w-48" />
          </div>
          <Bone className="h-20 w-full rounded-xl" />
        </div>
      </div>

      {/* 3 Pricing Cards */}
      <div className="grid md:grid-cols-3 gap-5">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-6 space-y-4"
          >
            <Bone className="h-5 w-28" />
            <Bone className="h-8 w-36" />
            <div className="space-y-2.5 pt-3 border-t border-[var(--cust-border,#e4e4e7)]">
              <Bone className="h-3.5 w-3/4" />
              <Bone className="h-3.5 w-2/3" />
              <Bone className="h-3.5 w-4/5" />
            </div>
            <Bone className="h-10 w-full rounded-xl" />
          </div>
        ))}
      </div>

      {/* Transaction History */}
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] divide-y divide-[var(--cust-border,#e4e4e7)]">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="p-4 flex items-center justify-between gap-4">
            <Bone className="h-4 w-32" />
            <Bone className="h-5 w-16 rounded-full" />
            <Bone className="h-4 w-24" />
            <Bone className="h-5 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </CustomerSkeletonFrame>
  );
}

export function CustomerAccountSkeleton() {
  return (
    <CustomerSkeletonFrame className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-2">
          <Bone className="h-7 w-48 rounded-lg" />
          <Bone className="h-4 w-72" />
        </div>
        <Bone className="h-9 w-36 rounded-xl" />
      </div>

      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
        <div className="p-5 border-b border-[var(--cust-border,#e4e4e7)]">
          <Bone className="h-5 w-40" />
        </div>
        <div className="p-6 space-y-5">
          <div className="flex items-center gap-4 pb-4 border-b border-[var(--cust-border,#e4e4e7)]">
            <Bone className="h-16 w-16 rounded-2xl shrink-0" />
            <div className="space-y-2">
              <Bone className="h-5 w-44" />
              <Bone className="h-4 w-56" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Bone className="h-16 rounded-xl" />
            <Bone className="h-16 rounded-xl" />
          </div>
        </div>
      </div>
    </CustomerSkeletonFrame>
  );
}
