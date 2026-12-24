import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PLAN_CONFIGS, type PlanConfig, type Subscription } from '../src/domain/entities';
import { SubscriptionPlanTier, SubscriptionStatus } from '../src/domain/enums';
import { computeUserSubscriptionSummary } from '../src/features/subscriptions/queries/billing-queries';

const DAY_MS = 24 * 60 * 60 * 1000;
const FIXED_NOW = Date.UTC(2026, 11, 20, 12, 0, 0);

function makePlanConfigs(overrides?: Partial<Record<SubscriptionPlanTier, Partial<PlanConfig>>>): PlanConfig[] {
  return [
    { ...PLAN_CONFIGS[SubscriptionPlanTier.FREE], ...overrides?.[SubscriptionPlanTier.FREE] },
    { ...PLAN_CONFIGS[SubscriptionPlanTier.STARTER], ...overrides?.[SubscriptionPlanTier.STARTER] },
    { ...PLAN_CONFIGS[SubscriptionPlanTier.PRO], ...overrides?.[SubscriptionPlanTier.PRO] },
  ];
}

function makeSubscription(partial: Partial<Subscription>): Subscription {
  return {
    id: 'sub-1',
    userId: 'user-1',
    plan: SubscriptionPlanTier.STARTER,
    status: SubscriptionStatus.ACTIVE,
    startedAt: new Date(FIXED_NOW - 10 * DAY_MS),
    expiresAt: new Date(FIXED_NOW + 20 * DAY_MS),
    createdAt: new Date(FIXED_NOW - 10 * DAY_MS),
    updatedAt: new Date(FIXED_NOW - 10 * DAY_MS),
    ...partial,
  };
}

test('computeUserSubscriptionSummary defaults to FREE plan config when subscription is null', () => {
  const customFreeMax = 3;
  const planConfigs = makePlanConfigs({
    [SubscriptionPlanTier.FREE]: { maxActiveCampaigns: customFreeMax },
  });

  const summary = computeUserSubscriptionSummary(null, 1, planConfigs, FIXED_NOW);

  assert.equal(summary.subscription, null);
  assert.equal(summary.planConfig.tier, SubscriptionPlanTier.FREE);
  assert.equal(summary.planConfig.maxActiveCampaigns, customFreeMax);
  assert.equal(summary.activeCampaignCount, 1);
  assert.equal(summary.remainingCampaignSlots, 2);
  assert.equal(summary.daysRemaining, null);
  assert.equal(summary.isExpiringSoon, false);
  assert.equal(summary.isExpired, false);
  assert.equal(summary.canCreateCampaign, true);
});

test('computeUserSubscriptionSummary marks subscription expiring soon when 1..3 days remain', () => {
  const sub = makeSubscription({
    plan: SubscriptionPlanTier.PRO,
    expiresAt: new Date(FIXED_NOW + 2.5 * DAY_MS),
  });
  const planConfigs = makePlanConfigs();

  const summary = computeUserSubscriptionSummary(sub, 4, planConfigs, FIXED_NOW);

  assert.equal(summary.planConfig.tier, SubscriptionPlanTier.PRO);
  assert.equal(summary.daysRemaining, 3);
  assert.equal(summary.isExpiringSoon, true);
  assert.equal(summary.isExpired, false);
  assert.equal(summary.remainingCampaignSlots, PLAN_CONFIGS[SubscriptionPlanTier.PRO].maxActiveCampaigns - 4);
  assert.equal(summary.canCreateCampaign, true);
});

test('computeUserSubscriptionSummary marks subscription active and not expiring soon when > 3 days remain', () => {
  const sub = makeSubscription({
    plan: SubscriptionPlanTier.STARTER,
    expiresAt: new Date(FIXED_NOW + 10 * DAY_MS),
  });
  const planConfigs = makePlanConfigs();

  const summary = computeUserSubscriptionSummary(sub, 2, planConfigs, FIXED_NOW);

  assert.equal(summary.daysRemaining, 10);
  assert.equal(summary.isExpiringSoon, false);
  assert.equal(summary.isExpired, false);
  assert.equal(summary.canCreateCampaign, true);
});

