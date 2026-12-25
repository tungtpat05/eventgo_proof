import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Booth, Campaign } from '../src/domain/entities';
import { CampaignRole, CampaignStatus, SubmissionStatus } from '../src/domain/enums';
import { computeCampaignBoothStats } from '../src/application/use-cases/campaigns/compute-campaign-booth-stats';
import {
  buildManagedCampaignsWithProgress,
  collectDraftBoothIds,
} from '../src/application/use-cases/campaigns/get-managed-campaigns-with-progress';

function makeBooth(id: string, overrides: Partial<Booth> = {}): Booth {
  return {
    id,
    locationId: 'loc-1',
    name: `Booth ${id}`,
    supervisorMemberId: null,
    isSupervisorPending: false,
    approverMemberId: null,
    isApproverPending: false,
    createdAt: new Date('2026-11-01T00:00:00.000Z'),
    updatedAt: new Date('2026-11-01T00:00:00.000Z'),
    ...overrides,
  };
}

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

test('ReportsPage delegates to getManagedCampaignsUseCase and loadSingleCampaignReportData without N+1 booth enrichment', () => {
  const pageContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/(dashboard)/reports/page.tsx'),
    'utf8'
  );
  assert.ok(pageContent.includes('getManagedCampaignsUseCase'), 'ReportsPage must scope to managed campaigns');
  assert.ok(pageContent.includes('loadSingleCampaignReportData'), 'ReportsPage must delegate data loading to loadSingleCampaignReportData');

  const loaderContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/application/use-cases/reports/get-single-campaign-report.ts'),
    'utf8'
  );
  assert.ok(!loaderContent.includes('getLocationsUseCase'), 'loadSingleCampaignReportData should query locations directly without redundant booth enrichment');
  assert.ok(loaderContent.includes('locations!inner(campaign_id)'), 'loadSingleCampaignReportData should fetch booths via locations inner join in parallel with locations');
  assert.ok(loaderContent.includes('Promise.all(['), 'loadSingleCampaignReportData must execute independent queries in Promise.all');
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

test('computeCampaignBoothStats forces missingStaffCount to 0 for non-managers', () => {
  const booths = [
    makeBooth('b-1'),
    makeBooth('b-2', { supervisorMemberId: 'mem-1' }),
    makeBooth('b-3', { approverMemberId: 'mem-2' }),
  ];
  const submissions = [
    { status: SubmissionStatus.APPROVED },
    { status: SubmissionStatus.SUBMITTED },
    { status: SubmissionStatus.NEEDS_REVISION },
  ];

  const stats = computeCampaignBoothStats(booths, submissions, false);

  assert.deepEqual(stats, {
    totalBooths: 3,
    submittedCount: 3,
    approvedCount: 1,
    pendingReviewsCount: 1,
    missingStaffCount: 0,
  });
});

test('computeCampaignBoothStats counts pending-invite booths as staffed for managers', () => {
  const booths = [
    makeBooth('b-active-both', { supervisorMemberId: 'mem-s1', approverMemberId: 'mem-a1' }),
    makeBooth('b-pending-both', { isSupervisorPending: true, isApproverPending: true }),
    makeBooth('b-mixed', { supervisorMemberId: 'mem-s1', isApproverPending: true }),
    makeBooth('b-missing-app', { isSupervisorPending: true }),
    makeBooth('b-missing-sup', { approverMemberId: 'mem-a1' }),
  ];
  const submissions = [
    { status: SubmissionStatus.APPROVED },
    { status: SubmissionStatus.APPROVED },
    { status: SubmissionStatus.SUBMITTED },
    { status: SubmissionStatus.DRAFT },
  ];

  const stats = computeCampaignBoothStats(booths, submissions, true);

  assert.deepEqual(stats, {
    totalBooths: 5,
    submittedCount: 4,
    approvedCount: 2,
    pendingReviewsCount: 1,
    missingStaffCount: 2,
  });
});

test('CampaignWorkspace gates missing-staff banner and allOnTrack check on isManager', () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/campaigns/components/workspace/campaign-workspace.tsx'),
    'utf8'
  );
  assert.ok(
    content.includes('isManager && stats.missingStaffCount > 0'),
    'Missing-staff banner must only render for managers'
  );
  assert.ok(
    content.includes('(!isManager || stats.missingStaffCount === 0)'),
    'allOnTrack condition must ignore missingStaffCount for non-managers'
  );
});

test('shared pagination helper is reused across booth repo, reports, campaign detail, and managed campaigns', () => {
  const helperPath = path.resolve(process.cwd(), 'src/infrastructure/supabase/pagination.ts');
  assert.ok(fs.existsSync(helperPath), 'Shared pagination helper must exist');

  for (const relPath of [
    'src/infrastructure/repositories/supabase-booth-repository.ts',
    'src/application/use-cases/reports/get-single-campaign-report.ts',
    'src/app/(dashboard)/campaigns/[id]/page.tsx',
    'src/application/use-cases/campaigns/get-managed-campaigns-with-progress.ts',
  ]) {
    const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.ok(
      content.includes('@/infrastructure/supabase/pagination'),
      `${relPath} must import shared pagination helper`
    );
    assert.ok(
      !content.includes('function fetchAllRows') && !content.includes('function fetchAllChunkRows'),
      `${relPath} must not duplicate fetchAllRows/fetchAllChunkRows`
    );
  }
});
