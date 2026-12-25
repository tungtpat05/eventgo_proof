import { test } from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env';
import {
  PLAN_CAPABILITIES,
  PlanFeature,
  hasPlanFeature,
} from '../src/domain/entities';
import { SubscriptionPlanTier, SubscriptionStatus } from '../src/domain/enums';
import { BusinessRuleError } from '../src/domain/errors';
import {
  assertPlanFeature,
  resolveEffectivePlanTiersMap,
} from '../src/application/use-cases/subscriptions/plan-entitlement';

const DAY_MS = 24 * 60 * 60 * 1000;
const FIXED_NOW = Date.UTC(2026, 11, 25, 8, 0, 0);

test('hasPlanFeature and PLAN_CAPABILITIES match the Part 1 tier matrix', () => {
  const allFeatures = Object.values(PlanFeature);
  assert.equal(allFeatures.length, 7);

  // FREE: only PRESET_TEMPLATES and PRINT_PDF_REPORT
  assert.equal(hasPlanFeature(SubscriptionPlanTier.FREE, PlanFeature.PRESET_TEMPLATES), true);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.FREE, PlanFeature.PRINT_PDF_REPORT), true);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.FREE, PlanFeature.EXCEL_2SHEET_EXPORT), false);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.FREE, PlanFeature.CLONE_CAMPAIGN), false);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.FREE, PlanFeature.MULTI_CAMPAIGN_REPORT), false);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.FREE, PlanFeature.SUPPORT_247), false);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.FREE, PlanFeature.AI_CAMPAIGN_BUILDER), false);

  // STARTER: FREE + EXCEL_2SHEET_EXPORT + CLONE_CAMPAIGN
  assert.equal(hasPlanFeature(SubscriptionPlanTier.STARTER, PlanFeature.PRESET_TEMPLATES), true);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.STARTER, PlanFeature.PRINT_PDF_REPORT), true);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.STARTER, PlanFeature.EXCEL_2SHEET_EXPORT), true);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.STARTER, PlanFeature.CLONE_CAMPAIGN), true);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.STARTER, PlanFeature.MULTI_CAMPAIGN_REPORT), false);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.STARTER, PlanFeature.SUPPORT_247), false);
  assert.equal(hasPlanFeature(SubscriptionPlanTier.STARTER, PlanFeature.AI_CAMPAIGN_BUILDER), false);

  // PRO: all 7 features
  for (const feature of allFeatures) {
    assert.equal(hasPlanFeature(SubscriptionPlanTier.PRO, feature), true);
    assert.equal(PLAN_CAPABILITIES[SubscriptionPlanTier.PRO][feature], true);
  }
  assert.equal(hasPlanFeature(SubscriptionPlanTier.PRO, PlanFeature.AI_CAMPAIGN_BUILDER), true);
});

test('assertPlanFeature throws BusinessRuleError with ERR_PLAN_UPGRADE_REQUIRED when blocked and passes when allowed', () => {
  assert.doesNotThrow(() => {
    assertPlanFeature(SubscriptionPlanTier.FREE, PlanFeature.PRESET_TEMPLATES);
    assertPlanFeature(SubscriptionPlanTier.FREE, PlanFeature.PRINT_PDF_REPORT);
    assertPlanFeature(SubscriptionPlanTier.STARTER, PlanFeature.EXCEL_2SHEET_EXPORT);
    assertPlanFeature(SubscriptionPlanTier.STARTER, PlanFeature.CLONE_CAMPAIGN);
    assertPlanFeature(SubscriptionPlanTier.PRO, PlanFeature.MULTI_CAMPAIGN_REPORT);
    assertPlanFeature(SubscriptionPlanTier.PRO, PlanFeature.SUPPORT_247);
    assertPlanFeature(SubscriptionPlanTier.PRO, PlanFeature.AI_CAMPAIGN_BUILDER);
  });

  assert.throws(
    () => assertPlanFeature(SubscriptionPlanTier.FREE, PlanFeature.EXCEL_2SHEET_EXPORT),
    (err: unknown) => {
      assert.ok(err instanceof BusinessRuleError);
      assert.equal(err.code, 'ERR_PLAN_UPGRADE_REQUIRED');
      assert.ok(err.message.length > 0);
      return true;
    }
  );

  for (const blockedTier of [SubscriptionPlanTier.FREE, SubscriptionPlanTier.STARTER]) {
    assert.throws(
      () => assertPlanFeature(blockedTier, PlanFeature.AI_CAMPAIGN_BUILDER),
      (err: unknown) => {
        assert.ok(err instanceof BusinessRuleError);
        assert.equal(err.code, 'ERR_PLAN_UPGRADE_REQUIRED');
        assert.ok(err.message.length > 0);
        return true;
      }
    );
  }

  assert.throws(
    () =>
      assertPlanFeature(
        SubscriptionPlanTier.STARTER,
        PlanFeature.MULTI_CAMPAIGN_REPORT,
        'Yêu cầu gói Pro'
      ),
    (err: unknown) => {
      assert.ok(err instanceof BusinessRuleError);
      assert.equal(err.code, 'ERR_PLAN_UPGRADE_REQUIRED');
      assert.equal(err.message, 'Yêu cầu gói Pro');
      return true;
    }
  );
});

