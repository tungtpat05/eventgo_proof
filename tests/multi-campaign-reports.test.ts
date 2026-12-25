import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import {
  AppRouterContext,
  type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import * as XLSX from 'xlsx';
import type { Campaign } from '../src/domain/entities';
import {
  CampaignRole,
  CampaignStatus,
  SubmissionStatus,
  SubscriptionPlanTier,
} from '../src/domain/enums';
import { BusinessRuleError } from '../src/domain/errors';
import {
  buildMultiCampaignAggregateData,
  filterEligibleMultiCampaigns,
  getMultiCampaignReportWithDeps,
  type MultiCampaignReportDeps,
} from '../src/application/use-cases/reports/get-multi-campaign-report';
import {
  buildMultiCampaignExcelWorkbook,
  type MultiCampaignExcelLabels,
} from '../src/features/reports/lib/multi-campaign-export';
import {
  exportMultiCampaignExcelWithDeps,
  type ExportMultiCampaignExcelDeps,
} from '../src/features/reports/actions/report-actions';
import {
  MultiCampaignLockedView,
  MultiCampaignReportView,
  buildMultiCampaignExportInput,
  sanitizeEligibleCampaignIds,
} from '../src/features/reports/components/multi-campaign-report-view';
import { ReportView } from '../src/features/reports/components/report-view';

const now = new Date('2026-12-01T00:00:00.000Z');

function makeCampaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: 'camp-1',
    title: 'Winter Activation 2026',
    brandName: 'Brand Alpha',
    description: null,
    companyName: 'EventGo JSC',
    startDate: new Date('2026-12-01T00:00:00.000Z'),
    endDate: new Date('2026-12-31T00:00:00.000Z'),
    status: CampaignStatus.ACTIVE,
    wizardStep: 4,
    createdBy: 'owner-user-1',
    currentUserRole: CampaignRole.MANAGER,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

const TEST_MULTI_EXCEL_LABELS: MultiCampaignExcelLabels = {
  sheetCampaignSummary: 'Campaign_Summary',
  sheetLocationRollup: 'Location_Rollup',
  colSTT: 'No.',
  colCampaign: 'Campaign',
  colBrand: 'Brand',
  colCompany: 'Company',
  colStatus: 'Status',
  colStartDate: 'Start Date',
  colEndDate: 'End Date',
  colLocationCount: 'Locations',
  colBoothCount: 'Booths',
  colPassed: 'Passed Criteria',
  colCompliance: 'Compliance (%)',
  colLocation: 'Location',
  colCity: 'City',
  campaignStatusLabels: {
    [CampaignStatus.DRAFT]: 'Draft',
    [CampaignStatus.ACTIVE]: 'Active',
    [CampaignStatus.COMPLETED]: 'Completed',
    [CampaignStatus.ARCHIVED]: 'Archived',
  },
};

test('filterEligibleMultiCampaigns excludes DRAFT/ARCHIVED, missing currentUserRole, and non-MANAGER roles while keeping ACTIVE + COMPLETED MANAGER campaigns', () => {
  const missingRoleCampaign: Campaign = {
    ...makeCampaign({ id: 'camp-missing-role', status: CampaignStatus.ACTIVE }),
    currentUserRole: undefined as unknown as CampaignRole,
  };
  const campaigns: Campaign[] = [
    makeCampaign({ id: 'camp-active-own', status: CampaignStatus.ACTIVE, createdBy: 'user-1', currentUserRole: CampaignRole.MANAGER }),
    makeCampaign({ id: 'camp-completed-comanaged', status: CampaignStatus.COMPLETED, createdBy: 'other-owner', currentUserRole: CampaignRole.MANAGER }),
    makeCampaign({ id: 'camp-draft', status: CampaignStatus.DRAFT, currentUserRole: CampaignRole.MANAGER }),
    makeCampaign({ id: 'camp-archived', status: CampaignStatus.ARCHIVED, currentUserRole: CampaignRole.MANAGER }),
    makeCampaign({ id: 'camp-supervisor', status: CampaignStatus.ACTIVE, currentUserRole: CampaignRole.SUPERVISOR }),
    makeCampaign({ id: 'camp-approver', status: CampaignStatus.ACTIVE, currentUserRole: CampaignRole.APPROVER }),
    missingRoleCampaign,
  ];

  const eligible = filterEligibleMultiCampaigns(campaigns);
  assert.deepEqual(
    eligible.map((c) => c.id),
    ['camp-active-own', 'camp-completed-comanaged']
  );
});

test('filterEligibleMultiCampaigns applies brandName, status, dateFrom/dateTo overlap, and safe campaignIds intersection', () => {
  const campaigns: Campaign[] = [
    makeCampaign({
      id: 'c1',
      brandName: 'Brand Alpha',
      status: CampaignStatus.ACTIVE,
      startDate: new Date('2026-11-01T00:00:00.000Z'),
      endDate: new Date('2026-11-15T00:00:00.000Z'),
    }),
    makeCampaign({
      id: 'c2',
      brandName: 'Brand Beta',
      status: CampaignStatus.COMPLETED,
      startDate: new Date('2026-11-10T00:00:00.000Z'),
      endDate: new Date('2026-12-05T00:00:00.000Z'),
    }),
    makeCampaign({
      id: 'c3',
      brandName: 'Brand Alpha',
      status: CampaignStatus.COMPLETED,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      endDate: new Date('2026-12-20T00:00:00.000Z'),
    }),
    makeCampaign({
      id: 'c4-draft',
      brandName: 'Brand Alpha',
      status: CampaignStatus.DRAFT,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      endDate: new Date('2026-12-20T00:00:00.000Z'),
    }),
  ];

  const byBrand = filterEligibleMultiCampaigns(campaigns, { brandName: 'brand alpha' });
  assert.deepEqual(byBrand.map((c) => c.id), ['c1', 'c3']);

  const byStatus = filterEligibleMultiCampaigns(campaigns, { status: 'COMPLETED' });
  assert.deepEqual(byStatus.map((c) => c.id), ['c2', 'c3']);

  const byOverlap = filterEligibleMultiCampaigns(campaigns, {
    dateFrom: '2026-11-12',
    dateTo: '2026-12-02',
  });
  assert.deepEqual(byOverlap.map((c) => c.id), ['c1', 'c2', 'c3']);

  const byOverlapNarrow = filterEligibleMultiCampaigns(campaigns, {
    dateFrom: '2026-11-16',
    dateTo: '2026-11-30',
  });
  assert.deepEqual(byOverlapNarrow.map((c) => c.id), ['c2']);

  const byIds = filterEligibleMultiCampaigns(campaigns, {
    campaignIds: ['c1', 'c4-draft', 'unauthorized-id', 'c3'],
  });
  assert.deepEqual(byIds.map((c) => c.id), ['c1', 'c3']);
});

test('buildMultiCampaignAggregateData computes per-campaign, per-location, and overall KPI totals cleanly (0% when 0 checklists)', () => {
  const c1 = makeCampaign({ id: 'c1', title: 'Campaign One', brandName: 'Brand A' });
  const c2 = makeCampaign({ id: 'c2', title: 'Campaign Two', brandName: 'Brand B', status: CampaignStatus.COMPLETED });

  const result = buildMultiCampaignAggregateData({
    eligibleCampaigns: [c1, c2],
    selectedCampaigns: [c1, c2],
    locations: [
      { id: 'l1', campaignId: 'c1', name: 'Location Z', city: 'Hanoi' },
      { id: 'l2', campaignId: 'c1', name: 'Location A', city: 'HCMC' },
      { id: 'l3', campaignId: 'c2', name: 'Location Empty', city: 'Da Nang' },
    ],
    booths: [
      { id: 'b1', locationId: 'l1' },
      { id: 'b2', locationId: 'l1' },
      { id: 'b3', locationId: 'l2' },
    ],
    checklistItems: [
      { id: 'chk1', boothId: 'b1' },
      { id: 'chk2', boothId: 'b1' },
      { id: 'chk3', boothId: 'b2' },
      { id: 'chk4', boothId: 'b3' },
    ],
    submissions: [
      { id: 's1', boothId: 'b1', checklistItemId: 'chk1', status: SubmissionStatus.APPROVED },
      { id: 's2', boothId: 'b1', checklistItemId: 'chk2', status: SubmissionStatus.SUBMITTED },
      { id: 's3', boothId: 'b2', checklistItemId: 'chk3', status: SubmissionStatus.APPROVED },
      { id: 's4', boothId: 'b3', checklistItemId: 'chk4', status: SubmissionStatus.NEEDS_REVISION },
    ],
  });

  assert.deepEqual(result.availableBrands, ['Brand A', 'Brand B']);
  assert.deepEqual(result.selectedCampaignIds, ['c1', 'c2']);
  assert.deepEqual(result.summary, {
    totalCampaigns: 2,
    totalLocations: 3,
    totalBooths: 3,
    totalChecklists: 4,
    approvedChecklists: 2,
    compliancePercent: 50,
  });

  assert.equal(result.campaignRows.length, 2);
  assert.deepEqual(
    {
      locationCount: result.campaignRows[0].locationCount,
      boothCount: result.campaignRows[0].boothCount,
      totalChecklists: result.campaignRows[0].totalChecklists,
      approvedChecklists: result.campaignRows[0].approvedChecklists,
      compliancePercent: result.campaignRows[0].compliancePercent,
    },
    {
      locationCount: 2,
      boothCount: 3,
      totalChecklists: 4,
      approvedChecklists: 2,
      compliancePercent: 50,
    }
  );
  assert.deepEqual(
    {
      locationCount: result.campaignRows[1].locationCount,
      boothCount: result.campaignRows[1].boothCount,
      totalChecklists: result.campaignRows[1].totalChecklists,
      approvedChecklists: result.campaignRows[1].approvedChecklists,
      compliancePercent: result.campaignRows[1].compliancePercent,
    },
    {
      locationCount: 1,
      boothCount: 0,
      totalChecklists: 0,
      approvedChecklists: 0,
      compliancePercent: 0,
    }
  );

  // Location rows sorted deterministically by name within each campaign
  assert.deepEqual(
    result.locationRows.map((r) => `${r.campaignId}:${r.locationName}:${r.compliancePercent}`),
    ['c1:Location A:0', 'c1:Location Z:67', 'c2:Location Empty:0']
  );
});

test('getMultiCampaignReportWithDeps enforces PRO plan and queries only the 4 Mức A aggregate tables', async () => {
  const campaigns = [makeCampaign({ id: 'c1' })];
  const queriedTables: string[] = [];

  const freeDeps: MultiCampaignReportDeps = {
    getEffectiveUserPlanTier: async () => SubscriptionPlanTier.STARTER,
    fetchLocations: async () => {
      queriedTables.push('locations');
      return [];
    },
    fetchBooths: async () => {
      queriedTables.push('booths');
      return [];
    },
    fetchChecklistItems: async () => {
      queriedTables.push('checklist_items');
      return [];
    },
    fetchSubmissions: async () => {
      queriedTables.push('submissions');
      return [];
    },
  };

  await assert.rejects(
    () => getMultiCampaignReportWithDeps('user-1', campaigns, undefined, freeDeps),
    (err: unknown) =>
      err instanceof BusinessRuleError && err.code === 'ERR_PLAN_UPGRADE_REQUIRED'
  );
  assert.equal(queriedTables.length, 0);

  const proDeps: MultiCampaignReportDeps = {
    getEffectiveUserPlanTier: async () => SubscriptionPlanTier.PRO,
    fetchLocations: async (campaignIds) => {
      queriedTables.push('locations');
      assert.deepEqual(campaignIds, ['c1']);
      return [{ id: 'l1', campaignId: 'c1', name: 'Loc 1', city: 'HCMC' }];
    },
    fetchBooths: async (locationIds) => {
      queriedTables.push('booths');
      assert.deepEqual(locationIds, ['l1']);
      return [{ id: 'b1', locationId: 'l1' }];
    },
    fetchChecklistItems: async (boothIds) => {
      queriedTables.push('checklist_items');
      assert.deepEqual(boothIds, ['b1']);
      return [{ id: 'chk1', boothId: 'b1' }];
    },
    fetchSubmissions: async (boothIds) => {
      queriedTables.push('submissions');
      assert.deepEqual(boothIds, ['b1']);
      return [{ id: 's1', boothId: 'b1', checklistItemId: 'chk1', status: SubmissionStatus.APPROVED }];
    },
  };

  const report = await getMultiCampaignReportWithDeps('user-1', campaigns, undefined, proDeps);
  assert.deepEqual(queriedTables, ['locations', 'booths', 'checklist_items', 'submissions']);
  assert.equal(report.summary.compliancePercent, 100);
});

test('buildMultiCampaignExcelWorkbook creates 2 sheets matching campaignRows and locationRows with column widths', () => {
  const c1 = makeCampaign({ id: 'c1', title: 'Campaign One', brandName: 'Brand A' });
  const report = buildMultiCampaignAggregateData({
    eligibleCampaigns: [c1],
    selectedCampaigns: [c1],
    locations: [{ id: 'l1', campaignId: 'c1', name: 'Vincom Center', city: 'HCMC' }],
    booths: [{ id: 'b1', locationId: 'l1' }],
    checklistItems: [{ id: 'chk1', boothId: 'b1' }],
    submissions: [
      { id: 's1', boothId: 'b1', checklistItemId: 'chk1', status: SubmissionStatus.APPROVED },
    ],
  });

  const wb = buildMultiCampaignExcelWorkbook(report, TEST_MULTI_EXCEL_LABELS, XLSX, 'en');
  assert.deepEqual(wb.SheetNames, ['Campaign_Summary', 'Location_Rollup']);

  const sheet1 = wb.Sheets['Campaign_Summary'];
  const sheet2 = wb.Sheets['Location_Rollup'];
  assert.ok(Array.isArray(sheet1['!cols']) && sheet1['!cols'].length >= 10);
  assert.ok(Array.isArray(sheet2['!cols']) && sheet2['!cols'].length >= 8);

  const sheet1Json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet1);
  assert.equal(sheet1Json.length, 1);
  assert.equal(sheet1Json[0]['Campaign'], 'Campaign One');
  assert.equal(sheet1Json[0]['Brand'], 'Brand A');
  assert.equal(sheet1Json[0]['Status'], 'Active');
  assert.equal(sheet1Json[0]['Locations'], 1);
  assert.equal(sheet1Json[0]['Booths'], 1);
  assert.equal(sheet1Json[0]['Passed Criteria'], '1/1');
  assert.equal(sheet1Json[0]['Compliance (%)'], '100%');

  const sheet2Json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet2);
  assert.equal(sheet2Json.length, 1);
  assert.equal(sheet2Json[0]['Campaign'], 'Campaign One');
  assert.equal(sheet2Json[0]['Location'], 'Vincom Center');
  assert.equal(sheet2Json[0]['City'], 'HCMC');
  assert.equal(sheet2Json[0]['Passed Criteria'], '1/1');
  assert.equal(sheet2Json[0]['Compliance (%)'], '100%');
});

