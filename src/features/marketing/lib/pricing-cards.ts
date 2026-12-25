import {
  PLAN_CAPABILITIES,
  PLAN_CONFIGS,
  PlanFeature,
  hasPlanFeature,
  type PlanConfig,
} from '@/domain/entities';
import { SubscriptionPlanTier } from '@/domain/enums';

export const MARKETING_PLAN_TIERS: readonly SubscriptionPlanTier[] = [
  SubscriptionPlanTier.FREE,
  SubscriptionPlanTier.STARTER,
  SubscriptionPlanTier.PRO,
];

export type MarketingPricingTranslator = (
  key: string,
  values?: Record<string, string | number>
) => string;

export interface MarketingPricingCard {
  tier: SubscriptionPlanTier;
  name: string;
  price: string;
  desc: string;
  highlighted: boolean;
  badge?: string;
  href: string;
  features: string[];
  buttonText: string;
}

export function formatMarketingPriceVnd(priceMonthlyVnd: number, locale: string): string {
  if (locale === 'en') {
    return `${priceMonthlyVnd.toLocaleString('en-US')}₫`;
  }
  return `${priceMonthlyVnd.toLocaleString('vi-VN')}đ`;
}

export async function resolveMarketingPlanConfigs(
  fetcher: () => Promise<PlanConfig[]>
): Promise<PlanConfig[]> {
  try {
    const configs = await fetcher();
    if (!Array.isArray(configs) || configs.length === 0) {
      return MARKETING_PLAN_TIERS.map((tier) => PLAN_CONFIGS[tier]);
    }
    return MARKETING_PLAN_TIERS.map(
      (tier) => configs.find((config) => config.tier === tier) ?? PLAN_CONFIGS[tier]
    );
  } catch (err) {
    console.warn(
      'Failed to load marketing pricing configs, using PLAN_CONFIGS fallback:',
      err instanceof Error ? err.message : err
    );
    return MARKETING_PLAN_TIERS.map((tier) => PLAN_CONFIGS[tier]);
  }
}

export function buildMarketingPricingCards(
  planConfigs: PlanConfig[],
  locale: string,
  t: MarketingPricingTranslator
): MarketingPricingCard[] {
  const tierMeta: Record<
    SubscriptionPlanTier,
    { nameKey: string; descKey: string; ctaKey: string; href: string }
  > = {
    [SubscriptionPlanTier.FREE]: {
      nameKey: 'freePlan',
      descKey: 'freeDesc',
      ctaKey: 'planFreeCta',
      href: '/login',
    },
    [SubscriptionPlanTier.STARTER]: {
      nameKey: 'starterPlan',
      descKey: 'starterDesc',
      ctaKey: 'planStarterCta',
      href: '/login?plan=starter',
    },
    [SubscriptionPlanTier.PRO]: {
      nameKey: 'proPlan',
      descKey: 'proDesc',
      ctaKey: 'planProCta',
      href: '/login?plan=pro',
    },
  };

  return MARKETING_PLAN_TIERS.map((tier) => {
    const config = planConfigs.find((item) => item.tier === tier) ?? PLAN_CONFIGS[tier];
    const meta = tierMeta[tier];
    const highlighted = Boolean(config.isPopular);
    const capabilities = PLAN_CAPABILITIES[tier];
    const features = [
      t('featureCampaigns', { count: config.maxActiveCampaigns }),
      t('featurePhotos'),
    ];
    if (
      capabilities[PlanFeature.PRESET_TEMPLATES] &&
      hasPlanFeature(tier, PlanFeature.PRINT_PDF_REPORT)
    ) {
      features.push(t('featurePresetAndPdf'));
    }
    if (
      hasPlanFeature(tier, PlanFeature.EXCEL_2SHEET_EXPORT) &&
      hasPlanFeature(tier, PlanFeature.CLONE_CAMPAIGN)
    ) {
      features.push(t('featureExcelAndClone'));
    }
    if (hasPlanFeature(tier, PlanFeature.MULTI_CAMPAIGN_REPORT)) {
      features.push(t('featureMultiCampaign'));
    }
    if (hasPlanFeature(tier, PlanFeature.SUPPORT_247)) {
      features.push(t('featureSupport'));
    }

    return {
      tier,
      name: t(meta.nameKey),
      price: formatMarketingPriceVnd(config.priceMonthlyVnd, locale),
      desc: t(meta.descKey),
      highlighted,
      badge: highlighted ? t('popularBadge') : undefined,
      href: meta.href,
      features,
      buttonText: t(meta.ctaKey),
    };
  });
}