test('resolveEffectivePlanTiersMap resolves active, missing, expired, boundary, CANCELED, PAST_DUE, and duplicate owners', () => {
  const rows = [
    {
      user_id: 'owner-active-pro',
      plan: SubscriptionPlanTier.PRO,
      status: SubscriptionStatus.ACTIVE,
      expires_at: new Date(FIXED_NOW + 5 * DAY_MS).toISOString(),
    },
    {
      user_id: 'owner-expired-status',
      plan: SubscriptionPlanTier.PRO,
      status: SubscriptionStatus.EXPIRED,
      expires_at: new Date(FIXED_NOW + 5 * DAY_MS).toISOString(),
    },
    {
      user_id: 'owner-expired-time',
      plan: SubscriptionPlanTier.STARTER,
      status: SubscriptionStatus.ACTIVE,
      expires_at: new Date(FIXED_NOW - 1000).toISOString(),
    },
    {
      user_id: 'owner-exact-expiry',
      plan: SubscriptionPlanTier.PRO,
      status: SubscriptionStatus.ACTIVE,
      expires_at: new Date(FIXED_NOW).toISOString(),
    },
    {
      user_id: 'owner-canceled-valid',
      plan: SubscriptionPlanTier.STARTER,
      status: SubscriptionStatus.CANCELED,
      expires_at: new Date(FIXED_NOW + 2 * DAY_MS).toISOString(),
    },
    {
      user_id: 'owner-past-due-valid',
      plan: SubscriptionPlanTier.PRO,
      status: SubscriptionStatus.PAST_DUE,
      expires_at: new Date(FIXED_NOW + 1 * DAY_MS).toISOString(),
    },
    {
      user_id: 'owner-canceled-expired',
      plan: SubscriptionPlanTier.PRO,
      status: SubscriptionStatus.CANCELED,
      expires_at: new Date(FIXED_NOW - 60_000).toISOString(),
    },
    {
      user_id: 'owner-unrequested',
      plan: SubscriptionPlanTier.PRO,
      status: SubscriptionStatus.ACTIVE,
      expires_at: null,
    },
  ];

  const requestedOwnerIds = [
    'owner-active-pro',
    'owner-active-pro',
    'owner-missing',
    'owner-expired-status',
    'owner-expired-time',
    'owner-exact-expiry',
    'owner-canceled-valid',
    'owner-past-due-valid',
    'owner-canceled-expired',
  ];

  const result = resolveEffectivePlanTiersMap(rows, requestedOwnerIds, FIXED_NOW);

  assert.equal(result.size, 8);
  assert.equal(result.get('owner-active-pro'), SubscriptionPlanTier.PRO);
  assert.equal(result.get('owner-missing'), SubscriptionPlanTier.FREE);
  assert.equal(result.get('owner-expired-status'), SubscriptionPlanTier.FREE);
  assert.equal(result.get('owner-expired-time'), SubscriptionPlanTier.FREE);
  assert.equal(result.get('owner-exact-expiry'), SubscriptionPlanTier.FREE);
  assert.equal(result.get('owner-canceled-valid'), SubscriptionPlanTier.STARTER);
  assert.equal(result.get('owner-past-due-valid'), SubscriptionPlanTier.PRO);
  assert.equal(result.get('owner-canceled-expired'), SubscriptionPlanTier.FREE);
  assert.equal(result.has('owner-unrequested'), false);

  const emptyResult = resolveEffectivePlanTiersMap(rows, [], FIXED_NOW);
  assert.equal(emptyResult.size, 0);
});

test('env.GEMINI_API_KEY and env.GEMINI_MODEL read server env safely, remain optional, and block client access', () => {
  const prevApiKey = process.env.GEMINI_API_KEY;
  const prevModel = process.env.GEMINI_MODEL;
  const globalWithWindow = globalThis as { window?: unknown };
  const hadWindow = 'window' in globalWithWindow;
  const prevWindow = globalWithWindow.window;

  try {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;

    assert.equal(env.validateServerEnv(), true);
    assert.equal(env.GEMINI_API_KEY, '');
    assert.equal(env.GEMINI_MODEL, 'gemini-3.5-flash-lite');

    process.env.GEMINI_API_KEY = 'ai-test-key';
    process.env.GEMINI_MODEL = 'gemini-3.8-flash';
    assert.equal(env.GEMINI_API_KEY, 'ai-test-key');
    assert.equal(env.GEMINI_MODEL, 'gemini-3.8-flash');

    globalWithWindow.window = {};
    assert.throws(() => env.GEMINI_API_KEY, /client bundle/i);
    assert.throws(() => env.GEMINI_MODEL, /client bundle/i);
  } finally {
    if (prevApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = prevApiKey;
    }
    if (prevModel === undefined) {
      delete process.env.GEMINI_MODEL;
    } else {
      process.env.GEMINI_MODEL = prevModel;
    }
    if (hadWindow) {
      globalWithWindow.window = prevWindow;
    } else {
      delete globalWithWindow.window;
    }
  }
});
