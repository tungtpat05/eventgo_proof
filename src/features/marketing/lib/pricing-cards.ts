import {
  PLAN_CONFIGS,
  PlanFeature,
  type PlanConfig,
} from '@/domain/entities';
import { SubscriptionPlanTier } from '@/domain/enums';
import {
  buildPlanMatrixFeatureItems,
  type PlanMatrixFeatureItem,
} from '@/lib/i18n/plan-presenter';

export const MARKETING_PLAN_TIERS: readonly SubscriptionPlanTier[] = [
  SubscriptionPlanTier.FREE,
  SubscriptionPlanTier.STARTER,
  SubscriptionPlanTier.PRO,
];

export type MarketingPricingTranslator = (
  key: string,
  values?: Record<string, string | number>
) => string;

export interface MarketingPricingFeatureItem extends PlanMatrixFeatureItem {
  label: string;
  included: boolean;
  feature?: PlanFeature;
}

export interface MarketingPricingCard {
  tier: SubscriptionPlanTier;
  name: string;
  price: string;
  desc: string;
  highlighted: boolean;
  badge?: string;
  href: string;
  featureItems: MarketingPricingFeatureItem[];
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
    const featureItems = buildPlanMatrixFeatureItems(tier, config.maxActiveCampaigns, t);
    const features = featureItems.filter((item) => item.included).map((item) => item.label);

    return {
      tier,
      name: t(meta.nameKey),
      price: formatMarketingPriceVnd(config.priceMonthlyVnd, locale),
      desc: t(meta.descKey),
      highlighted,
      badge: highlighted ? t('popularBadge') : undefined,
      href: meta.href,
      featureItems,
      features,
      buttonText: t(meta.ctaKey),
    };
  });
}
