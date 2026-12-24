import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CampaignStatus, SubscriptionPlanTier, SubscriptionStatus } from '../src/domain/enums';
import {
  hasSupabaseAuthCookie,
  verifyClaimsWithTimeout,
} from '../src/infrastructure/supabase/auth-helpers';
import {
  buildQuotaWave2Result,
  computeSubscriptionQuota,
} from '../src/application/use-cases/campaigns/get-campaign-wizard-data';
import {
  buildInviteRetryHref,
  resolveInviteViewState,
} from '../src/features/auth/utils/invite-state';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('LocationSubmitPage fetches campaign and supervisor member in parallel after location, then batch-loads booth checklists', () => {
  const content = readProjectFile('src/app/(dashboard)/locations/[id]/submit/page.tsx');
  assert.ok(
    content.includes('location = await getLocationDetailsUseCase(id)'),
    'LocationSubmitPage must fetch location first'
  );
  assert.ok(
    content.includes('Promise.all(['),
    'LocationSubmitPage must parallelize campaign and campaign_members fetches'
  );
  assert.ok(
    content.includes('getCampaignDetailsUseCase(location.campaignId)') &&
      content.includes("from('campaign_members')"),
    'LocationSubmitPage must fetch campaign and supervisor membership in parallel'
  );
  assert.ok(
    content.includes('findByBooths('),
    'LocationSubmitPage must batch-load booth checklists via findByBooths'
  );
  const catchIdx = content.indexOf('} catch {');
  const roleGuardIdx = content.indexOf('campaign.currentUserRole !== CampaignRole.SUPERVISOR');
  assert.ok(
    catchIdx !== -1 && roleGuardIdx > catchIdx,
    'LocationSubmitPage must place Supervisor notFound() guard outside try/catch'
  );
});

test('SupervisionDetailPage and ApprovalDetailPage parallelize campaign details and member lookup', () => {
  for (const [rel, expectedRole] of [
    ['src/app/(dashboard)/campaigns/supervision/[id]/page.tsx', 'SUPERVISOR'],
    ['src/app/(dashboard)/campaigns/approvals/[id]/page.tsx', 'APPROVER'],
  ] as const) {
    const content = readProjectFile(rel);
    const firstPromiseAllMatch = content.match(/Promise\.all\(\[[\s\S]*?\]\)/);
    assert.ok(firstPromiseAllMatch, `${rel} must use Promise.all`);
    assert.ok(
      firstPromiseAllMatch[0].includes('getCampaignDetailsUseCase(id)') &&
        firstPromiseAllMatch[0].includes("from('campaign_members')"),
      `${rel} must run getCampaignDetailsUseCase(id) and campaign_members lookup in the same Promise.all`
    );
    const catchIdx = content.indexOf('} catch {');
    const roleGuardIdx = content.indexOf(`member.role !== '${expectedRole}'`);
    assert.ok(
      catchIdx !== -1 && roleGuardIdx > catchIdx,
      `${rel} must check member role and call notFound() outside try/catch`
    );
  }
});

