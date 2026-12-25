import React from 'react';
import Link from 'next/link';
import { getManagedCampaignsWithProgressUseCase } from '@/application/use-cases/campaigns/get-managed-campaigns-with-progress';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { getEffectivePlanTiersForOwnersUseCase } from '@/application/use-cases/subscriptions/plan-entitlement';
import { CampaignStatsCards } from '@/features/campaigns/components/campaign-stats-cards';
import { CampaignTable } from '@/features/campaigns/components/campaign-table';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Plus, Sparkles } from 'lucide-react';
import { Metadata } from 'next';
import { PlanFeature, hasPlanFeature } from '@/domain/entities';
import { CampaignStatus, SubscriptionPlanTier } from '@/domain/enums';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('campaigns.managed');
  return { title: t('metaTitle') };
}

export default async function ManagedCampaignsPage() {
  const [campaigns, session, t] = await Promise.all([
    getManagedCampaignsWithProgressUseCase(),
    getCurrentUserSession(),
    getTranslations('campaigns.managed'),
  ]);

  const ownerTierMap = await getEffectivePlanTiersForOwnersUseCase(
    campaigns.map((c) => c.createdBy)
  );
  const canCloneByCampaignId: Record<string, boolean> = {};
  for (const campaign of campaigns) {
    const ownerTier = ownerTierMap.get(campaign.createdBy) ?? SubscriptionPlanTier.FREE;
    canCloneByCampaignId[campaign.id] = hasPlanFeature(ownerTier, PlanFeature.CLONE_CAMPAIGN);
  }
  const isSystemAdmin = Boolean(session?.user?.isSystemAdmin);

  const totalCampaigns = campaigns.length;
  const activeCampaigns = campaigns.filter((c) => c.status === CampaignStatus.ACTIVE).length;
  const draftCampaigns = campaigns.filter((c) => c.status === CampaignStatus.DRAFT).length;
  const totalBooths = campaigns.reduce((acc, c) => acc + c.boothCount, 0);
  const totalLocations = campaigns.reduce((acc, c) => acc + c.locationCount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cust-muted,#52525b)]">
            {t('eyebrow')}
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] mt-0.5">
            {t('title')}
          </h1>
          <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">
            {t('subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <Link
            href="/campaigns/new?mode=ai"
            className={cn(
              buttonVariants({ variant: 'outline', size: 'default' }),
              'gap-2 h-10 px-3.5'
            )}
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--cust-fg,#18181b)]" />
            <span>{t('aiCreateBtn')}</span>
            <Badge
              variant="lime"
              className="px-1.5 py-0 text-[10px] leading-4 tracking-wide"
            >
              {t('proBadge')}
            </Badge>
          </Link>

          <Link
            href="/campaigns/new"
            className={cn(
              buttonVariants({ variant: 'default', size: 'default' }),
              'gap-1.5 h-10 px-4'
            )}
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>{t('createBtn')}</span>
          </Link>
        </div>
      </div>

      <CampaignStatsCards
        totalCampaigns={totalCampaigns}
        activeCampaigns={activeCampaigns}
        draftCampaigns={draftCampaigns}
        totalBooths={totalBooths}
        totalLocations={totalLocations}
      />

      <CampaignTable
        campaigns={campaigns}
        canCloneByCampaignId={canCloneByCampaignId}
        isSystemAdmin={isSystemAdmin}
      />
    </div>
  );
}
