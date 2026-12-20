import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CampaignStatus, SubscriptionPlanTier } from '../src/domain/enums';
import {
  hasSupabaseAuthCookie,
  verifyClaimsWithTimeout,
} from '../src/infrastructure/supabase/auth-helpers';
import { computeSubscriptionQuota } from '../src/application/use-cases/campaigns/get-campaign-wizard-data';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('LocationSubmitPage fetches campaign and checklistItems in parallel after location', () => {
  const content = readProjectFile('src/app/(dashboard)/locations/[id]/submit/page.tsx');
  assert.ok(
    content.includes('location = await getLocationDetailsUseCase(id)'),
    'LocationSubmitPage must fetch location first'
  );
  assert.ok(
    content.includes('Promise.all(['),
    'LocationSubmitPage must parallelize campaign and checklist fetches'
  );
  assert.ok(
    content.includes('getCampaignDetailsUseCase(location.campaignId)') &&
      content.includes('getChecklistItemsUseCase(location.campaignId)'),
    'LocationSubmitPage must fetch campaign and checklist items in parallel'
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

test('InviteAcceptancePage skips auth without cookie and parallelizes campaign lookup with verifyClaimsWithTimeout', () => {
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
});

test('computeSubscriptionQuota preserves default fallback, clamps remainingSlots, and exempts ACTIVE campaigns', () => {
  assert.deepEqual(
    computeSubscriptionQuota({
      campaignStatus: CampaignStatus.DRAFT,
      quotaWave2: null,
      planConfig: null,
    }),
    {
      tier: SubscriptionPlanTier.FREE,
      planName: 'Free',
      maxActiveCampaigns: 2,
      activeCampaignCount: 0,
      remainingSlots: 2,
      isAtQuotaLimit: false,
    }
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