function createMultiExportDeps(
  overrides: Partial<ExportMultiCampaignExcelDeps> = {}
): {
  deps: ExportMultiCampaignExcelDeps;
  calls: string[];
} {
  const calls: string[] = [];
  const activeCamp = makeCampaign({ id: 'camp-active', status: CampaignStatus.ACTIVE });
  const completedCamp = makeCampaign({
    id: 'camp-completed',
    title: 'Summer Activation',
    brandName: 'Brand B',
    status: CampaignStatus.COMPLETED,
    createdBy: 'other-owner',
  });
  const draftCamp = makeCampaign({ id: 'camp-draft', status: CampaignStatus.DRAFT });

  const deps: ExportMultiCampaignExcelDeps = {
    getCurrentUserId: async () => {
      calls.push('getCurrentUserId');
      return 'user-1';
    },
    getEffectiveUserPlanTier: async (userId) => {
      calls.push(`getEffectiveUserPlanTier:${userId}`);
      return SubscriptionPlanTier.PRO;
    },
    getManagedCampaigns: async () => {
      calls.push('getManagedCampaigns');
      return [activeCamp, completedCamp, draftCamp];
    },
    loadMultiCampaignReport: async (userId, managed, filters) => {
      calls.push(`loadMultiCampaignReport:${userId}`);
      const eligible = filterEligibleMultiCampaigns(managed);
      const selected = filterEligibleMultiCampaigns(managed, filters);
      return buildMultiCampaignAggregateData({
        eligibleCampaigns: eligible,
        selectedCampaigns: selected,
        locations: [{ id: 'l1', campaignId: 'camp-active', name: 'AEON Mall', city: 'HCMC' }],
        booths: [{ id: 'b1', locationId: 'l1' }],
        checklistItems: [{ id: 'chk1', boothId: 'b1' }],
        submissions: [
          { id: 's1', boothId: 'b1', checklistItemId: 'chk1', status: SubmissionStatus.APPROVED },
        ],
      });
    },
    getMultiCampaignExcelLabels: async (locale) => {
      calls.push(`getMultiCampaignExcelLabels:${locale}`);
      return TEST_MULTI_EXCEL_LABELS;
    },
    ...overrides,
  };

  return { deps, calls };
}

