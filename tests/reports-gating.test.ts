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
import type { Campaign, Location } from '../src/domain/entities';
import {
  CampaignRole,
  CampaignStatus,
  ChecklistCategory,
  SubmissionStatus,
  SubscriptionPlanTier,
} from '../src/domain/enums';
import { AuthorizationError } from '../src/domain/errors';
import {
  exportSingleCampaignExcelWithDeps,
  type ExportSingleCampaignExcelDeps,
} from '../src/features/reports/actions/report-actions';
import { loadSingleCampaignReportData } from '../src/application/use-cases/reports/get-single-campaign-report';
import { ReportView } from '../src/features/reports/components/report-view';
import type { ReportExcelLabels } from '../src/features/reports/lib/report-export';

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

const now = new Date('2026-12-01T00:00:00.000Z');

function makeCampaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: 'camp-11111111-1111-1111-1111-111111111111',
    title: 'Winter Activation 2026',
    brandName: 'EventGo Brand',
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

function makeLocation(campaignId: string): Location {
  return {
    id: 'loc-1',
    campaignId,
    name: 'Vincom Center',
    address: '72 Le Thanh Ton',
    city: 'Ho Chi Minh City',
    deadline: new Date('2026-12-15T00:00:00.000Z'),
    createdAt: now,
    updatedAt: now,
  };
}

const TEST_EXCEL_LABELS: ReportExcelLabels = {
  sheetName: 'Acceptance_Report',
  detailSheetName: 'Checklist_Evidence_Detail',
  colSTT: 'No.',
  colCampaign: 'Campaign',
  colBrand: 'Brand',
  colBoothName: 'Booth Name',
  colAddress: 'Address',
  colCity: 'City',
  colDeadline: 'Deadline',
  colPassed: 'Passed Criteria',
  colStatus: 'Acceptance Status',
  statusNotConfigured: 'Not Configured',
  statusExcelCompleted: 'Completed 100%',
  formatStatusInProgress: ({ percent, approved, total }) =>
    `In Progress (${percent}% - ${approved}/${total} passed)`,
  statusExcelNoCriteria: 'No criteria (0/0)',
  colLocation: 'Location',
  colBooth: 'Booth',
  colCategory: 'Category',
  colChecklist: 'Checklist Item',
  colRequired: 'Required',
  colDetailStatus: 'Status',
  colRound: 'Round',
  colCapturedAt: 'Captured At',
  colGps: 'GPS (Lat, Lng)',
  colApprover: 'Approver',
  colNotes: 'Notes',
  colImageUrls: 'Evidence Image URL(s)',
  requiredYes: 'Required',
  requiredNo: 'Optional',
  categoryLabels: {
    [ChecklistCategory.STRUCTURE]: 'Booth Structure',
    [ChecklistCategory.BRANDING]: 'Brand Elements',
    [ChecklistCategory.POSM]: 'POSM Materials',
    [ChecklistCategory.STAFFING]: 'Staff & Uniforms',
    [ChecklistCategory.CONDITION]: 'Cleanliness & Condition',
    [ChecklistCategory.OTHER]: 'Other Criteria',
  },
  statusLabels: {
    [SubmissionStatus.DRAFT]: 'Draft',
    [SubmissionStatus.SUBMITTED]: 'Pending Review',
    [SubmissionStatus.NEEDS_REVISION]: 'Needs Revision',
    [SubmissionStatus.APPROVED]: 'Approved',
    NOT_SUBMITTED: 'Not Submitted',
  },
};

