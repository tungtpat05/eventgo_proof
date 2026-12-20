'use client';

import React, { useState, useMemo } from 'react';
import { Campaign } from '@/domain/entities';
import { CampaignRole } from '@/domain/enums';
import { CampaignCard } from './campaign-card';
import { TablePagination } from '@/components/shared/table-pagination';
import { Input } from '@/components/ui/input';
import { Search, FolderKanban, ScanEye, CheckCheck, Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

interface DashboardCampaignConsoleProps {
  campaigns: Campaign[];
}

type RoleFilterType = 'ALL' | CampaignRole.MANAGER | CampaignRole.SUPERVISOR | CampaignRole.APPROVER;

export function DashboardCampaignConsole({ campaigns }: DashboardCampaignConsoleProps) {
  const t = useTranslations('campaigns.dashboard');
  const tCommon = useTranslations('common');

  const [activeRole, setActiveRole] = useState<RoleFilterType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  const roleCounts = useMemo(() => {
    return {
      all: campaigns.length,
      managed: campaigns.filter((c) => c.currentUserRole === CampaignRole.MANAGER).length,
      supervised: campaigns.filter((c) => c.currentUserRole === CampaignRole.SUPERVISOR).length,
      approving: campaigns.filter((c) => c.currentUserRole === CampaignRole.APPROVER).length,
    };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      if (activeRole !== 'ALL' && c.currentUserRole !== activeRole) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = c.title.toLowerCase().includes(q);
        const matchesBrand = c.brandName?.toLowerCase().includes(q);
        const matchesCompany = c.companyName?.toLowerCase().includes(q);
        return Boolean(matchesTitle || matchesBrand || matchesCompany);
      }

      return true;
    });
  }, [campaigns, activeRole, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredCampaigns.length / itemsPerPage));
  const paginatedCampaigns = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredCampaigns.slice(start, start + itemsPerPage);
  }, [filteredCampaigns, currentPage, itemsPerPage]);

  const tabs: { id: RoleFilterType; label: string; count: number; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'ALL', label: t('tabRoleAll'), count: roleCounts.all, icon: Layers },
    { id: CampaignRole.MANAGER, label: t('tabRoleManaged'), count: roleCounts.managed, icon: FolderKanban },
    { id: CampaignRole.SUPERVISOR, label: t('tabRoleSupervised'), count: roleCounts.supervised, icon: ScanEye },
    { id: CampaignRole.APPROVER, label: t('tabRoleApproving'), count: roleCounts.approving, icon: CheckCheck },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 sm:p-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)]">
        <div className="flex items-center gap-1 bg-[var(--cust-surface-2,#f1f1f3)] p-1 rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-x-auto max-w-full">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeRole === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveRole(tab.id);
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
                    'text-[11px] tabular-nums px-1.5 py-0.5 rounded-full leading-none',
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
            placeholder={t('searchCampaignsPlaceholder')}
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
        <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-10 text-center text-xs text-[var(--cust-muted,#52525b)]">
          {searchQuery ? tCommon('actions.search') : t('groupManagedEmpty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {paginatedCampaigns.map((campaign) => (
            <CampaignCard key={campaign.id} campaign={campaign} />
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
          className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]"
        />
      )}
    </div>
  );
}