test('exportMultiCampaignExcelWithDeps rejects unauthenticated callers with ERR_UNAUTHORIZED', async () => {
  let workbookBuilt = false;
  const { deps, calls } = createMultiExportDeps({
    getCurrentUserId: async () => null,
    buildWorkbook: () => {
      workbookBuilt = true;
      return XLSX.utils.book_new();
    },
  });

  const res = await exportMultiCampaignExcelWithDeps({}, 'en', deps);
  assert.equal(res.success, false);
  assert.equal(res.errorCode, 'ERR_UNAUTHORIZED');
  assert.equal(workbookBuilt, false);
  assert.equal(calls.some((c) => c.startsWith('loadMultiCampaignReport')), false);
});

test('exportMultiCampaignExcelWithDeps rejects FREE and STARTER users with ERR_PLAN_UPGRADE_REQUIRED (requiredPlan: PRO)', async () => {
  for (const tier of [SubscriptionPlanTier.FREE, SubscriptionPlanTier.STARTER]) {
    let workbookBuilt = false;
    const { deps, calls } = createMultiExportDeps({
      getEffectiveUserPlanTier: async () => tier,
      buildWorkbook: () => {
        workbookBuilt = true;
        return XLSX.utils.book_new();
      },
    });

    const res = await exportMultiCampaignExcelWithDeps({}, 'vi', deps);
    assert.equal(res.success, false);
    assert.equal(res.errorCode, 'ERR_PLAN_UPGRADE_REQUIRED');
    assert.equal(res.requiredPlan, SubscriptionPlanTier.PRO);
    assert.equal(workbookBuilt, false);
    assert.equal(calls.some((c) => c.startsWith('loadMultiCampaignReport')), false);
  }
});

