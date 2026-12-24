import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import {
  computeUserSubscriptionSummary,
  type UserSubscriptionSummary,
} from '@/application/use-cases/subscriptions/subscription-summary';
import { SupabaseSubscriptionRepository } from '@/infrastructure/repositories/supabase-subscription-repository';
import { SupabaseTransactionRepository } from '@/infrastructure/repositories/supabase-transaction-repository';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';
import { CampaignStatus } from '@/domain/enums';
import type { PlanConfig, Transaction } from '@/domain/entities';

export { computeUserSubscriptionSummary };
export type { UserSubscriptionSummary };

const subRepo = new SupabaseSubscriptionRepository();
const txnRepo = new SupabaseTransactionRepository();

export interface BillingPageData {
  summary: UserSubscriptionSummary;
  planConfigs: PlanConfig[];
  transactions: Transaction[];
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
