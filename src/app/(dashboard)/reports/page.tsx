import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { getManagedCampaignsUseCase } from '@/application/use-cases/campaigns/get-managed-campaigns';
import {
  getMultiCampaignReportUseCase,
  type MultiCampaignFilterInput,
} from '@/application/use-cases/reports/get-multi-campaign-report';
import { loadSingleCampaignReportData } from '@/application/use-cases/reports/get-single-campaign-report';
import { getEffectiveUserPlanTierUseCase } from '@/application/use-cases/subscriptions/plan-entitlement';
import { PlanFeature, hasPlanFeature } from '@/domain/entities';
import { SubscriptionPlanTier } from '@/domain/enums';
import { buttonVariants } from '@/components/ui/button';
import {
  MultiCampaignLockedView,
  MultiCampaignReportView,
  type MultiCampaignFiltersState,
} from '@/features/reports/components/multi-campaign-report-view';
import { ReportView } from '@/features/reports/components/report-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('reports.page');
  return {
    title: t('metaTitle'),
  };
}

interface ReportsPageSearchParams {
  campaignId?: string;
  mode?: string;
  brand?: string;
  status?: string;
  from?: string;
  to?: string;
  campaignIds?: string | string[];
}

interface ReportsPageProps {
  searchParams: Promise<ReportsPageSearchParams>;
}

function parseCampaignIdsParam(raw: string | string[] | undefined): string[] {
  if (!raw) return [];
  const parts = Array.isArray(raw) ? raw : [raw];
  return Array.from(
    new Set(
      parts
        .flatMap((part) => part.split(','))
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
    )
  );
}

export default async function ReportsPage({ searchParams }: ReportsPageProps) {
  const [t, params, managedCampaigns, session] = await Promise.all([
    getTranslations('reports.page'),
    searchParams,
    getManagedCampaignsUseCase(),
    getCurrentUserSession(),
  ]);

  const userPlanTier = session?.user
    ? await getEffectiveUserPlanTierUseCase(session.user.id)
    : SubscriptionPlanTier.FREE;
  const canAccessMultiCampaign = hasPlanFeature(
    userPlanTier,
    PlanFeature.MULTI_CAMPAIGN_REPORT
  );

  const mode: 'single' | 'multi' = params.mode === 'multi' ? 'multi' : 'single';
  if (
    mode === 'single' &&
    params.campaignId &&
    managedCampaigns.length > 0 &&
    !managedCampaigns.some((c) => c.id === params.campaignId)
  ) {
    redirect('/reports');
  }
  const selectedCampaign =
    managedCampaigns.find((c) => c.id === params.campaignId) || managedCampaigns[0] || null;

  if (mode === 'multi') {
    if (!canAccessMultiCampaign || !session?.user) {
      return <MultiCampaignLockedView singleCampaignId={selectedCampaign?.id} />;
    }

    const parsedStatus: MultiCampaignFiltersState['status'] =
      params.status === 'ACTIVE' || params.status === 'COMPLETED' ? params.status : 'ALL';
    const parsedCampaignIds = parseCampaignIdsParam(params.campaignIds);
    const initialFilters: MultiCampaignFiltersState = {
      brand: params.brand?.trim() || 'ALL',
      status: parsedStatus,
      from: params.from?.trim() || '',
      to: params.to?.trim() || '',
      campaignIds: parsedCampaignIds,
    };

    const filterInput: MultiCampaignFilterInput = {
      brandName: initialFilters.brand !== 'ALL' ? initialFilters.brand : undefined,
      status: initialFilters.status,
      dateFrom: initialFilters.from || undefined,
      dateTo: initialFilters.to || undefined,
      campaignIds:
        initialFilters.campaignIds.length > 0 ? initialFilters.campaignIds : undefined,
    };

    const multiReport = await getMultiCampaignReportUseCase(
      session.user.id,
      managedCampaigns,
      filterInput
    );

    return (
      <MultiCampaignReportView
        key={JSON.stringify(initialFilters)}
        report={multiReport}
        initialFilters={initialFilters}
        canAccessMultiCampaign={canAccessMultiCampaign}
        singleCampaignId={selectedCampaign?.id}
      />
    );
  }

  if (!selectedCampaign) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-12 text-center bg-[var(--cust-surface,#ffffff)] space-y-4">
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">{t('empty')}</p>
          <p className="text-xs text-[var(--cust-muted,#52525b)]">{t('emptyHint')}</p>
        </div>
        <Link
          href="/campaigns/managed"
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          {t('emptyAction')}
        </Link>
      </div>
    );
  }

  const reportData = await loadSingleCampaignReportData(selectedCampaign);

  return (
    <ReportView
      campaign={reportData.campaign}
      campaigns={managedCampaigns}
      locations={reportData.locations}
      locationStats={reportData.locationStats}
      detailRows={reportData.detailRows}
      canExportExcel={reportData.canExportExcel}
      canAccessMultiCampaign={canAccessMultiCampaign}
    />
  );
}