test('exportMultiCampaignExcelWithDeps rejects requests containing unauthorized or DRAFT campaign IDs', async () => {
  const { deps: unauthDeps, calls: unauthCalls } = createMultiExportDeps();
  const unauthRes = await exportMultiCampaignExcelWithDeps(
    { campaignIds: ['camp-active', 'foreign-campaign-99'] },
    'en',
    unauthDeps
  );
  assert.equal(unauthRes.success, false);
  assert.equal(unauthRes.errorCode, 'ERR_FORBIDDEN');
  assert.equal(unauthCalls.some((c) => c.startsWith('loadMultiCampaignReport')), false);

  const { deps: draftDeps, calls: draftCalls } = createMultiExportDeps();
  const draftRes = await exportMultiCampaignExcelWithDeps(
    { campaignIds: ['camp-active', 'camp-draft'] },
    'en',
    draftDeps
  );
  assert.equal(draftRes.success, false);
  assert.equal(draftRes.errorCode, 'ERR_INVALID_INPUT');
  assert.equal(draftCalls.some((c) => c.startsWith('loadMultiCampaignReport')), false);
});

test('exportMultiCampaignExcelWithDeps rejects campaigns missing currentUserRole or with non-MANAGER role with ERR_FORBIDDEN', async () => {
  const missingRoleCamp: Campaign = {
    ...makeCampaign({ id: 'camp-missing-role', status: CampaignStatus.ACTIVE }),
    currentUserRole: undefined as unknown as CampaignRole,
  };
  const supervisorCamp = makeCampaign({
    id: 'camp-supervisor',
    status: CampaignStatus.ACTIVE,
    currentUserRole: CampaignRole.SUPERVISOR,
  });
  const approverCamp = makeCampaign({
    id: 'camp-approver',
    status: CampaignStatus.COMPLETED,
    currentUserRole: CampaignRole.APPROVER,
  });

  for (const targetId of ['camp-missing-role', 'camp-supervisor', 'camp-approver']) {
    const { deps, calls } = createMultiExportDeps({
      getManagedCampaigns: async () => [missingRoleCamp, supervisorCamp, approverCamp],
    });
    const res = await exportMultiCampaignExcelWithDeps(
      { campaignIds: [targetId] },
      'en',
      deps
    );
    assert.equal(res.success, false);
    assert.equal(res.errorCode, 'ERR_FORBIDDEN');
    assert.equal(calls.some((c) => c.startsWith('loadMultiCampaignReport')), false);
  }
});

