'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { CampaignStatus } from '@/domain/enums';
import { StatusBadge } from '@/components/shared/status-badge';
import { TablePagination } from '@/components/shared/table-pagination';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  ScanEye,
  Calendar,
  ArrowRight,
  Tag,
  MapPin,
  Search,
  Store,
  CheckCircle2,
} from 'lucide-react';
import { formatDate, cn } from '@/lib/utils';
import { useTranslations, useLocale } from 'next-intl';

export interface SupervisionCampaignItem {
  id: string;
  title: string;
  brandName?: string | null;
  companyName?: string | null;
  description?: string | null;
  startDate: Date | string;
  endDate: Date | string;
  status: CampaignStatus;
  assignedBoothsCount: number;
}

interface SupervisionCampaignListProps {
  campaigns: SupervisionCampaignItem[];
}

type TabType = 'ALL' | 'ACTIVE' | 'COMPLETED';

export function SupervisionCampaignList({ campaigns }: SupervisionCampaignListProps) {
  const t = useTranslations('operations.supervision');
  const locale = useLocale();

  const [activeTab, setActiveTab] = useState<TabType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  const counts = useMemo(() => {
    const active = campaigns.filter((c) => c.status === CampaignStatus.ACTIVE).length;
    const completed = campaigns.filter((c) => c.status === CampaignStatus.COMPLETED).length;
    const totalBooths = campaigns.reduce((acc, c) => acc + (c.assignedBoothsCount || 0), 0);
    return {
      all: campaigns.length,
      active,
      completed,
      totalBooths,
    };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      if (activeTab === 'ACTIVE' && c.status !== CampaignStatus.ACTIVE) return false;
      if (activeTab === 'COMPLETED' && c.status !== CampaignStatus.COMPLETED) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = c.title.toLowerCase().includes(q);
        const matchesBrand = c.brandName?.toLowerCase().includes(q);
        const matchesCompany = c.companyName?.toLowerCase().includes(q);
        return Boolean(matchesTitle || matchesBrand || matchesCompany);
      }

      return true;
    });
  }, [campaigns, activeTab, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredCampaigns.length / itemsPerPage));
  const paginatedCampaigns = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredCampaigns.slice(start, start + itemsPerPage);
  }, [filteredCampaigns, currentPage, itemsPerPage]);

  const tabs: { id: TabType; label: string; count: number }[] = [
    { id: 'ALL', label: t('tabAll'), count: counts.all },
    { id: 'ACTIVE', label: t('tabActive'), count: counts.active },
    { id: 'COMPLETED', label: t('tabCompleted'), count: counts.completed },
  ];

  return (
    <div className="space-y-6">
      {/* Unified KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cust-border,#e4e4e7)] overflow-hidden">
        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('kpiTotalCampaigns')}</p>
            <p className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] mt-1 tabular-nums">
              {counts.all}
            </p>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)]">
            <ScanEye className="h-4.5 w-4.5" />
          </div>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('kpiActive')}</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] tabular-nums">
                {counts.active}
              </span>
              {counts.active > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  {t('runningBadge')}
                </span>
              )}
            </div>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="h-4.5 w-4.5" />
          </div>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('kpiTotalBooths')}</p>
            <p className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] mt-1 tabular-nums">
              {counts.totalBooths}
            </p>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)]">
            <Store className="h-4.5 w-4.5" />
          </div>
        </div>
      </div>

      {/* Filter Toolbar & Campaign Grid */}
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)] overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 border-b border-[var(--cust-border,#e4e4e7)]">
          <div className="flex items-center gap-1 bg-[var(--cust-surface-2,#f1f1f3)] p-1 rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-x-auto max-w-full">
            {tabs.map((tab) => {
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
                    'px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5',
                    isActive
                      ? 'bg-[var(--cust-surface,#ffffff)] text-[var(--cust-fg,#18181b)] font-semibold shadow-2xs'
                      : 'text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]'
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'tabular-nums text-[11px] px-1.5 py-0.5 rounded-full leading-none',
                      isActive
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
              placeholder={t('searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9 h-9 text-xs"
            />
          </div>
        </div>

        {filteredCampaigns.length === 0 ? (
          <div className="p-10 text-center text-xs text-[var(--cust-muted,#52525b)]">
            {t('filterEmpty')}
          </div>
        ) : (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedCampaigns.map((campaign) => (
              <Link
                key={campaign.id}
                href={`/campaigns/supervision/${campaign.id}`}
                className="block group cursor-pointer"
              >
                <Card className="h-full border-[var(--cust-border,#e4e4e7)] transition-colors hover:border-[var(--cust-fg,#18181b)]/30 rounded-2xl flex flex-col justify-between">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--cust-fg,#18181b)] bg-[var(--cust-surface-2,#f1f1f3)] px-2.5 py-0.5 rounded-full">
                        <Tag className="h-3 w-3 text-[var(--cust-muted,#52525b)]" />
                        {campaign.brandName || campaign.companyName || 'Brand'}
                      </span>
                      <StatusBadge status={campaign.status} />
                    </div>
                    <CardTitle className="text-base font-bold text-[var(--cust-fg,#18181b)] line-clamp-1">
                      {campaign.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {campaign.description && (
                      <p className="text-xs text-[var(--cust-muted,#52525b)] line-clamp-2 leading-relaxed">
                        {campaign.description}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-[var(--cust-fg,#18181b)] bg-[var(--cust-surface-2,#f1f1f3)] px-3 py-2 rounded-xl">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Store className="h-3.5 w-3.5" />
                        {t('assignedBoothsBadge', { count: campaign.assignedBoothsCount || 0 })}
                      </span>
                      <span className="text-[11px] text-[var(--cust-muted,#52525b)] flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        GPS Check
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[var(--cust-muted,#52525b)] pt-2.5 border-t border-[var(--cust-border,#e4e4e7)]">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>
                          {formatDate(campaign.startDate, locale)} – {formatDate(campaign.endDate, locale)}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[var(--cust-fg,#18181b)] font-semibold group-hover:translate-x-0.5 transition-transform text-xs">
                        {t('btnStartWork')} <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}

        {filteredCampaigns.length > 0 && (
          <TablePagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredCampaigns.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
          />
        )}
      </div>
    </div>
  );
}