function createExportDeps(
  overrides: Partial<ExportSingleCampaignExcelDeps> = {}
): {
  deps: ExportSingleCampaignExcelDeps;
  calls: string[];
} {
  const calls: string[] = [];
  const campaign = makeCampaign();
  const location = makeLocation(campaign.id);

  const deps: ExportSingleCampaignExcelDeps = {
    getCurrentUserId: async () => {
      calls.push('getCurrentUserId');
      return campaign.createdBy;
    },
    requireManager: async (campaignId) => {
      calls.push(`requireManager:${campaignId}`);
    },
    findCampaignById: async (campaignId) => {
      calls.push(`findCampaignById:${campaignId}`);
      return campaign;
    },
    getEffectiveOwnerPlanTier: async (ownerId) => {
      calls.push(`getEffectiveOwnerPlanTier:${ownerId}`);
      return SubscriptionPlanTier.STARTER;
    },
    loadReportData: async (camp) => {
      calls.push(`loadReportData:${camp.id}`);
      return {
        campaign: camp,
        locations: [location],
        locationStats: {
          [location.id]: { totalChecklists: 1, approvedCount: 1, boothCount: 1 },
        },
        detailRows: [
          {
            locationId: location.id,
            locationName: location.name,
            locationAddress: location.address,
            locationCity: location.city,
            boothId: 'booth-1',
            boothName: 'Booth Alpha',
            boothCode: 'A1',
            checklistItemId: 'chk-1',
            checklistCategory: ChecklistCategory.BRANDING,
            checklistTitle: 'Main Backdrop',
            isRequired: true,
            status: SubmissionStatus.APPROVED,
            currentRound: 1,
            capturedAt: '2026-12-10T08:00:00.000Z',
            latitude: 10.77,
            longitude: 106.7,
            approverName: 'Approver A',
            notes: 'Looks good',
            photos: [
              {
                imageUrl: 'https://cdn.example.com/photo.jpg',
                thumbnailUrl: null,
                capturedAt: '2026-12-10T08:00:00.000Z',
                latitude: 10.77,
                longitude: 106.7,
              },
            ],
          },
        ],
        canExportExcel: true,
        ownerPlanTier: SubscriptionPlanTier.STARTER,
      };
    },
    getExcelLabels: async (locale) => {
      calls.push(`getExcelLabels:${locale}`);
      return TEST_EXCEL_LABELS;
    },
    ...overrides,
  };

  return { deps, calls };
}

function renderReportViewHtml(
  locale: 'vi' | 'en',
  extraProps: Partial<React.ComponentProps<typeof ReportView>> = {}
): string {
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

  const campaign = makeCampaign();
  const locations = [makeLocation(campaign.id)];

  return renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: mockRouter },
      React.createElement(
        Provider,
        { locale, timeZone: 'Asia/Ho_Chi_Minh', messages },
        React.createElement(ReportView, {
          campaign,
          campaigns: [campaign, makeCampaign({ id: 'camp-2', title: 'Second Campaign' })],
          locations,
          locationStats: {
            [locations[0].id]: { totalChecklists: 2, approvedCount: 1, boothCount: 1 },
          },
          detailRows: [],
          canExportExcel: false,
          canAccessMultiCampaign: false,
          ...extraProps,
        })
      )
    )
  );
}

test('ReportsPage strictly scopes campaigns via getManagedCampaignsUseCase and never unfiltered getCampaignsUseCase', () => {
  assert.equal(typeof loadSingleCampaignReportData, 'function');
  const pageContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/(dashboard)/reports/page.tsx'),
    'utf8'
  );
  assert.ok(
    pageContent.includes('getManagedCampaignsUseCase'),
    'ReportsPage must call getManagedCampaignsUseCase'
  );
  assert.ok(
    !pageContent.includes('getCampaignsUseCase'),
    'ReportsPage must NOT call unfiltered getCampaignsUseCase'
  );
  assert.ok(
    pageContent.includes('loadSingleCampaignReportData'),
    'ReportsPage must call loadSingleCampaignReportData'
  );
});

test('exportSingleCampaignExcelWithDeps rejects unauthenticated callers without building workbook', async () => {
  let workbookBuilt = false;
  const { deps, calls } = createExportDeps({
    getCurrentUserId: async () => null,
    buildWorkbook: () => {
      workbookBuilt = true;
      return XLSX.utils.book_new();
    },
  });

  const res = await exportSingleCampaignExcelWithDeps('camp-11111111-1111-1111-1111-111111111111', 'vi', deps);
  assert.equal(res.success, false);
  assert.equal(res.errorCode, 'ERR_UNAUTHORIZED');
  assert.equal(workbookBuilt, false);
  assert.equal(calls.some((c) => c.startsWith('loadReportData')), false);
});

