'use client';

import React, { useState } from 'react';
import { MapPin, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import { ProductMark } from '@/components/product-brand/product-mark';
import { cn } from '@/lib/utils';

type PreviewState = 'approved' | 'pending' | 'rejected';

interface BoothPreviewInteractiveProps {
  boothName: string;
  supervisorName: string;
  checklistItem: string;
  statusVerified: string;
  timestamp: string;
  photoSpec: string;
  complianceRatio: string;
  checklistPass: string;
  tabApproved: string;
  tabPending: string;
  tabRejected: string;
  pendingNote: string;
  rejectedNote: string;
  gpsTag: string;
  boothCardTitle: string;
}

export function BoothPreviewInteractive({
  boothName,
  supervisorName,
  checklistItem,
  statusVerified,
  timestamp,
  photoSpec,
  complianceRatio,
  checklistPass,
  tabApproved,
  tabPending,
  tabRejected,
  pendingNote,
  rejectedNote,
  gpsTag,
  boothCardTitle,
}: BoothPreviewInteractiveProps) {
  const [activeState, setActiveState] = useState<PreviewState>('approved');

  const statusMeta = {
    approved: {
      badgeCls: 'bg-[var(--cust-success-bg,#ecfdf5)] text-[var(--cust-success,#065f46)] border-[#a7f3d0]',
      badgeText: statusVerified,
      icon: CheckCircle2,
      note: complianceRatio,
      rightMetric: checklistPass,
    },
    pending: {
      badgeCls: 'bg-[var(--cust-warning-bg,#fffbeb)] text-[var(--cust-warning,#92400e)] border-[#fde68a]',
      badgeText: tabPending,
      icon: Clock,
      note: pendingNote,
      rightMetric: '4 / 5',
    },
    rejected: {
      badgeCls: 'bg-[var(--cust-danger-bg,#fff1f2)] text-[var(--cust-danger,#be123c)] border-[#fecdd3]',
      badgeText: tabRejected,
      icon: AlertTriangle,
      note: rejectedNote,
      rightMetric: '4 / 5',
    },
  }[activeState];

  const StatusIcon = statusMeta.icon;

  return (
    <div className="mx-auto max-w-lg w-full rounded-2xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white p-4 sm:p-5 shadow-[var(--cust-shadow-card)] space-y-4">
      {/* Header Row with State Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[var(--cust-fg,#18181b)]">
            {boothName}
          </p>
          <p className="text-xs text-[var(--cust-muted,#52525b)] mt-0.5 truncate">
            {checklistItem}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={boothName}
          className="inline-flex items-center gap-1 rounded-xl bg-[var(--cust-bg,#f4f4f6)] p-1 shrink-0"
        >
          {(
            [
              ['approved', tabApproved],
              ['pending', tabPending],
              ['rejected', tabRejected],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeState === key}
              onClick={() => setActiveState(key)}
              className={cn(
                'h-8 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                activeState === key
                  ? 'bg-white text-[var(--cust-fg,#18181b)] font-semibold shadow-2xs'
                  : 'text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Architectural Booth Evidence Canvas (Crisp High-Contrast Overlays >= 7:1) */}
      <div className="relative rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-bg,#f4f4f6)] p-4 flex flex-col justify-between gap-4 min-h-[212px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#18181b] px-2.5 py-1 text-xs font-medium text-white">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{gpsTag}</span>
          </span>
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
              statusMeta.badgeCls
            )}
          >
            <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{statusMeta.badgeText}</span>
          </span>
        </div>

        {/* Clean Booth Architectural Mock */}
        <div className="mx-auto flex w-full max-w-[260px] flex-col items-center gap-2 py-1">
          <div className="flex h-16 w-full items-center justify-center rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)]">
                <ProductMark className="size-4" />
              </span>
              <span className="text-xs font-semibold tracking-tight text-[var(--cust-fg,#18181b)]">
                {boothCardTitle}
              </span>
            </div>
          </div>
          <div className="flex w-4/5 items-center justify-between gap-2">
            <span className="h-5 flex-1 rounded-md border border-[var(--cust-border,#f0f0f3)] bg-white" />
            <span className="h-7 w-7 rounded-full border border-[var(--cust-border,#f0f0f3)] bg-white" />
            <span className="h-5 flex-1 rounded-md border border-[var(--cust-border,#f0f0f3)] bg-white" />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--cust-muted,#52525b)]">
          <span>{photoSpec}</span>
          <span className="tabular-nums">{timestamp}</span>
        </div>
      </div>

      {/* Bottom Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
        <span className="text-[var(--cust-muted,#52525b)]">{statusMeta.note}</span>
        <span className="font-semibold text-[var(--cust-fg,#18181b)] tabular-nums">
          {supervisorName} · {statusMeta.rightMetric}
        </span>
      </div>
    </div>
  );
}