test('computeUserSubscriptionSummary marks expired subscription and clamps remaining slots to 0', () => {
  const sub = makeSubscription({
    plan: SubscriptionPlanTier.FREE,
    status: SubscriptionStatus.EXPIRED,
    expiresAt: new Date(FIXED_NOW - 1000),
  });
  const planConfigs = makePlanConfigs({
    [SubscriptionPlanTier.FREE]: { maxActiveCampaigns: 2 },
  });

  const summary = computeUserSubscriptionSummary(sub, 5, planConfigs, FIXED_NOW);

  assert.equal(summary.daysRemaining, 0);
  assert.equal(summary.isExpiringSoon, false);
  assert.equal(summary.isExpired, true);
  assert.equal(summary.remainingCampaignSlots, 0);
  assert.equal(summary.canCreateCampaign, false);
});

test('computeUserSubscriptionSummary downgrades expired PRO plan to FREE limits', () => {
  const sub = makeSubscription({
    plan: SubscriptionPlanTier.PRO,
    status: SubscriptionStatus.ACTIVE,
    expiresAt: new Date(FIXED_NOW - 1000),
  });
  const planConfigs = makePlanConfigs({
    [SubscriptionPlanTier.FREE]: { maxActiveCampaigns: 2 },
    [SubscriptionPlanTier.PRO]: { maxActiveCampaigns: 15 },
  });

  const summary = computeUserSubscriptionSummary(sub, 2, planConfigs, FIXED_NOW);

  assert.equal(summary.isExpired, true);
  assert.equal(summary.isExpiringSoon, false);
  assert.equal(summary.daysRemaining, 0);
  assert.equal(summary.planConfig.tier, SubscriptionPlanTier.FREE);
  assert.equal(summary.planConfig.maxActiveCampaigns, 2);
  assert.equal(summary.remainingCampaignSlots, 0);
  assert.equal(summary.canCreateCampaign, false);
});

test('computeUserSubscriptionSummary downgrades EXPIRED STARTER plan with null expiresAt to FREE limits', () => {
  const sub = makeSubscription({
    plan: SubscriptionPlanTier.STARTER,
    status: SubscriptionStatus.EXPIRED,
    expiresAt: null,
  });
  const planConfigs = makePlanConfigs({
    [SubscriptionPlanTier.FREE]: { maxActiveCampaigns: 2 },
    [SubscriptionPlanTier.STARTER]: { maxActiveCampaigns: 5 },
  });

  const summary = computeUserSubscriptionSummary(sub, 2, planConfigs, FIXED_NOW);

  assert.equal(summary.isExpired, true);
  assert.equal(summary.isExpiringSoon, false);
  assert.equal(summary.daysRemaining, null);
  assert.equal(summary.planConfig.tier, SubscriptionPlanTier.FREE);
  assert.equal(summary.remainingCampaignSlots, 0);
  assert.equal(summary.canCreateCampaign, false);
});

test('computeUserSubscriptionSummary sets daysRemaining to 0 when status is EXPIRED even with future expiresAt', () => {
  const sub = makeSubscription({
    plan: SubscriptionPlanTier.PRO,
    status: SubscriptionStatus.EXPIRED,
    expiresAt: new Date(FIXED_NOW + 5 * DAY_MS),
  });
  const planConfigs = makePlanConfigs({
    [SubscriptionPlanTier.FREE]: { maxActiveCampaigns: 2 },
    [SubscriptionPlanTier.PRO]: { maxActiveCampaigns: 15 },
  });

  const summary = computeUserSubscriptionSummary(sub, 2, planConfigs, FIXED_NOW);

  assert.equal(summary.isExpired, true);
  assert.equal(summary.isExpiringSoon, false);
  assert.equal(summary.daysRemaining, 0);
  assert.equal(summary.planConfig.tier, SubscriptionPlanTier.FREE);
  assert.equal(summary.remainingCampaignSlots, 0);
  assert.equal(summary.canCreateCampaign, false);
});