test('exportSingleCampaignExcelWithDeps rejects non-MANAGER (SUPERVISOR / APPROVER) with ERR_FORBIDDEN', async () => {
  let workbookBuilt = false;
  const { deps, calls } = createExportDeps({
    getCurrentUserId: async () => 'supervisor-user-1',
    requireManager: async () => {
      throw new AuthorizationError('Chỉ Manager của chiến dịch mới được thực hiện hành động này.');
    },
    buildWorkbook: () => {
      workbookBuilt = true;
      return XLSX.utils.book_new();
    },
  });

  const res = await exportSingleCampaignExcelWithDeps('camp-11111111-1111-1111-1111-111111111111', 'en', deps);
  assert.equal(res.success, false);
  assert.equal(res.errorCode, 'ERR_FORBIDDEN');
  assert.equal(workbookBuilt, false);
  assert.equal(calls.some((c) => c.startsWith('loadReportData')), false);
});

test('exportSingleCampaignExcelWithDeps rejects FREE campaign owner with ERR_PLAN_UPGRADE_REQUIRED and skips workbook build', async () => {
  let workbookBuilt = false;
  const { deps, calls } = createExportDeps({
    getEffectiveOwnerPlanTier: async (ownerId) => {
      calls.push(`getEffectiveOwnerPlanTier:${ownerId}`);
      return SubscriptionPlanTier.FREE;
    },
    buildWorkbook: () => {
      workbookBuilt = true;
      return XLSX.utils.book_new();
    },
  });

  const res = await exportSingleCampaignExcelWithDeps('camp-11111111-1111-1111-1111-111111111111', 'vi', deps);
  assert.equal(res.success, false);
  assert.equal(res.errorCode, 'ERR_PLAN_UPGRADE_REQUIRED');
  assert.equal(res.requiredPlan, SubscriptionPlanTier.STARTER);
  assert.ok(res.error && !/2[- ]?sheet/i.test(res.error), `FREE error must not contain 2-sheet wording: ${res.error}`);
  assert.equal(workbookBuilt, false);
  assert.equal(calls.some((c) => c.startsWith('loadReportData')), false);
  assert.ok(calls.includes('getEffectiveOwnerPlanTier:owner-user-1'));
});

test('exportSingleCampaignExcelWithDeps allows invited active co-MANAGER when campaign owner is STARTER or PRO', async () => {
  for (const tier of [SubscriptionPlanTier.STARTER, SubscriptionPlanTier.PRO]) {
    const { deps, calls } = createExportDeps({
      getCurrentUserId: async () => 'invited-co-manager-99',
      getEffectiveOwnerPlanTier: async (ownerId) => {
        calls.push(`getEffectiveOwnerPlanTier:${ownerId}`);
        return tier;
      },
    });

    const res = await exportSingleCampaignExcelWithDeps('camp-11111111-1111-1111-1111-111111111111', 'en', deps);
    assert.equal(res.success, true);
    assert.ok(res.fileName && res.fileName.endsWith('.xlsx'));
    assert.ok(res.base64 && res.base64.length > 0);
    assert.ok(
      calls.includes('getEffectiveOwnerPlanTier:owner-user-1'),
      'Entitlement must be evaluated against campaign.createdBy, not co-manager userId'
    );

    const parsedWb = XLSX.read(res.base64, { type: 'base64' });
    assert.deepEqual(parsedWb.SheetNames, ['Acceptance_Report', 'Checklist_Evidence_Detail']);
    const sheet1Rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      parsedWb.Sheets['Acceptance_Report']
    );
    assert.equal(sheet1Rows.length, 1);
    assert.equal(sheet1Rows[0]['Booth Name'], 'Vincom Center');
  }
});

function isHtmlButtonDisabled(buttonHtml: string): boolean {
  const withoutClasses = buttonHtml.replace(/class="[^"]*"/g, '');
  return /\sdisabled(?:=""|(?=\s|>))/.test(withoutClasses);
}

