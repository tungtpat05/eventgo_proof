import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { SupabaseSubscriptionRepository } from '@/infrastructure/repositories/supabase-subscription-repository';
import { SupabaseTransactionRepository } from '@/infrastructure/repositories/supabase-transaction-repository';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';
import { CampaignStatus, SubscriptionPlanTier, SubscriptionStatus } from '@/domain/enums';
import { PLAN_CONFIGS, type PlanConfig, type Subscription, type Transaction } from '@/domain/entities';

const subRepo = new SupabaseSubscriptionRepository();
const txnRepo = new SupabaseTransactionRepository();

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

export interface BillingPageData {
  summary: UserSubscriptionSummary;
  planConfigs: PlanConfig[];
  transactions: Transaction[];
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function computeUserSubscriptionSummary(
  sub: Subscription | null,
  activeCampaignCount: number,
  planConfigs: PlanConfig[],
  nowMs: number = Date.now()
): UserSubscriptionSummary {
  let daysRemaining: number | null = null;
  let isExpiringSoon = false;
  let isExpired = sub?.status === SubscriptionStatus.EXPIRED;

  if (sub?.expiresAt) {
    const diffMs = sub.expiresAt.getTime() - nowMs;
    daysRemaining = Math.max(0, Math.ceil(diffMs / MS_PER_DAY));
    isExpired = isExpired || diffMs <= 0;
    isExpiringSoon = !isExpired && daysRemaining <= 3 && daysRemaining > 0;
  }

  const effectiveTier = !sub || isExpired ? SubscriptionPlanTier.FREE : sub.plan;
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

async function countActiveCampaigns(userId: string): Promise<number> {
  const supabase = await createServerSupabaseClient();
  const { count, error } = await supabase
    .from('campaigns')
    .select('*', { count: 'exact', head: true })
    .eq('created_by', userId)
    .eq('status', CampaignStatus.ACTIVE);

  if (error) {
    throw new Error(`Không thể tải số chiến dịch đang hoạt động: ${error.message}`);
  }

  return count ?? 0;
}

export async function buildUserSubscriptionSummary(
  userId: string
): Promise<UserSubscriptionSummary> {
  const [sub, activeCampaignCount, planConfigs] = await Promise.all([
    subRepo.getByUserId(userId),
    countActiveCampaigns(userId),
    subRepo.getPlanConfigs(),
  ]);

  return computeUserSubscriptionSummary(sub, activeCampaignCount, planConfigs);
}

export async function fetchBillingPageData(): Promise<BillingPageData | null> {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    return null;
  }

  const userId = session.user.id;
  const [sub, activeCampaignCount, planConfigs, transactions] = await Promise.all([
    subRepo.getByUserId(userId),
    countActiveCampaigns(userId),
    subRepo.getPlanConfigs(),
    txnRepo.getByUserIdSummaries(userId),
  ]);

  return {
    summary: computeUserSubscriptionSummary(sub, activeCampaignCount, planConfigs),
    planConfigs,
    transactions,
  };
}
