import { PlanConfig, PlanFeature, hasPlanFeature } from '@/domain/entities';
import { SubscriptionPlanTier } from '@/domain/enums';

export interface PlanMatrixFeatureItem {
  label: string;
  included: boolean;
  feature?: PlanFeature;
}

/**
 * Return a localized copy of PlanConfig with translated name and description.
 */
export function getLocalizedPlanConfig(
  config: PlanConfig,
  t: (key: string, values?: Record<string, string | number>) => string
): PlanConfig {
  return {
    ...config,
    name: t(`tiers.${config.tier}.name`),
    description: t(`tiers.${config.tier}.description`),
  };
}

/**
 * Build the ordered 9-row capability matrix for a plan card across Marketing and Billing UIs.
 */
export function buildPlanMatrixFeatureItems(
  tier: SubscriptionPlanTier,
  maxActiveCampaigns: number,
  t: (key: string, values?: Record<string, string | number>) => string
): PlanMatrixFeatureItem[] {
  return [
    {
      label: t('featureCampaigns', { count: maxActiveCampaigns }),
      included: true,
    },
    {
      label: t('featureGpsReview'),
      included: true,
    },
    {
      label: t('featurePresetTemplates'),
      included: hasPlanFeature(tier, PlanFeature.PRESET_TEMPLATES),
      feature: PlanFeature.PRESET_TEMPLATES,
    },
    {
      label: t('featurePrintPdf'),
      included: hasPlanFeature(tier, PlanFeature.PRINT_PDF_REPORT),
      feature: PlanFeature.PRINT_PDF_REPORT,
    },
    {
      label: t('featureExcelExport'),
      included: hasPlanFeature(tier, PlanFeature.EXCEL_2SHEET_EXPORT),
      feature: PlanFeature.EXCEL_2SHEET_EXPORT,
    },
    {
      label: t('featureCloneCampaign'),
      included: hasPlanFeature(tier, PlanFeature.CLONE_CAMPAIGN),
      feature: PlanFeature.CLONE_CAMPAIGN,
    },
    {
      label: t('featureMultiCampaign'),
      included: hasPlanFeature(tier, PlanFeature.MULTI_CAMPAIGN_REPORT),
      feature: PlanFeature.MULTI_CAMPAIGN_REPORT,
    },
    {
      label: t('featureSupport'),
      included: hasPlanFeature(tier, PlanFeature.SUPPORT_247),
      feature: PlanFeature.SUPPORT_247,
    },
    {
      label: t('featureAiCampaignBuilder'),
      included: hasPlanFeature(tier, PlanFeature.AI_CAMPAIGN_BUILDER),
      feature: PlanFeature.AI_CAMPAIGN_BUILDER,
    },
  ];
}
