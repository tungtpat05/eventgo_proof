import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Campaign } from '../src/domain/entities';
import { CampaignRole, CampaignStatus } from '../src/domain/enums';
import {
  buildManagedCampaignsWithProgress,
  collectDraftBoothIds,
} from '../src/application/use-cases/campaigns/get-managed-campaigns-with-progress';

function makeCampaign(overrides: Partial<Campaign>): Campaign {
  return {
    id: 'camp-1',
    title: 'Summer Activation',
    brandName: 'EventGo',
    description: null,
    companyName: 'EventGo Co',
    startDate: new Date('2026-12-01T00:00:00.000Z'),
    endDate: new Date('2026-12-31T00:00:00.000Z'),
    status: CampaignStatus.DRAFT,
    wizardStep: 1,
    createdBy: 'user-1',
    currentUserRole: CampaignRole.MANAGER,
    createdAt: new Date('2026-11-01T00:00:00.000Z'),
    updatedAt: new Date('2026-11-01T00:00:00.000Z'),
    ...overrides,
  };
}

test('DashboardPage fetches campaigns and pendingReviews in Promise.all', () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/(dashboard)/dashboard/page.tsx'),
    'utf8'
  );
  assert.ok(content.includes('Promise.all(['), 'DashboardPage must parallelize getCampaignsUseCase and findPendingReviews');
});

test('ReportsPage does not invoke N+1 booth enrichment just to count locations/checklists', () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/(dashboard)/reports/page.tsx'),
    'utf8'
  );
  assert.ok(!content.includes('getLocationsUseCase'), 'ReportsPage should query locations directly without redundant booth enrichment');
  assert.ok(content.includes('locations!inner(campaign_id)'), 'ReportsPage should fetch booths via locations inner join in parallel with locations');
  assert.ok(content.includes('Promise.all(['), 'ReportsPage must execute independent queries in Promise.all');
});

test('CampaignDetailPage reuses locations.booths instead of re-querying booths and assignment tables', () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/(dashboard)/campaigns/[id]/page.tsx'),
    'utf8'
  );
  assert.ok(!content.includes("from('booth_supervisor_assignments')"), 'Should reuse booths from locationRepo.findByCampaign');
  assert.ok(!content.includes("from('booth_approver_assignments')"), 'Should reuse booths from locationRepo.findByCampaign');
  assert.ok(!content.includes("from('booths')"), 'Should reuse booths from locationRepo.findByCampaign');
  assert.ok(content.includes('locations.flatMap'), 'Should flatten booths from locations');
  assert.ok(!content.includes('head: true'), 'Should use a single submissions status query instead of 3 head count queries');
});

test('SupabaseLocationRepository.findByCampaign runs locations and booths queries in parallel', () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), 'src/infrastructure/repositories/supabase-location-repository.ts'),
    'utf8'
  );
  const methodMatch = content.match(/async findByCampaign\([\s\S]*?\n  \}/);
  assert.ok(methodMatch, 'findByCampaign method must exist');
  assert.ok(methodMatch[0].includes('Promise.all(['), 'findByCampaign must parallelize locations and boothRepo.findByCampaign');
  assert.ok(methodMatch[0].includes('boothRepo.findByCampaign(campaignId)'), 'findByCampaign must call boothRepo.findByCampaign');
});

test('getManagedCampaignsWithProgressUseCase parallelizes locations/booths and scopes detail queries to DRAFT booths', () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), 'src/application/use-cases/campaigns/get-managed-campaigns-with-progress.ts'),
    'utf8'
  );
  assert.ok(content.includes('locations!inner(campaign_id)'), 'Should fetch booths with locations!inner(campaign_id)');
  assert.ok(content.includes('draftBoothIds'), 'Should only query checklist and assignment tables for draftBoothIds');
  assert.ok(content.includes('Promise.all(['), 'Should parallelize locations and booths queries');
});

test('collectDraftBoothIds returns only booth IDs belonging to DRAFT campaigns', () => {
  const campaigns = [
    makeCampaign({ id: 'camp-draft', status: CampaignStatus.DRAFT }),
    makeCampaign({ id: 'camp-active', status: CampaignStatus.ACTIVE }),
    makeCampaign({ id: 'camp-done', status: CampaignStatus.COMPLETED }),
  ];
  const locations = [
    { id: 'loc-d1', campaign_id: 'camp-draft' },
    { id: 'loc-a1', campaign_id: 'camp-active' },
    { id: 'loc-c1', campaign_id: 'camp-done' },
  ];
  const booths = [
    { id: 'b-d1', location_id: 'loc-d1' },
    { id: 'b-d2', location_id: 'loc-d1' },
    { id: 'b-a1', location_id: 'loc-a1' },
    { id: 'b-c1', location_id: 'loc-c1' },
  ];

  assert.deepEqual(collectDraftBoothIds(campaigns, locations, booths), ['b-d1', 'b-d2']);
});

test('buildManagedCampaignsWithProgress computes ACTIVE/COMPLETED as 100% and DRAFT weighted progress accurately', () => {
  const campaigns = [
    makeCampaign({ id: 'camp-active', status: CampaignStatus.ACTIVE }),
    makeCampaign({ id: 'camp-draft-partial', status: CampaignStatus.DRAFT }),
    makeCampaign({ id: 'camp-draft-empty-loc', status: CampaignStatus.DRAFT, brandName: '' }),
  ];
  const locations = [
    { id: 'loc-a1', campaign_id: 'camp-active' },
    { id: 'loc-p1', campaign_id: 'camp-draft-partial' },
    { id: 'loc-e1', campaign_id: 'camp-draft-empty-loc' },
    { id: 'loc-e2', campaign_id: 'camp-draft-empty-loc' },
  ];
  const booths = [
    { id: 'b-a1', location_id: 'loc-a1' },
    { id: 'b-a2', location_id: 'loc-a1' },
    { id: 'b-p1', location_id: 'loc-p1' },
    { id: 'b-p2', location_id: 'loc-p1' },
    { id: 'b-e1', location_id: 'loc-e1' },
  ];

  const result = buildManagedCampaignsWithProgress({
    campaigns,
    locations,
    booths,
    checklistCountsByBooth: new Map([['b-p1', 3]]),
    supervisorAssignments: new Set(['b-p1', 'b-p2']),
    approverAssignments: new Set(['b-p1']),
  });

  // ACTIVE: 1 location, 2 booths, 100%
  assert.equal(result[0].locationCount, 1);
  assert.equal(result[0].boothCount, 2);
  assert.equal(result[0].setupProgress, 100);
  assert.equal(result[0].isFullyConfigured, true);

  // DRAFT partial: info 20 + structure 25 + checklist round(1/2 * 25 = 13) + staff round(1/2 * 30 = 15) = 73
  assert.equal(result[1].locationCount, 1);
  assert.equal(result[1].boothCount, 2);
  assert.equal(result[1].setupProgress, 73);
  assert.equal(result[1].isFullyConfigured, false);

  // DRAFT empty loc & missing brandName: info 0 + structure 10 + checklist 0 + staff 0 = 10
  assert.equal(result[2].locationCount, 2);
  assert.equal(result[2].boothCount, 1);
  assert.equal(result[2].setupProgress, 10);
  assert.equal(result[2].isFullyConfigured, false);
});
