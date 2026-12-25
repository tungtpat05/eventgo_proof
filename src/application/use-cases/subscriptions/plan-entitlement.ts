import { PlanFeature, hasPlanFeature } from '@/domain/entities';
import { SubscriptionPlanTier, SubscriptionStatus } from '@/domain/enums';
import { BusinessRuleError } from '@/domain/errors';
import { SupabaseSubscriptionRepository } from '@/infrastructure/repositories/supabase-subscription-repository';
import { BATCH_CHUNK_SIZE, chunkArray } from '@/infrastructure/supabase/pagination';
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/infrastructure/supabase/server';
import { resolveEffectivePlanTier } from './subscription-summary';

export type OwnerSubscriptionRow =
  | {
      user_id: string;
      plan: SubscriptionPlanTier | string | null;
      status: SubscriptionStatus | string | null;
      expires_at: Date | string | null;
    }
  | {
      userId: string;
      plan: SubscriptionPlanTier | string | null;
      status: SubscriptionStatus | string | null;
      expiresAt: Date | string | null;
    };

function deduplicateOwnerIds(ownerIds: string[]): string[] {
  return Array.from(new Set(ownerIds.filter((id): id is string => Boolean(id))));
}

async function getSubscriptionReadClient() {
  try {
    return createAdminSupabaseClient();
  } catch {
    return await createServerSupabaseClient();
  }
}

/**
 * Pure mapper converting subscription rows into an ownerId -> effective tier map.
 * Missing owners and expired subscriptions default to FREE; CANCELED/PAST_DUE keep
 * their tier until expiresAt <= nowMs.
 */
export function resolveEffectivePlanTiersMap(
  rows: OwnerSubscriptionRow[],
  requestedOwnerIds: string[],
  nowMs: number = Date.now()
): Map<string, SubscriptionPlanTier> {
  const uniqueOwnerIds = deduplicateOwnerIds(requestedOwnerIds);
  const result = new Map<string, SubscriptionPlanTier>();

  for (const ownerId of uniqueOwnerIds) {
    result.set(ownerId, SubscriptionPlanTier.FREE);
  }

  for (const row of rows) {
    const ownerId = 'user_id' in row ? row.user_id : row.userId;
    if (!result.has(ownerId)) continue;

    const expiresAt = 'expires_at' in row ? row.expires_at : row.expiresAt;
    const effectiveTier = resolveEffectivePlanTier(
      {
        plan: row.plan,
        status: row.status,
        expiresAt,
      },
      nowMs
    );

    result.set(ownerId, effectiveTier);
  }

  return result;
}

export async function getEffectiveUserPlanTierUseCase(
  userId: string,
  nowMs: number = Date.now()
): Promise<SubscriptionPlanTier> {
  if (!userId) {
    return SubscriptionPlanTier.FREE;
  }

  const repo = new SupabaseSubscriptionRepository();
  const sub = await repo.getByUserId(userId);
  return resolveEffectivePlanTier(sub, nowMs);
}

export async function getEffectivePlanTiersForOwnersUseCase(
  ownerIds: string[],
  nowMs: number = Date.now()
): Promise<Map<string, SubscriptionPlanTier>> {
  const uniqueOwnerIds = deduplicateOwnerIds(ownerIds);
  if (uniqueOwnerIds.length === 0) {
    return new Map();
  }

  const supabase = await getSubscriptionReadClient();
  const rows: OwnerSubscriptionRow[] = [];

  for (const chunk of chunkArray(uniqueOwnerIds, BATCH_CHUNK_SIZE)) {
    const { data, error } = await supabase
      .from('subscriptions')
      .select('user_id, plan, status, expires_at')
      .in('user_id', chunk);

    if (error) {
      throw new Error(error.message);
    }

    if (data) {
      rows.push(...data);
    }
  }

  return resolveEffectivePlanTiersMap(rows, uniqueOwnerIds, nowMs);
}

export function assertPlanFeature(
  tier: SubscriptionPlanTier,
  feature: PlanFeature,
  message?: string
): void {
  if (!hasPlanFeature(tier, feature)) {
    throw new BusinessRuleError(
      message || 'Gói hiện tại chưa hỗ trợ tính năng này.',
      'ERR_PLAN_UPGRADE_REQUIRED'
    );
  }
}
