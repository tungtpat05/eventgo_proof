'use client';

import React from 'react';
import {
  PLAN_CAPABILITIES,
  PLAN_CONFIGS,
  PlanFeature,
  SubscriptionPlanTier,
  hasPlanFeature,
  type PlanConfig,
} from '@/domain/entities';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, Sparkles, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations, useLocale } from 'next-intl';

export interface BillingPlanGridProps {
  planConfigs: PlanConfig[];
  currentTier: SubscriptionPlanTier;
  isCurrentSubActive: boolean;
  onSelectPlan: (targetPlan: SubscriptionPlanTier, planName: string, price: number) => void;
}

const PLAN_TIER_LEVEL: Record<SubscriptionPlanTier, number> = {
  [SubscriptionPlanTier.FREE]: 0,
  [SubscriptionPlanTier.STARTER]: 1,
  [SubscriptionPlanTier.PRO]: 2,
};

export function BillingPlanGrid({
  planConfigs,
  currentTier,
  isCurrentSubActive,
  onSelectPlan,
}: BillingPlanGridProps) {
  const t = useTranslations('billing.plans');
  const tBilling = useTranslations('billing');
  const locale = useLocale();

  const currentTierLevel = isCurrentSubActive ? PLAN_TIER_LEVEL[currentTier] : 0;

  const tiers = [
    SubscriptionPlanTier.FREE,
    SubscriptionPlanTier.STARTER,
    SubscriptionPlanTier.PRO,
  ];

  return (
    <div className="space-y-4">
      <div className="text-center max-w-xl mx-auto space-y-1.5">
        <h2 className="text-xl sm:text-2xl font-bold text-[var(--cust-fg,#18181b)] tracking-tight">
          {t('title')}
        </h2>
        <p className="text-sm text-[var(--cust-muted,#52525b)]">
          {t('subtitle')}
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-5 pt-3 items-stretch">
        {tiers.map((tier) => {
          const config =
            planConfigs.find((p) => p.tier === tier) || PLAN_CONFIGS[tier];
          const isCurrent = currentTier === tier;
          const tierLevel = PLAN_TIER_LEVEL[tier];
          const isHigher = tierLevel > currentTierLevel;
          const isLower = isCurrentSubActive && tierLevel < currentTierLevel;
          const isHighlighted = Boolean(config.isPopular);
          const capabilities = PLAN_CAPABILITIES[tier];
          const hasPresetAndPdf =
            capabilities[PlanFeature.PRESET_TEMPLATES] &&
            hasPlanFeature(tier, PlanFeature.PRINT_PDF_REPORT);
          const hasExcelAndClone =
            hasPlanFeature(tier, PlanFeature.EXCEL_2SHEET_EXPORT) &&
            hasPlanFeature(tier, PlanFeature.CLONE_CAMPAIGN);
          const hasMultiCampaign = hasPlanFeature(tier, PlanFeature.MULTI_CAMPAIGN_REPORT);
          const hasSupport247 = hasPlanFeature(tier, PlanFeature.SUPPORT_247);
          const localizedName = tBilling(`tiers.${tier}.name`);
          const localizedDesc = tBilling(`tiers.${tier}.description`);

          return (
            <Card
              key={tier}
              className={cn(
                'relative flex flex-col justify-between rounded-2xl transition-colors',
                isHighlighted
                  ? 'border border-[#18181b] bg-[#18181b] text-white shadow-[var(--cust-shadow-pop)]'
                  : 'border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] text-[var(--cust-fg,#18181b)] hover:border-[var(--cust-fg,#18181b)]/25',
                isCurrent && !isHighlighted && 'ring-2 ring-[var(--cust-fg,#18181b)]/15'
              )}
            >
              {isHighlighted && (
                <div className="absolute -top-3 left-5">
                  <Badge variant="lime" className="font-semibold text-[10px] tracking-wider uppercase px-3 py-1">
                    {t('popularBadge')}
                  </Badge>
                </div>
              )}

              <CardHeader className="pb-4 pt-6">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className={cn('text-lg font-bold', isHighlighted ? 'text-white' : 'text-[var(--cust-fg,#18181b)]')}>
                    {localizedName}
                  </CardTitle>
                  {isCurrent && (
                    <Badge
                      variant={isHighlighted ? 'lime' : 'outline'}
                      className="text-[11px] font-semibold"
                    >
                      {t('currentPlan')}
                    </Badge>
                  )}
                </div>
                <CardDescription className={cn('text-xs min-h-[32px] mt-1', isHighlighted ? 'text-zinc-300' : 'text-[var(--cust-muted,#52525b)]')}>
                  {localizedDesc}
                </CardDescription>

                <div className="pt-3">
                  {config.priceMonthlyVnd > 0 ? (
                    <div className="flex items-baseline gap-1">
                      <span className={cn('text-3xl font-bold tracking-tight tabular-nums', isHighlighted ? 'text-white' : 'text-[var(--cust-fg,#18181b)]')}>
                        {config.priceMonthlyVnd.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN')}
                      </span>
                      <span className={cn('text-xs font-medium', isHighlighted ? 'text-zinc-400' : 'text-[var(--cust-muted,#52525b)]')}>
                        {t('perMonth')}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-bold tracking-tight tabular-nums">
                        {t('freePrice')}
                      </span>
                      <span className={cn('text-xs font-medium', isHighlighted ? 'text-zinc-400' : 'text-[var(--cust-muted,#52525b)]')}>
                        {t('freeLabel')}
                      </span>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent className="flex-1 pb-6 space-y-3">
                <div
                  className={cn(
                    'pt-3 border-t text-xs font-semibold',
                    isHighlighted
                      ? 'border-white/15 text-zinc-200'
                      : 'border-[var(--cust-border,#e4e4e7)] text-[var(--cust-fg,#18181b)]'
                  )}
                >
                  {t('featuresHeading')}
                </div>
                <ul className={cn('space-y-2.5 text-xs', isHighlighted ? 'text-zinc-300' : 'text-[var(--cust-muted,#52525b)]')}>
                  <li className="flex items-center gap-2">
                    <Check className={cn('h-4 w-4 shrink-0', isHighlighted ? 'text-[#e2f051]' : 'text-emerald-700')} />
                    <span>{t('featureCampaigns', { count: config.maxActiveCampaigns })}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className={cn('h-4 w-4 shrink-0', isHighlighted ? 'text-[#e2f051]' : 'text-emerald-700')} />
                    <span>{t('featureGps')}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className={cn('h-4 w-4 shrink-0', isHighlighted ? 'text-[#e2f051]' : 'text-emerald-700')} />
                    <span>{t('featureReview')}</span>
                  </li>
                  {hasPresetAndPdf && (
                    <li className="flex items-center gap-2">
                      <Check className={cn('h-4 w-4 shrink-0', isHighlighted ? 'text-[#e2f051]' : 'text-emerald-700')} />
                      <span>{t('featurePresetAndPdf')}</span>
                    </li>
                  )}
                  {hasExcelAndClone && (
                    <li className="flex items-center gap-2">
                      <Check className={cn('h-4 w-4 shrink-0', isHighlighted ? 'text-[#e2f051]' : 'text-emerald-700')} />
                      <span>{t('featureExcelAndClone')}</span>
                    </li>
                  )}
                  {hasMultiCampaign && (
                    <li className="flex items-center gap-2">
                      <Check className={cn('h-4 w-4 shrink-0', isHighlighted ? 'text-[#e2f051]' : 'text-emerald-700')} />
                      <span>{t('featureMultiCampaign')}</span>
                    </li>
                  )}
                  {hasSupport247 && (
                    <li
                      className={cn(
                        'flex items-center gap-2 font-semibold',
                        isHighlighted ? 'text-[#e2f051]' : 'text-[var(--cust-fg,#18181b)]'
                      )}
                    >
                      <Sparkles
                        className={cn('h-4 w-4 shrink-0', isHighlighted ? 'text-[#e2f051]' : 'text-emerald-700')}
                      />
                      <span>{t('featureSupport')}</span>
                    </li>
                  )}
                </ul>
              </CardContent>

              <CardFooter className="pt-2 pb-6">
                {tier === SubscriptionPlanTier.FREE ? (
                  <Button variant="outline" className="w-full h-10" disabled>
                    {isCurrent ? t('btnCurrent') : t('btnDefault')}
                  </Button>
                ) : isLower ? (
                  <Button
                    variant="outline"
                    className="w-full h-10 cursor-not-allowed opacity-60"
                    disabled
                    title={t('btnLowerTooltip')}
                  >
                    {t('btnLower')}
                  </Button>
                ) : isCurrent ? (
                  <Button
                    variant={isHighlighted ? 'brand' : 'default'}
                    onClick={() => onSelectPlan(tier, localizedName, config.priceMonthlyVnd)}
                    className="w-full h-10"
                  >
                    {t('btnRenew')}
                  </Button>
                ) : (
                  <Button
                    variant={isHighlighted ? 'brand' : 'default'}
                    onClick={() => onSelectPlan(tier, localizedName, config.priceMonthlyVnd)}
                    className="w-full h-10 gap-1.5"
                  >
                    <span>{isHigher ? t('btnUpgrade', { name: localizedName }) : t('btnSubscribe', { name: localizedName })}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </CardFooter>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
