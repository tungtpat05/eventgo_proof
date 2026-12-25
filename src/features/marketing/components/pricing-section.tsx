import React from 'react';
import { getLocale, getTranslations } from 'next-intl/server';
import { SupabaseSubscriptionRepository } from '@/infrastructure/repositories/supabase-subscription-repository';
import {
  buildMarketingPricingCards,
  resolveMarketingPlanConfigs,
} from '../lib/pricing-cards';
import { PricingSectionView } from './pricing-section-view';

export async function PricingSection() {
  const [t, locale, planConfigs] = await Promise.all([
    getTranslations('marketing.pricing'),
    getLocale(),
    resolveMarketingPlanConfigs(() => new SupabaseSubscriptionRepository().getPlanConfigs()),
  ]);

  const plans = buildMarketingPricingCards(planConfigs, locale, t);

  return (
    <PricingSectionView
      plans={plans}
      labels={{
        b2bBadge: t('b2bBadge'),
        title: t('title'),
        subtitle: t('subtitle'),
        perMonth: t('perMonth'),
        includedLabel: t('includedLabel'),
        featureIncludedLabel: t('featureIncludedLabel'),
        featureExcludedLabel: t('featureExcludedLabel'),
      }}
    />
  );
}