test('exportMultiCampaignExcelWithDeps succeeds for PRO user over authorized ACTIVE + COMPLETED campaigns', async () => {
  const { deps } = createMultiExportDeps();
  const res = await exportMultiCampaignExcelWithDeps(
    { campaignIds: ['camp-active', 'camp-completed'] },
    'en',
    deps
  );

  assert.equal(res.success, true);
  assert.ok(res.fileName && res.fileName.endsWith('.xlsx'));
  assert.ok(res.base64 && res.base64.length > 0);

  const parsedWb = XLSX.read(res.base64, { type: 'base64' });
  assert.deepEqual(parsedWb.SheetNames, ['Campaign_Summary', 'Location_Rollup']);
  const summaryRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    parsedWb.Sheets['Campaign_Summary']
  );
  assert.equal(summaryRows.length, 2);
});

const viReportsMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/reports.json'), 'utf8')
);
const enReportsMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/reports.json'), 'utf8')
);
const viRolesMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/roles.json'), 'utf8')
);
const enRolesMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/roles.json'), 'utf8')
);
const viCommonMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/common.json'), 'utf8')
);
const enCommonMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/common.json'), 'utf8')
);

const mockRouter: AppRouterInstance = {
  back: () => {},
  forward: () => {},
  refresh: () => {},
  push: () => {},
  replace: () => {},
  prefetch: () => {},
  bfcacheId: 'test-bfcache',
};

