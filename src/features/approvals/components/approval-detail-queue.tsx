'use client';

import React, { useState, useMemo } from 'react';
import { Submission, ChecklistItem, Booth } from '@/domain/entities';
import { ReviewPanel } from './review-panel';
import { TablePagination } from '@/components/shared/table-pagination';
import { Input } from '@/components/ui/input';
import {
  Clock,
  AlertTriangle,
  CheckCircle2,
  Search,
  CheckCheck,
  Layers,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

export interface EnrichedSubmissionItem {
  submission: Submission;
  booth: Booth | null;
  boothName: string;
  checklistItem: ChecklistItem | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  location: any;
}

interface ApprovalDetailQueueProps {
  campaignId: string;
  submissions: EnrichedSubmissionItem[];
}

type TabType = 'PENDING' | 'NEEDS_REVISION' | 'APPROVED' | 'ALL';

export function ApprovalDetailQueue({ campaignId, submissions }: ApprovalDetailQueueProps) {
  const t = useTranslations('operations.approvals');

  const initialTab: TabType = useMemo(() => {
    const hasPending = submissions.some((s) => s.submission.status === 'SUBMITTED');
    if (hasPending) return 'PENDING';
    const hasRevision = submissions.some((s) => s.submission.status === 'NEEDS_REVISION');
    if (hasRevision) return 'NEEDS_REVISION';
    const hasApproved = submissions.some((s) => s.submission.status === 'APPROVED');
    if (hasApproved) return 'APPROVED';
    return 'ALL';
  }, [submissions]);

  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  const counts = useMemo(() => {
    return {
      pending: submissions.filter((s) => s.submission.status === 'SUBMITTED').length,
      revision: submissions.filter((s) => s.submission.status === 'NEEDS_REVISION').length,
      approved: submissions.filter((s) => s.submission.status === 'APPROVED').length,
      all: submissions.length,
    };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((item) => {
      if (activeTab === 'PENDING' && item.submission.status !== 'SUBMITTED') return false;
      if (activeTab === 'NEEDS_REVISION' && item.submission.status !== 'NEEDS_REVISION') return false;
      if (activeTab === 'APPROVED' && item.submission.status !== 'APPROVED') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesBooth = item.boothName?.toLowerCase().includes(q);
        const matchesLocation = item.location?.name?.toLowerCase().includes(q) || item.location?.city?.toLowerCase().includes(q);
        const matchesCriteria = item.checklistItem?.title?.toLowerCase().includes(q);
        return Boolean(matchesBooth || matchesLocation || matchesCriteria);
      }

      return true;
    });
  }, [submissions, activeTab, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredSubmissions.length / itemsPerPage));
  const paginatedSubmissions = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredSubmissions.slice(start, start + itemsPerPage);
  }, [filteredSubmissions, currentPage, itemsPerPage]);

  const tabs: {
    id: TabType;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    badgeClass?: string;
  }[] = [
    {
      id: 'PENDING',
      label: t('tabPending'),
      count: counts.pending,
      icon: Clock,
      badgeClass: counts.pending > 0 ? 'bg-amber-100 text-amber-800' : undefined,
    },
    {
      id: 'NEEDS_REVISION',
      label: t('tabNeedsRevision'),
      count: counts.revision,
      icon: AlertTriangle,
      badgeClass: counts.revision > 0 ? 'bg-rose-100 text-rose-800' : undefined,
    },
    {
      id: 'APPROVED',
      label: t('tabApproved'),
      count: counts.approved,
      icon: CheckCircle2,
      badgeClass: counts.approved > 0 ? 'bg-emerald-100 text-emerald-800' : undefined,
    },
    {
      id: 'ALL',
      label: t('tabAllSubmissions'),
      count: counts.all,
      icon: Layers,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 sm:p-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)]">
        <div className="flex items-center gap-1 bg-[var(--cust-surface-2,#f1f1f3)] p-1 rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-x-auto max-w-full">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setCurrentPage(1);
                }}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer whitespace-nowrap',
                  isActive
                    ? 'bg-[var(--cust-surface,#ffffff)] text-[var(--cust-fg,#18181b)] font-semibold shadow-2xs'
                    : 'text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'tabular-nums text-[11px] px-1.5 py-0.5 rounded-full leading-none',
                    tab.badgeClass
                      ? `${tab.badgeClass} font-semibold`
                      : isActive
                        ? 'bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] font-semibold'
                        : 'text-[var(--cust-muted,#52525b)]'
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--cust-muted,#52525b)]" />
          <Input
            type="text"
            placeholder={t('searchSubmissionsPlaceholder')}
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="pl-9 h-9 text-xs"
          />
        </div>
      </div>

      {filteredSubmissions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-12 text-center bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)]">
          {activeTab === 'PENDING' ? (
            <>
              <CheckCheck className="h-10 w-10 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-[var(--cust-fg,#18181b)]">{t('emptyPendingTitle')}</p>
              <p className="text-xs text-[var(--cust-muted,#52525b)] mt-1 max-w-md mx-auto">{t('emptyPendingDesc')}</p>
            </>
          ) : activeTab === 'NEEDS_REVISION' ? (
            <>
              <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-[var(--cust-fg,#18181b)]">{t('emptyRevisionTitle')}</p>
              <p className="text-xs text-[var(--cust-muted,#52525b)] mt-1 max-w-md mx-auto">{t('emptyRevisionDesc')}</p>
            </>
          ) : activeTab === 'APPROVED' ? (
            <>
              <Clock className="h-10 w-10 text-[var(--cust-muted,#52525b)]/40 mx-auto mb-2" />
              <p className="text-sm font-bold text-[var(--cust-fg,#18181b)]">{t('emptyApprovedTitle')}</p>
              <p className="text-xs text-[var(--cust-muted,#52525b)] mt-1 max-w-md mx-auto">{t('emptyApprovedDesc')}</p>
            </>
          ) : (
            <p className="text-xs text-[var(--cust-muted,#52525b)]">Không tìm thấy bài nộp nào phù hợp.</p>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {paginatedSubmissions.map(({ submission, location, checklistItem, boothName }) => (
            <ReviewPanel
              key={submission.id}
              submission={submission}
              location={location}
              checklistItem={checklistItem}
              boothName={boothName}
              campaignId={campaignId}
            />
          ))}

          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredSubmissions.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]"
          />
        </div>
      )}
    </div>
  );
}
