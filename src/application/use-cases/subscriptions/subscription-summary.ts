import { SubscriptionPlanTier, SubscriptionStatus } from '@/domain/enums';
import { PLAN_CONFIGS, type PlanConfig, type Subscription } from '@/domain/entities';

export interface UserSubscriptionSummary {
  subscription: Subscription | null;
  planConfig: PlanConfig;
  activeCampaignCount: number;
  remainingCampaignSlots: number;
  daysRemaining: number | null;
  isExpiringSoon: boolean;
  isExpired: boolean;
  canCreateCampaign: boolean;
}

export interface SubscriptionSnapshot {
  plan: SubscriptionPlanTier | string | null;
  status: SubscriptionStatus | string | null;
  expiresAt: Date | string | null;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function isSubscriptionExpired(
  sub: Pick<SubscriptionSnapshot, 'status' | 'expiresAt'> | null,
  nowMs: number = Date.now()
): boolean {
  if (!sub) return false;
  if (sub.status === SubscriptionStatus.EXPIRED) return true;
  if (!sub.expiresAt) return false;

  const expiresAtMs =
    sub.expiresAt instanceof Date ? sub.expiresAt.getTime() : new Date(sub.expiresAt).getTime();
  return expiresAtMs <= nowMs;
}

export function resolveEffectivePlanTier(
  sub: SubscriptionSnapshot | null,
  nowMs: number = Date.now()
): SubscriptionPlanTier {
  if (!sub?.plan || isSubscriptionExpired(sub, nowMs)) {
    return SubscriptionPlanTier.FREE;
  }

  return sub.plan as SubscriptionPlanTier;
}

export function computeUserSubscriptionSummary(
  sub: Subscription | null,
  activeCampaignCount: number,
  planConfigs: PlanConfig[],
  nowMs: number = Date.now()
): UserSubscriptionSummary {
  const isExpired = isSubscriptionExpired(sub, nowMs);
  let daysRemaining: number | null = null;
  let isExpiringSoon = false;

  if (sub?.expiresAt) {
    const diffMs = sub.expiresAt.getTime() - nowMs;
    daysRemaining = isExpired ? 0 : Math.max(0, Math.ceil(diffMs / MS_PER_DAY));
    isExpiringSoon = !isExpired && daysRemaining <= 3 && daysRemaining > 0;
  }

  const effectiveTier = resolveEffectivePlanTier(sub, nowMs);
  const planConfig =
    planConfigs.find((config) => config.tier === effectiveTier) ?? PLAN_CONFIGS[effectiveTier];
  const remainingCampaignSlots = Math.max(0, planConfig.maxActiveCampaigns - activeCampaignCount);

  // Soft-lock rule: Can only create/activate new campaign if active count < plan quota
  const canCreateCampaign = activeCampaignCount < planConfig.maxActiveCampaigns;

  return {
    subscription: sub,
    planConfig,
    activeCampaignCount,
    remainingCampaignSlots,
    daysRemaining,
    isExpiringSoon,
    isExpired,
    canCreateCampaign,
  };
}