function renderWithIntl(locale: 'vi' | 'en', element: React.ReactElement): string {
  const messages =
    locale === 'en'
      ? { reports: enReportsMessages, roles: enRolesMessages, common: enCommonMessages }
      : { reports: viReportsMessages, roles: viRolesMessages, common: viCommonMessages };

  const Provider = NextIntlClientProvider as unknown as React.ComponentType<{
    locale: string;
    timeZone: string;
    messages: typeof messages;
    children?: React.ReactNode;
  }>;

  return renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: mockRouter },
      React.createElement(Provider, { locale, timeZone: 'Asia/Ho_Chi_Minh', messages }, element)
    )
  );
}

test('MultiCampaignReportView renders 4 KPIs, filters, Campaign Comparison table, Location Rollup table, and print/export controls in vi & en without raw keys', () => {
  const c1 = makeCampaign({
    id: 'camp-alpha',
    title: 'Winter Activation 2026',
    brandName: 'Brand Alpha',
    status: CampaignStatus.ACTIVE,
  });
  const c2 = makeCampaign({
    id: 'camp-beta',
    title: 'Autumn Roadshow 2026',
    brandName: 'Brand Beta',
    status: CampaignStatus.COMPLETED,
  });

  const report = buildMultiCampaignAggregateData({
    eligibleCampaigns: [c1, c2],
    selectedCampaigns: [c1, c2],
    locations: [
      { id: 'loc-1', campaignId: 'camp-alpha', name: 'Vincom Dong Khoi', city: 'Ho Chi Minh' },
      { id: 'loc-2', campaignId: 'camp-beta', name: 'Lotte Center', city: 'Hanoi' },
    ],
    booths: [
      { id: 'b1', locationId: 'loc-1' },
      { id: 'b2', locationId: 'loc-1' },
      { id: 'b3', locationId: 'loc-2' },
    ],
    checklistItems: [
      { id: 'chk1', boothId: 'b1' },
      { id: 'chk2', boothId: 'b2' },
      { id: 'chk3', boothId: 'b3' },
      { id: 'chk4', boothId: 'b3' },
    ],
    submissions: [
      { id: 's1', boothId: 'b1', checklistItemId: 'chk1', status: SubmissionStatus.APPROVED },
      { id: 's2', boothId: 'b2', checklistItemId: 'chk2', status: SubmissionStatus.APPROVED },
      { id: 's3', boothId: 'b3', checklistItemId: 'chk3', status: SubmissionStatus.APPROVED },
      { id: 's4', boothId: 'b3', checklistItemId: 'chk4', status: SubmissionStatus.SUBMITTED },
    ],
  });

  for (const locale of ['vi', 'en'] as const) {
    const msgs = locale === 'en' ? enReportsMessages : viReportsMessages;
    const html = renderWithIntl(
      locale,
      React.createElement(MultiCampaignReportView, {
        report,
        initialFilters: {
          brand: 'ALL',
          status: 'ALL',
          from: '2026-12-01',
          to: '2026-12-31',
          campaignIds: [],
        },
        canAccessMultiCampaign: true,
        singleCampaignId: 'camp-alpha',
      })
    );

    // Mode switcher visible
    assert.ok(html.includes(msgs.modeSwitcher.singleTab));
    assert.ok(html.includes(msgs.modeSwitcher.multiTab));
    assert.ok(html.includes(msgs.modeSwitcher.proBadge));

    // Filter controls (SelectMenu + date inputs + campaign checkboxes, no native <select>)
    assert.ok(!html.includes('<select'), 'Must use SelectMenu instead of native <select>');
    assert.ok(html.includes('type="date"'), 'Must render date range inputs');
    assert.ok(html.includes(msgs.multi.filterBrandLabel));
    assert.ok(html.includes(msgs.multi.filterStatusLabel));
    assert.ok(html.includes(msgs.multi.filterCampaignsLabel));

    // Summary KPIs: 2 campaigns, 2 locations, 3 booths, 75% compliance (3/4)
    assert.ok(html.includes(msgs.multi.kpiCampaigns));
    assert.ok(html.includes(msgs.multi.kpiLocations));
    assert.ok(html.includes(msgs.multi.kpiBooths));
    assert.ok(html.includes(msgs.multi.kpiCompliance));
    assert.ok(html.includes('75%'));

    // Per-Campaign Comparison table & links back to single campaign report
    assert.ok(html.includes(msgs.multi.campaignTableTitle));
    assert.ok(html.includes('Winter Activation 2026'));
    assert.ok(html.includes('Autumn Roadshow 2026'));
    assert.ok(html.includes('href="/reports?campaignId=camp-alpha"'));
    assert.ok(html.includes('href="/reports?campaignId=camp-beta"'));

    // Per-Location Rollup table
    assert.ok(html.includes(msgs.multi.locationTableTitle));
    assert.ok(html.includes('Vincom Dong Khoi'));
    assert.ok(html.includes('Lotte Center'));
    assert.ok(html.includes('Ho Chi Minh'));
    assert.ok(html.includes('Hanoi'));

    // Print & Excel Export controls with print:hidden toolbar
    assert.ok(html.includes(msgs.multi.btnExportExcel));
    assert.ok(html.includes(msgs.multi.btnPrint));
    assert.ok(html.includes('print:hidden'));

    // Zero leaked raw translation keys
    assert.ok(!html.includes('reports.multi.'));
    assert.ok(!html.includes('reports.modeSwitcher.'));
    assert.ok(!html.includes('campaignStatus.'));
  }
});

