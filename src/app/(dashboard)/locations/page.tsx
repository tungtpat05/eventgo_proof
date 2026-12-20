import React, { Suspense } from 'react';
import Link from 'next/link';
import { getLocationsUseCase } from '@/application/use-cases/locations/get-locations';
import { getCampaignsUseCase } from '@/application/use-cases/campaigns/get-campaigns';
import { LocationList } from '@/features/locations/components/location-list';
import { CustomerLocationsListSkeleton } from '@/features/dashboard/components/customer-skeletons';
import { Button } from '@/components/ui/button';
import { PlusCircle, FileSpreadsheet } from 'lucide-react';
import { Metadata } from 'next';
import { CampaignRole } from '@/domain/enums';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('locations.page');
  return {
    title: t('metaTitle'),
  };
}

interface LocationsPageProps {
  searchParams: Promise<{ campaignId?: string }>;
}

async function LocationsListContent({ campaignId }: { campaignId?: string }) {
  const [t, locations, campaigns] = await Promise.all([
    getTranslations('locations.page'),
    getLocationsUseCase(campaignId),
    getCampaignsUseCase(),
  ]);

  const selectedCampaign = campaigns.find((c) => c.id === campaignId);
  const canManage = selectedCampaign
    ? selectedCampaign.currentUserRole === CampaignRole.MANAGER
    : campaigns.some((campaign) => campaign.currentUserRole === CampaignRole.MANAGER);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
            {t('pageTitle')}
          </h1>
          <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">
            {selectedCampaign
              ? t('campaignSubtitle', { title: selectedCampaign.title })
              : t('accessibleSubtitle')}
          </p>
        </div>

        {canManage && (
          <div className="flex items-center gap-2.5">
            <Link href={campaignId ? `/locations/import?campaignId=${campaignId}` : '/locations/import'}>
              <Button variant="outline" size="sm" className="gap-1.5 text-xs h-9.5">
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                {t('btnImport')}
              </Button>
            </Link>

            <Link href={campaignId ? `/locations/new?campaignId=${campaignId}` : '/locations/new'}>
              <Button size="sm" className="gap-1.5 text-xs h-9.5">
                <PlusCircle className="h-4 w-4" />
                {t('btnCreate')}
              </Button>
            </Link>
          </div>
        )}
      </div>

      <LocationList locations={locations} />
    </div>
  );
}

export default async function LocationsPage({ searchParams }: LocationsPageProps) {
  const { campaignId } = await searchParams;

  return (
    <Suspense fallback={<CustomerLocationsListSkeleton />}>
      <LocationsListContent campaignId={campaignId} />
    </Suspense>
  );
}