test('getCampaignWizardDataUseCase parallelizes waves 1-3 and reuses shared pagination helpers', () => {
  const content = readProjectFile(
    'src/application/use-cases/campaigns/get-campaign-wizard-data.ts'
  );

  // Shared pagination helpers reused
  assert.ok(
    content.includes('@/infrastructure/supabase/pagination'),
    'Must import chunkArray and fetchAllChunkRows from shared pagination helper'
  );
  assert.ok(
    content.includes('chunkArray(') && content.includes('fetchAllChunkRows'),
    'Must use chunkArray and fetchAllChunkRows instead of unpaginated/unchunked .in() queries'
  );

  // Wave 1
  assert.ok(
    /Promise\.all\(\[\s*requireCampaignManager\(campaignId\),\s*getCampaignDetailsUseCase\(campaignId\)/.test(
      content
    ),
    'Wave 1 must run requireCampaignManager and getCampaignDetailsUseCase in Promise.all'
  );

  // Wave 2 includes locations!inner join on booths and parallel independent queries
  assert.ok(
    content.includes('locations!inner(campaign_id)'),
    'Wave 2 must fetch booths via locations!inner(campaign_id) in parallel with locations'
  );
  const waveMatches = content.match(/await Promise\.all\(\[/g) || [];
  assert.ok(
    waveMatches.length >= 3,
    `Expected at least 3 Promise.all waves in getCampaignWizardDataUseCase, found ${waveMatches.length}`
  );
  assert.ok(
    content.includes("from('campaign_invites')") &&
      content.includes("from('checklist_templates')") &&
      content.includes('validateCampaignActivationUseCase(campaignId)') &&
      content.includes('subRepo.getByUserId(ownerId)'),
    'Wave 2 must batch invites, templates, readiness validation, and subscription lookup'
  );
  assert.ok(
    content.includes('subRepo.getPlanConfigByTier(planTier)'),
    'Wave 3 must fetch planConfig by resolved planTier'
  );
});

test('InviteAcceptancePage handles recoverable auth/campaign errors and skips auth without cookie', () => {
  const content = readProjectFile('src/app/auth/invite/page.tsx');
  assert.ok(
    content.includes('@/infrastructure/supabase/auth-helpers'),
    'InviteAcceptancePage must import auth helpers'
  );
  assert.ok(
    content.includes('hasSupabaseAuthCookie'),
    'InviteAcceptancePage must guard auth call with hasSupabaseAuthCookie'
  );
  assert.ok(
    content.includes('verifyClaimsWithTimeout'),
    'InviteAcceptancePage must use verifyClaimsWithTimeout'
  );
  assert.ok(
    !content.includes('supabase.auth.getUser()'),
    'InviteAcceptancePage must not call supabase.auth.getUser() unconditionally'
  );
  const promiseAllMatch = content.match(/Promise\.all\(\[[\s\S]*?\]\)/);
  assert.ok(promiseAllMatch, 'InviteAcceptancePage must use Promise.all');
  assert.ok(
    promiseAllMatch[0].includes("from('campaigns')") &&
      promiseAllMatch[0].includes('verifyClaimsWithTimeout'),
    'InviteAcceptancePage must run campaigns lookup and verifyClaimsWithTimeout in the same Promise.all'
  );
  assert.ok(
    content.includes('resolveInviteViewState') &&
      content.includes("viewState === 'recoverable_error'") &&
      content.includes('campaignResult.error'),
    'InviteAcceptancePage must check recoverable auth/campaign errors before rendering unauthenticated state'
  );
  assert.ok(
    content.includes('buildInviteRetryHref') && content.includes("getTranslations('errors')"),
    'InviteAcceptancePage must render a localized retry card preserving invite query params'
  );
});

test('getCampaignWizardDataUseCase uses buildQuotaWave2Result and checks profileResults errors', () => {
  const content = readProjectFile(
    'src/application/use-cases/campaigns/get-campaign-wizard-data.ts'
  );
  assert.ok(
    content.includes('buildQuotaWave2Result('),
    'Wave 2 quota fetch must delegate to buildQuotaWave2Result so activeCountRes.error is checked'
  );
  assert.ok(
    /for \(const res of profileResults\)[\s\S]*?if \(res\.error\)\s+throw new Error\(`Lỗi tải thông tin thành viên:/.test(
      content
    ),
    'Wave 3 must check profileResults errors explicitly'
  );
});

test('buildQuotaWave2Result marks failed when activeCount query errors or returns null count', () => {
  assert.deepEqual(
    buildQuotaWave2Result(
      { plan: SubscriptionPlanTier.PRO },
      { count: null, error: { message: 'timeout' } }
    ),
    {
      planTier: SubscriptionPlanTier.PRO,
      activeCount: 0,
      failed: true,
    }
  );

  assert.deepEqual(
    buildQuotaWave2Result(null, { count: null, error: null }),
    {
      planTier: SubscriptionPlanTier.FREE,
      activeCount: 0,
      failed: true,
    }
  );

  assert.deepEqual(
    buildQuotaWave2Result(null, { count: 0, error: null }),
    {
      planTier: SubscriptionPlanTier.FREE,
      activeCount: 0,
      failed: false,
    }
  );
});

test('buildQuotaWave2Result downgrades expired PRO/STARTER subscriptions to FREE while preserving active ones', () => {
  const nowMs = Date.parse('2026-12-10T00:00:00.000Z');

  assert.deepEqual(
    buildQuotaWave2Result(
      {
        plan: SubscriptionPlanTier.PRO,
        status: SubscriptionStatus.EXPIRED,
        expiresAt: new Date('2026-12-20T00:00:00.000Z'),
      },
      { count: 1, error: null },
      nowMs
    ),
    {
      planTier: SubscriptionPlanTier.FREE,
      activeCount: 1,
      failed: false,
    }
  );

  assert.deepEqual(
    buildQuotaWave2Result(
      {
        plan: SubscriptionPlanTier.STARTER,
        status: SubscriptionStatus.ACTIVE,
        expiresAt: new Date('2026-12-09T23:59:59.000Z'),
      },
      { count: 2, error: null },
      nowMs
    ),
    {
      planTier: SubscriptionPlanTier.FREE,
      activeCount: 2,
      failed: false,
    }
  );

  assert.deepEqual(
    buildQuotaWave2Result(
      {
        plan: SubscriptionPlanTier.PRO,
        status: SubscriptionStatus.ACTIVE,
        expiresAt: new Date('2026-12-20T00:00:00.000Z'),
      },
      { count: 1, error: null },
      nowMs
    ),
    {
      planTier: SubscriptionPlanTier.PRO,
      activeCount: 1,
      failed: false,
    }
  );

  const expiredProQuota = computeSubscriptionQuota({
    campaignStatus: CampaignStatus.DRAFT,
    quotaWave2: buildQuotaWave2Result(
      {
        plan: SubscriptionPlanTier.PRO,
        status: SubscriptionStatus.EXPIRED,
        expiresAt: new Date('2026-12-01T00:00:00.000Z'),
      },
      { count: 2, error: null },
      nowMs
    ),
    planConfig: { name: 'Free', maxActiveCampaigns: 2 },
  });
  assert.deepEqual(expiredProQuota, {
    tier: SubscriptionPlanTier.FREE,
    planName: 'Free',
    maxActiveCampaigns: 2,
    activeCampaignCount: 2,
    remainingSlots: 0,
    isAtQuotaLimit: true,
  });
});

test('computeSubscriptionQuota returns undefined on missing/failed quota data and computes valid quotas accurately', () => {
  assert.equal(
    computeSubscriptionQuota({
      campaignStatus: CampaignStatus.DRAFT,
      quotaWave2: null,
      planConfig: null,
    }),
    undefined
  );

  assert.equal(
    computeSubscriptionQuota({
      campaignStatus: CampaignStatus.DRAFT,
      quotaWave2: { planTier: SubscriptionPlanTier.STARTER, activeCount: 0, failed: true },
      planConfig: { name: 'Starter', maxActiveCampaigns: 3 },
    }),
    undefined
  );

  assert.equal(
    computeSubscriptionQuota({
      campaignStatus: CampaignStatus.DRAFT,
      quotaWave2: { planTier: SubscriptionPlanTier.FREE, activeCount: 1, failed: false },
      planConfig: null,
    }),
    undefined
  );

  assert.deepEqual(
    computeSubscriptionQuota({
      campaignStatus: CampaignStatus.DRAFT,
      quotaWave2: { planTier: SubscriptionPlanTier.STARTER, activeCount: 5, failed: false },
      planConfig: { name: 'Starter', maxActiveCampaigns: 3 },
    }),
    {
      tier: SubscriptionPlanTier.STARTER,
      planName: 'Starter',
      maxActiveCampaigns: 3,
      activeCampaignCount: 5,
      remainingSlots: 0,
      isAtQuotaLimit: true,
    }
  );

  assert.deepEqual(
    computeSubscriptionQuota({
      campaignStatus: CampaignStatus.ACTIVE,
      quotaWave2: { planTier: SubscriptionPlanTier.STARTER, activeCount: 3, failed: false },
      planConfig: { name: 'Starter', maxActiveCampaigns: 3 },
    }),
    {
      tier: SubscriptionPlanTier.STARTER,
      planName: 'Starter',
      maxActiveCampaigns: 3,
      activeCampaignCount: 3,
      remainingSlots: 0,
      isAtQuotaLimit: false,
    }
  );
});

test('resolveInviteViewState distinguishes recoverable auth/campaign errors, mismatch, accept, and cookie-absent', () => {
  assert.equal(
    resolveInviteViewState({
      hasAuthCookie: true,
      claims: { userId: null, email: null, authFailedRecoverably: true },
      normalizedTargetEmail: 'invite@example.com',
    }),
    'recoverable_error'
  );

  assert.equal(
    resolveInviteViewState({
      hasAuthCookie: false,
      claims: null,
      normalizedTargetEmail: 'invite@example.com',
      hasCampaignLookupError: true,
    }),
    'recoverable_error'
  );

  assert.equal(
    resolveInviteViewState({
      hasAuthCookie: true,
      claims: { userId: 'u-1', email: 'other@example.com', authFailedRecoverably: false },
      normalizedTargetEmail: 'invite@example.com',
    }),
    'email_mismatch'
  );

  assert.equal(
    resolveInviteViewState({
      hasAuthCookie: true,
      claims: { userId: 'u-1', email: 'invite@example.com', authFailedRecoverably: false },
      normalizedTargetEmail: 'invite@example.com',
    }),
    'accept_invite'
  );

  assert.equal(
    resolveInviteViewState({
      hasAuthCookie: false,
      claims: null,
      normalizedTargetEmail: 'invite@example.com',
    }),
    'unauthenticated'
  );

  assert.equal(
    buildInviteRetryHref({
      email: 'invite@example.com',
      type: 'campaign',
      campaignId: 'camp-1',
      role: 'SUPERVISOR',
    }),
    '/auth/invite?email=invite%40example.com&type=campaign&campaignId=camp-1&role=SUPERVISOR'
  );
});

test('auth helpers skip unauthenticated invite checks and resolve claims via getClaims without calling getUser', async () => {
  assert.equal(hasSupabaseAuthCookie([{ name: 'NEXT_LOCALE' }]), false);
  assert.equal(hasSupabaseAuthCookie([{ name: 'sb-demo-auth-token.0' }]), true);

  let getUserCalled = false;
  const result = await verifyClaimsWithTimeout(
    {
      auth: {
        async getClaims() {
          return {
            data: {
              claims: {
                sub: 'user-123',
                email: 'Invite@Example.com',
                user_metadata: {},
              },
            },
            error: null,
          };
        },
        async getUser() {
          getUserCalled = true;
          return { data: { user: null }, error: null };
        },
      },
    },
    4000
  );

  assert.equal(getUserCalled, false);
  assert.equal(result.userId, 'user-123');
  assert.equal(result.email, 'Invite@Example.com');
  assert.equal(result.authFailedRecoverably, false);
});