test('MultiCampaignLockedView renders Upgrade CTA pointing to /settings/billing in vi & en', () => {
  for (const locale of ['vi', 'en'] as const) {
    const msgs = locale === 'en' ? enReportsMessages : viReportsMessages;
    const html = renderWithIntl(
      locale,
      React.createElement(MultiCampaignLockedView, {
        singleCampaignId: 'camp-1',
      })
    );

    assert.ok(html.includes('href="/settings/billing"'));
    assert.ok(html.includes(msgs.multi.lockedTitle));
    assert.ok(html.includes(msgs.multi.lockedUpgradeCta));
    assert.ok(html.includes(msgs.modeSwitcher.singleTab));
    assert.ok(html.includes(msgs.modeSwitcher.multiTab));
  }
});

test('ReportView renders mode switcher linking to /reports?mode=multi', () => {
  const camp = makeCampaign({ id: 'camp-single' });
  const html = renderWithIntl(
    'en',
    React.createElement(ReportView, {
      campaign: camp,
      campaigns: [camp],
      locations: [],
      locationStats: {},
      detailRows: [],
      canExportExcel: true,
      canAccessMultiCampaign: false,
    })
  );

  assert.ok(html.includes(enReportsMessages.modeSwitcher.singleTab));
  assert.ok(html.includes(enReportsMessages.modeSwitcher.multiTab));
  assert.ok(html.includes('href="/reports?mode=multi"'));
});

test('reports/page.tsx resolves user plan tier and gates getMultiCampaignReportUseCase behind canAccessMultiCampaign', () => {
  const pageContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/(dashboard)/reports/page.tsx'),
    'utf8'
  );

  assert.ok(pageContent.includes('getCurrentUserSession'));
  assert.ok(pageContent.includes('getEffectiveUserPlanTierUseCase'));
  assert.ok(pageContent.includes('PlanFeature.MULTI_CAMPAIGN_REPORT'));
  assert.ok(pageContent.includes('getMultiCampaignReportUseCase'));
  assert.ok(pageContent.includes('MultiCampaignLockedView'));
  assert.ok(pageContent.includes('MultiCampaignReportView'));

  // Ensure getMultiCampaignReportUseCase is guarded by canAccessMultiCampaign
  const gateIndex = pageContent.indexOf('canAccessMultiCampaign');
  const multiCallIndex = pageContent.indexOf('getMultiCampaignReportUseCase(');
  assert.ok(gateIndex !== -1 && multiCallIndex > gateIndex, 'getMultiCampaignReportUseCase must be gated by canAccessMultiCampaign');
});