test('computeUserSubscriptionSummary keeps active PRO plan with null expiresAt', () => {
  const sub = makeSubscription({
    plan: SubscriptionPlanTier.PRO,
    status: SubscriptionStatus.ACTIVE,
    expiresAt: null,
  });
  const planConfigs = makePlanConfigs({
    [SubscriptionPlanTier.FREE]: { maxActiveCampaigns: 2 },
    [SubscriptionPlanTier.PRO]: { maxActiveCampaigns: 15 },
  });

  const summary = computeUserSubscriptionSummary(sub, 2, planConfigs, FIXED_NOW);

  assert.equal(summary.isExpired, false);
  assert.equal(summary.daysRemaining, null);
  assert.equal(summary.planConfig.tier, SubscriptionPlanTier.PRO);
  assert.equal(summary.remainingCampaignSlots, 13);
  assert.equal(summary.canCreateCampaign, true);
});

test('computeUserSubscriptionSummary falls back to PLAN_CONFIGS when tier is absent from fetched list', () => {
  const sub = makeSubscription({
    plan: SubscriptionPlanTier.PRO,
    expiresAt: new Date(FIXED_NOW + 5 * DAY_MS),
  });
  const onlyFree = [PLAN_CONFIGS[SubscriptionPlanTier.FREE]];

  const summary = computeUserSubscriptionSummary(sub, 0, onlyFree, FIXED_NOW);

  assert.deepEqual(summary.planConfig, PLAN_CONFIGS[SubscriptionPlanTier.PRO]);
  assert.equal(summary.remainingCampaignSlots, PLAN_CONFIGS[SubscriptionPlanTier.PRO].maxActiveCampaigns);
});

test('billing-queries, subscription-actions, and billing-view satisfy SSR parallel boundary contracts', () => {
  const queriesContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/subscriptions/queries/billing-queries.ts'),
    'utf8'
  );
  assert.ok(!queriesContent.includes("'use server'"), 'billing-queries.ts must not use "use server"');
  assert.ok(queriesContent.includes('export async function buildUserSubscriptionSummary'));
  assert.ok(queriesContent.includes('export async function fetchBillingPageData'));
  assert.ok(queriesContent.includes('getByUserIdSummaries'), 'fetchBillingPageData must use slim transaction summaries');
  assert.ok(!queriesContent.includes('getPlanConfigByTier'), 'must avoid sequential getPlanConfigByTier RTT');

  const actionsContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/subscriptions/actions/subscription-actions.ts'),
    'utf8'
  );
  assert.ok(actionsContent.includes("'use server'"), 'subscription-actions.ts must keep "use server"');
  assert.ok(actionsContent.includes('buildUserSubscriptionSummary'), 'getUserSubscriptionSummaryAction must reuse buildUserSubscriptionSummary');
  assert.ok(actionsContent.includes('getByUserIdSummaries'), 'getUserTransactionsAction must use getByUserIdSummaries');
  assert.ok(actionsContent.includes('export type { UserSubscriptionSummary }'), 're-export UserSubscriptionSummary as type only');

  const viewContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/subscriptions/components/billing-view.tsx'),
    'utf8'
  );
  assert.ok(viewContent.includes("'use client'"), 'billing-view.tsx must be a client component');
  assert.ok(viewContent.includes('import type'), 'billing-view.tsx must import types via import type');
  assert.ok(!viewContent.includes('getUserSubscriptionSummaryAction'), 'billing-view.tsx must not fetch summary on mount');
  assert.ok(!viewContent.includes('getSubscriptionPlanConfigsAction'), 'billing-view.tsx must not fetch configs on mount');
  assert.ok(!viewContent.includes('getUserTransactionsAction'), 'billing-view.tsx must not fetch transactions on mount');
  assert.ok(!viewContent.includes('Loader2'), 'billing-view.tsx must not render initial Loader2 spinner');
  assert.ok(viewContent.includes('router.refresh()'), 'billing-view.tsx must refresh via router.refresh()');
  assert.ok(!viewContent.includes('loadData'), 'billing-view.tsx must not double-fetch with loadData()');
});
