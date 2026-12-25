import React from 'react';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { getEffectiveUserPlanTierUseCase } from '@/application/use-cases/subscriptions/plan-entitlement';
import { PlanFeature, hasPlanFeature } from '@/domain/entities';
import { SubscriptionPlanTier } from '@/domain/enums';
import { AiCampaignBuilderWorkspace } from '@/features/campaigns/components/ai/ai-campaign-builder-workspace';
import { AiCampaignLockedView } from '@/features/campaigns/components/ai/ai-campaign-locked-view';
import { NewCampaignModeSwitcher } from '@/features/campaigns/components/wizard/new-campaign-mode-switcher';
import { NewCampaignStep1 } from '@/features/campaigns/components/wizard/new-campaign-step1';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('campaigns.wizard');
  return {
    title: t('metaNewTitle'),
  };
}

interface NewCampaignPageProps {
  searchParams: Promise<{ mode?: string }>;
}

export default async function NewCampaignPage({ searchParams }: NewCampaignPageProps) {
  const [session, params, t] = await Promise.all([
    getCurrentUserSession(),
    searchParams,
    getTranslations('campaigns.wizard'),
  ]);

  const userPlanTier = session?.user?.id
    ? await getEffectiveUserPlanTierUseCase(session.user.id)
    : SubscriptionPlanTier.FREE;
  const canUseAiBuilder = hasPlanFeature(
    userPlanTier,
    PlanFeature.AI_CAMPAIGN_BUILDER
  );

  const mode: 'manual' | 'ai' = params.mode === 'ai' ? 'ai' : 'manual';

  return (
    <section aria-label={t('title')} className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <NewCampaignModeSwitcher mode={mode} canUseAiBuilder={canUseAiBuilder} />
      </div>

      {mode === 'ai' ? (
        canUseAiBuilder ? (
          <AiCampaignBuilderWorkspace />
        ) : (
          <AiCampaignLockedView />
        )
      ) : (
        <NewCampaignStep1 />
      )}
    </section>
  );
}