function isHtmlButtonDisabled(buttonHtml: string): boolean {
  const withoutClasses = buttonHtml.replace(/class="[^"]*"/g, '');
  return /\sdisabled(?:=""|(?=\s|>))/.test(withoutClasses);
}

test('MultiCampaignReportView strips stale/ineligible initialFilters.campaignIds from selection summary & export input, disables btnPrint when empty, and associates campaign picker label', () => {
  const c1 = makeCampaign({
    id: 'camp-alpha',
    title: 'Winter Activation 2026',
    brandName: 'Brand Alpha',
    status: CampaignStatus.ACTIVE,
  });
  const c2 = makeCampaign({
    id: 'camp-beta',
    title: 'Autumn Roadshow 2026',
    brandName: 'Brand Beta',
    status: CampaignStatus.COMPLETED,
  });

  const staleInitialFilters = {
    brand: 'ALL',
    status: 'ALL' as const,
    from: '',
    to: '',
    campaignIds: ['camp-alpha', 'stale-deleted-id', 'draft-ineligible-id'],
  };

  // 1. Sanitization + Export input strips stale/ineligible IDs
  const sanitized = sanitizeEligibleCampaignIds(staleInitialFilters.campaignIds, [c1, c2]);
  assert.deepEqual(sanitized, ['camp-alpha']);
  const exportInput = buildMultiCampaignExportInput(staleInitialFilters, sanitized);
  assert.deepEqual(exportInput.campaignIds, ['camp-alpha']);

  const allStaleSanitized = sanitizeEligibleCampaignIds(['stale-only-id'], [c1, c2]);
  assert.deepEqual(allStaleSanitized, []);
  const allStaleExportInput = buildMultiCampaignExportInput(
    { ...staleInitialFilters, campaignIds: ['stale-only-id'] },
    allStaleSanitized
  );
  assert.equal(allStaleExportInput.campaignIds, undefined);

  // 2. Selection summary shows 1/2 (not 3/2) and campaign picker label is associated with toggle button
  const partialReport = buildMultiCampaignAggregateData({
    eligibleCampaigns: [c1, c2],
    selectedCampaigns: [c1],
    locations: [],
    booths: [],
    checklistItems: [],
    submissions: [],
  });

  const partialHtml = renderWithIntl(
    'en',
    React.createElement(MultiCampaignReportView, {
      report: partialReport,
      initialFilters: staleInitialFilters,
      canAccessMultiCampaign: true,
      singleCampaignId: 'camp-alpha',
    })
  );

  assert.ok(partialHtml.includes('1/2 campaigns'), 'Summary must reflect sanitized count 1/2');
  assert.ok(!partialHtml.includes('3/2 campaigns'), 'Summary must not include stale/ineligible IDs');
  assert.ok(partialHtml.includes('for="multi-filter-campaigns"'));
  assert.ok(partialHtml.includes('id="multi-filter-campaigns"'));
  assert.ok(partialHtml.includes(`aria-label="${enReportsMessages.multi.filterCampaignsLabel}"`));

  // 3. Empty campaignRows disables both Export Excel and Print buttons and hides empty-state on print
  const emptyFilteredReport = buildMultiCampaignAggregateData({
    eligibleCampaigns: [c1, c2],
    selectedCampaigns: [],
    locations: [],
    booths: [],
    checklistItems: [],
    submissions: [],
  });

  const emptyHtml = renderWithIntl(
    'en',
    React.createElement(MultiCampaignReportView, {
      report: emptyFilteredReport,
      initialFilters: {
        brand: 'Brand Z',
        status: 'ALL',
        from: '',
        to: '',
        campaignIds: [],
      },
      canAccessMultiCampaign: true,
      singleCampaignId: 'camp-alpha',
    })
  );

  const buttons = emptyHtml.match(/<button[\s\S]*?<\/button>/g) ?? [];
  const printBtn = buttons.find((b) => b.includes(enReportsMessages.multi.btnPrint));
  const excelBtn = buttons.find((b) => b.includes(enReportsMessages.multi.btnExportExcel));

  assert.ok(printBtn, 'Print button must render');
  assert.ok(isHtmlButtonDisabled(printBtn), 'Print button must be disabled when campaignRows is empty');
  assert.ok(excelBtn, 'Export Excel button must render');
  assert.ok(isHtmlButtonDisabled(excelBtn), 'Export Excel button must be disabled when campaignRows is empty');
  assert.ok(
    emptyHtml.includes('print:hidden') && emptyHtml.includes(enReportsMessages.multi.emptyFilteredTitle),
    'Empty filtered state must render with print:hidden'
  );
});