test('ReportView with canExportExcel=false keeps Print A4 active, locks Export Excel, and renders /settings/billing upgrade CTA', () => {
  for (const locale of ['vi', 'en'] as const) {
    const html = renderReportViewHtml(locale, { canExportExcel: false });
    const viewMsgs = locale === 'en' ? enReportsMessages.view : viReportsMessages.view;

    const buttons = html.match(/<button[\s\S]*?<\/button>/g) ?? [];
    const printBtn = buttons.find((b) => b.includes(viewMsgs.btnPrint));
    const excelBtn = buttons.find((b) => b.includes(viewMsgs.btnExportExcel));

    assert.ok(printBtn, `Print A4 button must render in ${locale}`);
    assert.ok(!isHtmlButtonDisabled(printBtn), `Print A4 button must remain active in ${locale}`);

    assert.ok(excelBtn, `Export Excel button must render in ${locale}`);
    assert.ok(isHtmlButtonDisabled(excelBtn), `Export Excel button must be disabled when canExportExcel=false (${locale})`);
    assert.ok(excelBtn.includes(viewMsgs.starterBadge), `Export Excel button must indicate Starter+ requirement (${locale})`);

    assert.ok(html.includes('href="/settings/billing"'), `Upgrade CTA must link to /settings/billing (${locale})`);
    assert.ok(html.includes(viewMsgs.upgradeCta), `Upgrade CTA label must render (${locale})`);
    assert.ok(!/2[- ]?sheet/i.test(html), `ReportView (${locale}) must not contain 2-sheet wording`);
    assert.ok(!/2[- ]?sheet/i.test(viewMsgs.exportErrorUpgradeRequired), `exportErrorUpgradeRequired (${locale}) must not contain 2-sheet wording`);
    assert.ok(!html.includes('<select'), 'ReportView must use SelectMenu instead of native <select>');
  }
});

test('ReportView with canExportExcel=true enables Export Excel and hides upgrade lock CTA', () => {
  const html = renderReportViewHtml('en', { canExportExcel: true });
  const buttons = html.match(/<button[\s\S]*?<\/button>/g) ?? [];
  const excelBtn = buttons.find((b) => b.includes(enReportsMessages.view.btnExportExcel));

  assert.ok(excelBtn, 'Export Excel button must render');
  assert.ok(!isHtmlButtonDisabled(excelBtn), 'Export Excel button must be enabled when canExportExcel=true');
  assert.ok(!html.includes('href="/settings/billing"'), 'Upgrade lock banner should not render when entitled');
});

test('ReportView renders evidence images with loading="eager" so immediate A4 printing includes all photos', () => {
  const html = renderReportViewHtml('en', {
    canExportExcel: false,
    detailRows: [
      {
        locationId: 'loc-1',
        locationName: 'Vincom Center',
        locationAddress: '72 Le Thanh Ton',
        locationCity: 'Ho Chi Minh City',
        boothId: 'booth-1',
        boothName: 'Booth Alpha',
        boothCode: 'A1',
        checklistItemId: 'chk-1',
        checklistCategory: ChecklistCategory.BRANDING,
        checklistTitle: 'Main Backdrop',
        isRequired: true,
        status: SubmissionStatus.APPROVED,
        currentRound: 1,
        capturedAt: '2026-12-10T08:00:00.000Z',
        latitude: 10.77,
        longitude: 106.7,
        approverName: 'Approver A',
        notes: null,
        photos: [
          {
            imageUrl: 'https://cdn.example.com/evidence-1.jpg',
            thumbnailUrl: null,
            capturedAt: '2026-12-10T08:00:00.000Z',
            latitude: 10.77,
            longitude: 106.7,
          },
        ],
      },
    ],
  });

  const imgTags = html.match(/<img[^>]*>/g) ?? [];
  assert.equal(imgTags.length, 1, 'Expected 1 rendered evidence <img> tag');
  assert.ok(
    imgTags[0].includes('loading="eager"'),
    'Evidence <img> must render with loading="eager" for immediate A4 print'
  );
  assert.ok(
    !imgTags[0].includes('loading="lazy"'),
    'Evidence <img> must not render with loading="lazy"'
  );
});
