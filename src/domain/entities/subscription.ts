import { SubscriptionPlanTier, SubscriptionStatus } from '../enums';

export enum PlanFeature {
  PRESET_TEMPLATES = 'PRESET_TEMPLATES',
  PRINT_PDF_REPORT = 'PRINT_PDF_REPORT',
  EXCEL_2SHEET_EXPORT = 'EXCEL_2SHEET_EXPORT',
  CLONE_CAMPAIGN = 'CLONE_CAMPAIGN',
  MULTI_CAMPAIGN_REPORT = 'MULTI_CAMPAIGN_REPORT',
  SUPPORT_247 = 'SUPPORT_247',
  AI_CAMPAIGN_BUILDER = 'AI_CAMPAIGN_BUILDER',
}

export const PLAN_CAPABILITIES: Record<SubscriptionPlanTier, Record<PlanFeature, boolean>> = {
  [SubscriptionPlanTier.FREE]: {
    [PlanFeature.PRESET_TEMPLATES]: true,
    [PlanFeature.PRINT_PDF_REPORT]: true,
    [PlanFeature.EXCEL_2SHEET_EXPORT]: false,
    [PlanFeature.CLONE_CAMPAIGN]: false,
    [PlanFeature.MULTI_CAMPAIGN_REPORT]: false,
    [PlanFeature.SUPPORT_247]: false,
    [PlanFeature.AI_CAMPAIGN_BUILDER]: false,
  },
  [SubscriptionPlanTier.STARTER]: {
    [PlanFeature.PRESET_TEMPLATES]: true,
    [PlanFeature.PRINT_PDF_REPORT]: true,
    [PlanFeature.EXCEL_2SHEET_EXPORT]: true,
    [PlanFeature.CLONE_CAMPAIGN]: true,
    [PlanFeature.MULTI_CAMPAIGN_REPORT]: false,
    [PlanFeature.SUPPORT_247]: false,
    [PlanFeature.AI_CAMPAIGN_BUILDER]: false,
  },
  [SubscriptionPlanTier.PRO]: {
    [PlanFeature.PRESET_TEMPLATES]: true,
    [PlanFeature.PRINT_PDF_REPORT]: true,
    [PlanFeature.EXCEL_2SHEET_EXPORT]: true,
    [PlanFeature.CLONE_CAMPAIGN]: true,
    [PlanFeature.MULTI_CAMPAIGN_REPORT]: true,
    [PlanFeature.SUPPORT_247]: true,
    [PlanFeature.AI_CAMPAIGN_BUILDER]: true,
  },
};

export function hasPlanFeature(tier: SubscriptionPlanTier, feature: PlanFeature): boolean {
  return PLAN_CAPABILITIES[tier]?.[feature] ?? false;
}

export interface Subscription {
  id: string;
  userId: string;
  plan: SubscriptionPlanTier;
  status: SubscriptionStatus;
  startedAt: Date;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PlanConfig {
  tier: SubscriptionPlanTier;
  name: string;
  priceMonthlyVnd: number;
  maxActiveCampaigns: number;
  maxBooths: number | null; // null = unlimited
  maxParticipants: number | null; // null = unlimited
  description: string;
  features: string[];
  isPopular: boolean;
  isActive: boolean;
}

export const PLAN_CONFIGS: Record<SubscriptionPlanTier, PlanConfig> = {
  [SubscriptionPlanTier.FREE]: {
    tier: SubscriptionPlanTier.FREE,
    name: 'Gói Free',
    priceMonthlyVnd: 0,
    maxActiveCampaigns: 2,
    maxBooths: null,
    maxParticipants: null,
    description: 'Cá nhân hoặc chạy thử nghiệm 1-2 chiến dịch song song',
    features: [
      '2 Chiến dịch hoạt động cùng lúc',
      'Mẫu checklist dựng sẵn',
      'Biên bản nghiệm thu A4 kèm ảnh (PDF)',
    ],
    isPopular: false,
    isActive: true,
  },
  [SubscriptionPlanTier.STARTER]: {
    tier: SubscriptionPlanTier.STARTER,
    name: 'Gói Starter',
    priceMonthlyVnd: 2000,
    maxActiveCampaigns: 5,
    maxBooths: null,
    maxParticipants: null,
    description: 'Dành cho Agency sự kiện vừa & nhỏ chạy đồng thời',
    features: [
      '5 Chiến dịch hoạt động cùng lúc',
      'Xuất Excel đối soát chi tiết (.xlsx)',
      'Nhân bản chiến dịch',
      'Cộng dồn thời gian khi thanh toán sớm',
    ],
    isPopular: true,
    isActive: true,
  },
  [SubscriptionPlanTier.PRO]: {
    tier: SubscriptionPlanTier.PRO,
    name: 'Gói Pro',
    priceMonthlyVnd: 5000,
    maxActiveCampaigns: 20,
    maxBooths: null,
    maxParticipants: null,
    description: 'Agency chuyên nghiệp & Nhãn hàng chạy quy mô lớn',
    features: [
      '20 Chiến dịch hoạt động cùng lúc',
      'Báo cáo tổng hợp đa chiến dịch',
      'Hỗ trợ kỹ thuật 24/7',
      'Tạo nhanh chiến dịch từ Brief (AI)',
    ],
    isPopular: false,
    isActive: true,
  },
};

