import React from 'react';
import Link from 'next/link';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { getManagedCampaignsUseCase } from '@/application/use-cases/campaigns/get-managed-campaigns';
import { loadSingleCampaignReportData } from '@/application/use-cases/reports/get-single-campaign-report';
import { Button } from '@/components/ui/button';
import { ReportView } from '@/features/reports/components/report-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('reports.page');
  return {
    title: t('metaTitle'),
  };
}

interface ReportsPageProps {
  searchParams: Promise<{ campaignId?: string }>;
}

export default async function ReportsPage({ searchParams }: ReportsPageProps) {
  const [t, { campaignId }, managedCampaigns] = await Promise.all([
    getTranslations('reports.page'),
    searchParams,
    getManagedCampaignsUseCase(),
  ]);

  const selectedCampaign =
    managedCampaigns.find((c) => c.id === campaignId) || managedCampaigns[0] || null;

  if (!selectedCampaign) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-12 text-center bg-[var(--cust-surface,#ffffff)] space-y-4">
        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">{t('empty')}</p>
          <p className="text-xs text-[var(--cust-muted,#52525b)]">{t('emptyHint')}</p>
        </div>
        <Link href="/campaigns/managed" className="inline-block">
          <Button variant="outline" size="sm">
            {t('emptyAction')}
          </Button>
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
      canAccessMultiCampaign={false}
    />
  );
}
