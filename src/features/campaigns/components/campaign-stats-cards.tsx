'use client';

import React from 'react';
import { useTranslations } from 'next-intl';

interface CampaignStatsCardsProps {
  totalCampaigns: number;
  activeCampaigns: number;
  draftCampaigns: number;
  totalBooths: number;
  totalLocations: number;
}

export function CampaignStatsCards({
  totalCampaigns,
  activeCampaigns,
  draftCampaigns,
  totalBooths,
  totalLocations,
}: CampaignStatsCardsProps) {
  const t = useTranslations('campaigns.stats');
  const currentYear = new Date().getFullYear();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cust-border,#e4e4e7)] overflow-hidden">
      <div className="p-4 sm:p-5">
        <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('totalCampaigns')}</p>
        <div className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] tabular-nums">
          {totalCampaigns}
        </div>
        <p className="mt-1 text-xs text-[var(--cust-muted,#52525b)]">{t('inYear', { year: currentYear })}</p>
      </div>

      <div className="p-4 sm:p-5">
        <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('active')}</p>
        <div className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] tabular-nums">
          {activeCampaigns}
        </div>
        {activeCampaigns > 0 ? (
          <div className="mt-1 flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            {t('runningSmoothly')}
          </div>
        ) : (
          <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--cust-muted,#52525b)] font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-300" />
            {t('noActiveCampaigns')}
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5">
        <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('pendingSetup')}</p>
        <div className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] tabular-nums">
          {draftCampaigns}
        </div>
        {draftCampaigns > 0 ? (
          <div className="mt-1 flex items-center gap-1.5 text-xs text-amber-700 font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
            {t('needsCompletion')}
          </div>
        ) : (
          <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--cust-muted,#52525b)] font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-300" />
            {t('noDrafts')}
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5">
        <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('totalBooths')}</p>
        <div className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] tabular-nums">
          {totalBooths}
        </div>
        <p className="mt-1 text-xs text-[var(--cust-muted,#52525b)]">{t('atLocations', { count: totalLocations })}</p>
      </div>
    </div>
  );
}
