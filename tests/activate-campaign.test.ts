import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_CONFIGS, type PlanConfig, type Subscription } from '../src/domain/entities';
import { CampaignStatus, SubscriptionPlanTier, SubscriptionStatus } from '../src/domain/enums';
import { BusinessRuleError, NotFoundError } from '../src/domain/errors';
import { formatActionError } from '../src/lib/action-error';
import {
  activateCampaignUseCase,
  type ActivateCampaignDeps,
} from '../src/application/use-cases/campaigns/activate-campaign';
import { resolveEffectiveSubscriptionPlan } from '../src/application/use-cases/auth/get-current-user';

const FIXED_NOW = Date.UTC(2026, 11, 24, 12, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;

function makePlanConfigs(): PlanConfig[] {
  return [
    { ...PLAN_CONFIGS[SubscriptionPlanTier.FREE], maxActiveCampaigns: 2 },
    { ...PLAN_CONFIGS[SubscriptionPlanTier.STARTER], maxActiveCampaigns: 5 },
    { ...PLAN_CONFIGS[SubscriptionPlanTier.PRO], maxActiveCampaigns: 15 },
  ];
}

function makeSub(overrides: Partial<Subscription>): Subscription {
  return {
    id: 'sub-1',
    userId: 'owner-1',
    plan: SubscriptionPlanTier.PRO,
    status: SubscriptionStatus.ACTIVE,
    startedAt: new Date(FIXED_NOW - 30 * DAY_MS),
    expiresAt: new Date(FIXED_NOW + 30 * DAY_MS),
    createdAt: new Date(FIXED_NOW - 30 * DAY_MS),
    updatedAt: new Date(FIXED_NOW - 30 * DAY_MS),
    ...overrides,
  };
}

function createMockDeps(overrides: Partial<ActivateCampaignDeps> = {}) {
  const calls: string[] = [];
  const deps: ActivateCampaignDeps = {
    requireManager: async (campaignId) => {
      calls.push(`requireManager:${campaignId}`);
    },
    getCampaignForActivation: async (campaignId) => {
      calls.push(`getCampaign:${campaignId}`);
      return {
        id: campaignId,
        createdBy: 'owner-1',
        status: CampaignStatus.DRAFT,
      };
    },
    countActiveCampaigns: async (ownerId) => {
      calls.push(`countActive:${ownerId}`);
      return 0;
    },
    getUserSubscription: async (ownerId) => {
      calls.push(`getSub:${ownerId}`);
      return null;
    },
    getPlanConfigs: async () => {
      calls.push('getPlans');
      return makePlanConfigs();
    },
    validateReadiness: async (campaignId) => {
      calls.push(`validateReadiness:${campaignId}`);
      return { canActivate: true, errors: [] };
    },
    activateCampaignStatus: async (campaignId) => {
      calls.push(`activate:${campaignId}`);
    },
    nowMs: () => FIXED_NOW,
    ...overrides,
  };
  return { deps, calls };
}

test('activateCampaignUseCase blocks DRAFT -> ACTIVE when FREE owner reached maxActiveCampaigns', async () => {
  const { deps, calls } = createMockDeps({
    countActiveCampaigns: async (ownerId) => {
      calls.push(`countActive:${ownerId}`);
      return 2;
    },
    getUserSubscription: async () => null,
  });

  let caught: unknown;
  try {
    await activateCampaignUseCase('camp-1', deps);
  } catch (err) {
    caught = err;
  }

  assert.ok(caught instanceof BusinessRuleError);
  assert.equal((caught as BusinessRuleError & { code?: string }).code, 'ERR_QUOTA_EXCEEDED');
  assert.equal(formatActionError(caught).errorCode, 'ERR_QUOTA_EXCEEDED');
  assert.ok(!calls.includes('validateReadiness:camp-1'));
  assert.ok(!calls.includes('activate:camp-1'));
});

test('activateCampaignUseCase blocks expired PRO owner at 2 active campaigns (downgraded to FREE)', async () => {
  const { deps, calls } = createMockDeps({
    countActiveCampaigns: async () => 2,
    getUserSubscription: async () =>
      makeSub({
        plan: SubscriptionPlanTier.PRO,
        status: SubscriptionStatus.ACTIVE,
        expiresAt: new Date(FIXED_NOW - 1000),
      }),
  });

  await assert.rejects(
    () => activateCampaignUseCase('camp-2', deps),
    (err: unknown) =>
      err instanceof BusinessRuleError &&
      (err as BusinessRuleError & { code?: string }).code === 'ERR_QUOTA_EXCEEDED'
  );
  assert.ok(!calls.includes('activate:camp-2'));
});

test('activateCampaignUseCase blocks EXPIRED STARTER owner with null expiresAt at 2 active campaigns', async () => {
  const { deps, calls } = createMockDeps({
    countActiveCampaigns: async () => 2,
    getUserSubscription: async () =>
      makeSub({
        plan: SubscriptionPlanTier.STARTER,
        status: SubscriptionStatus.EXPIRED,
        expiresAt: null,
      }),
  });

  await assert.rejects(
    () => activateCampaignUseCase('camp-3', deps),
    (err: unknown) =>
      err instanceof BusinessRuleError &&
      (err as BusinessRuleError & { code?: string }).code === 'ERR_QUOTA_EXCEEDED'
  );
  assert.ok(!calls.includes('activate:camp-3'));
});

test('activateCampaignUseCase allows already-ACTIVE campaign re-run even at or above quota', async () => {
  const { deps, calls } = createMockDeps({
    getCampaignForActivation: async (campaignId) => ({
      id: campaignId,
      createdBy: 'owner-1',
      status: CampaignStatus.ACTIVE,
    }),
    countActiveCampaigns: async () => {
      throw new Error('should not query quota for already-ACTIVE campaign');
    },
  });

  await activateCampaignUseCase('camp-active', deps);

  assert.ok(calls.includes('validateReadiness:camp-active'));
  assert.ok(calls.includes('activate:camp-active'));
});

test('activateCampaignUseCase allows DRAFT -> ACTIVE when owner is within quota', async () => {
  const { deps, calls } = createMockDeps({
    countActiveCampaigns: async (ownerId) => {
      calls.push(`countActive:${ownerId}`);
      return 2;
    },
    getUserSubscription: async (ownerId) => {
      calls.push(`getSub:${ownerId}`);
      return makeSub({
        plan: SubscriptionPlanTier.PRO,
        status: SubscriptionStatus.ACTIVE,
        expiresAt: new Date(FIXED_NOW + 10 * DAY_MS),
      });
    },
  });

  await activateCampaignUseCase('camp-ok', deps);

  assert.deepEqual(calls, [
    'requireManager:camp-ok',
    'getCampaign:camp-ok',
    'getSub:owner-1',
    'countActive:owner-1',
    'getPlans',
    'validateReadiness:camp-ok',
    'activate:camp-ok',
  ]);
});

test('activateCampaignUseCase rejects when readiness fails and skips status update', async () => {
  const { deps, calls } = createMockDeps({
    countActiveCampaigns: async () => 0,
    validateReadiness: async () => ({
      canActivate: false,
      errors: ['Thiếu checklist'],
    }),
  });

  await assert.rejects(
    () => activateCampaignUseCase('camp-not-ready', deps),
    (err: unknown) =>
      err instanceof BusinessRuleError &&
      err.code === undefined &&
      err.message.includes('Thiếu checklist')
  );
  assert.ok(!calls.includes('activate:camp-not-ready'));
});

test('activateCampaignUseCase throws NotFoundError when campaign does not exist', async () => {
  const { deps, calls } = createMockDeps({
    getCampaignForActivation: async () => null,
  });

  await assert.rejects(
    () => activateCampaignUseCase('camp-missing', deps),
    (err: unknown) => err instanceof NotFoundError
  );
  assert.ok(!calls.includes('validateReadiness:camp-missing'));
  assert.ok(!calls.includes('activate:camp-missing'));
});

test('resolveEffectiveSubscriptionPlan handles missing, active, and expired subscriptions', () => {
  assert.equal(resolveEffectiveSubscriptionPlan(null, FIXED_NOW), SubscriptionPlanTier.FREE);
  assert.equal(
    resolveEffectiveSubscriptionPlan(
      {
        plan: SubscriptionPlanTier.PRO,
        status: SubscriptionStatus.ACTIVE,
        expires_at: new Date(FIXED_NOW + DAY_MS).toISOString(),
      },
      FIXED_NOW
    ),
    SubscriptionPlanTier.PRO
  );
  assert.equal(
    resolveEffectiveSubscriptionPlan(
      {
        plan: SubscriptionPlanTier.PRO,
        status: SubscriptionStatus.ACTIVE,
        expires_at: new Date(FIXED_NOW - 1000).toISOString(),
      },
      FIXED_NOW
    ),
    SubscriptionPlanTier.FREE
  );
  assert.equal(
    resolveEffectiveSubscriptionPlan(
      {
        plan: SubscriptionPlanTier.STARTER,
        status: SubscriptionStatus.EXPIRED,
        expires_at: null,
      },
      FIXED_NOW
    ),
    SubscriptionPlanTier.FREE
  );
  assert.equal(
    resolveEffectiveSubscriptionPlan(
      {
        plan: SubscriptionPlanTier.PRO,
        status: SubscriptionStatus.ACTIVE,
        expires_at: null,
      },
      FIXED_NOW
    ),
    SubscriptionPlanTier.PRO
  );
});
