import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type { Campaign, Location } from '../src/domain/entities';
import {
  ApprovalAction,
  CampaignRole,
  CampaignStatus,
  ChecklistCategory,
  SubmissionStatus,
} from '../src/domain/enums';
import {
  buildReportDetails,
  buildReportExcelWorkbook,
  type ReportExcelLabels,
} from '../src/features/reports/lib/report-export';

const TEST_LABELS: ReportExcelLabels = {
  sheetName: 'Acceptance_Report',
  detailSheetName: 'Checklist_Evidence_Detail',
  colSTT: 'No.',
  colCampaign: 'Campaign',
  colBrand: 'Brand',
  colBoothName: 'Location Name',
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

const now = new Date('2026-06-01T00:00:00.000Z');

const sampleCampaign: Campaign = {
  id: 'camp-12345678-abcd',
  title: 'Summer Activation 2026',
  brandName: 'Acme Beverage',
  companyName: 'Acme Vietnam Co., Ltd.',
  startDate: new Date('2026-06-01T00:00:00.000Z'),
  endDate: new Date('2026-06-30T00:00:00.000Z'),
  status: CampaignStatus.ACTIVE,
  createdBy: 'user-mgr-1',
  currentUserRole: CampaignRole.MANAGER,
  createdAt: now,
  updatedAt: now,
};

const sampleLocations: Location[] = [
  {
    id: 'loc-1',
    campaignId: sampleCampaign.id,
    name: 'Vincom Center',
    address: '72 Le Thanh Ton',
    city: 'Ho Chi Minh City',
    deadline: new Date('2026-06-15T00:00:00.000Z'),
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'loc-2',
    campaignId: sampleCampaign.id,
    name: 'AEON Mall Long Bien',
    address: '27 Co Linh',
    city: 'Hanoi',
    deadline: null,
    createdAt: now,
    updatedAt: now,
  },
];

test('buildReportDetails aggregates booths, checklists, latest-round evidence, GPS, approver fallback, and locationStats', () => {
  const { detailRows, locationStats } = buildReportDetails({
    locations: sampleLocations,
    booths: [
      { id: 'booth-1', locationId: 'loc-1', name: 'Booth Alpha', code: 'A1' },
      { id: 'booth-2', locationId: 'loc-2', name: 'Booth Beta', code: null },
    ],
    checklistItems: [
      {
        id: 'chk-1',
        boothId: 'booth-1',
        title: 'Main Backdrop Installed',
        category: ChecklistCategory.BRANDING,
        isRequired: true,
        orderIndex: 1,
      },
      {
        id: 'chk-2',
        boothId: 'booth-1',
        title: 'POSM Standee Placement',
        category: ChecklistCategory.POSM,
        isRequired: false,
        orderIndex: 2,
      },
      {
        id: 'chk-3',
        boothId: 'booth-2',
        title: 'Booth Structure Safety',
        category: ChecklistCategory.STRUCTURE,
        isRequired: true,
        orderIndex: 1,
      },
    ],
    submissions: [
      {
        id: 'sub-1',
        boothId: 'booth-1',
        checklistItemId: 'chk-1',
        assignedApproverMemberId: 'mem-app-1',
        currentRound: 2,
        status: SubmissionStatus.APPROVED,
        notes: 'All branding aligned',
        submittedAt: '2026-06-10T08:00:00.000Z',
        createdAt: '2026-06-09T08:00:00.000Z',
      },
      {
        id: 'sub-2',
        boothId: 'booth-2',
        checklistItemId: 'chk-3',
        assignedApproverMemberId: null,
        currentRound: 1,
        status: SubmissionStatus.SUBMITTED,
        notes: null,
        submittedAt: '2026-06-11T09:30:00.000Z',
        createdAt: '2026-06-11T09:30:00.000Z',
      },
    ],
    evidence: [
      {
        id: 'evi-old',
        submissionId: 'sub-1',
        roundNumber: 1,
        imageUrl: 'https://cdn.example.com/round1.jpg',
        thumbnailUrl: 'https://cdn.example.com/round1-thumb.jpg',
        latitude: 10.77,
        longitude: 106.7,
        capturedAt: '2026-06-09T08:00:00.000Z',
        createdAt: '2026-06-09T08:00:00.000Z',
      },
      {
        id: 'evi-r2-1',
        submissionId: 'sub-1',
        roundNumber: 2,
        imageUrl: 'https://cdn.example.com/round2-a.jpg',
        thumbnailUrl: 'https://cdn.example.com/round2-a-thumb.jpg',
        latitude: 10.776912,
        longitude: 106.700981,
        capturedAt: '2026-06-10T07:55:00.000Z',
        createdAt: '2026-06-10T07:55:00.000Z',
      },
      {
        id: 'evi-r2-2',
        submissionId: 'sub-1',
        roundNumber: 2,
        imageUrl: 'https://cdn.example.com/round2-b.jpg',
        thumbnailUrl: 'https://cdn.example.com/round2-b-thumb.jpg',
        latitude: 10.776999,
        longitude: 106.701001,
        capturedAt: '2026-06-10T07:58:00.000Z',
        createdAt: '2026-06-10T07:58:00.000Z',
      },
      {
        id: 'evi-sub2-1',
        submissionId: 'sub-2',
        roundNumber: 1,
        imageUrl: 'https://cdn.example.com/sub2-r1.jpg',
        thumbnailUrl: null,
        latitude: 21.028511,
        longitude: 105.804817,
        capturedAt: '2026-06-11T09:25:00.000Z',
        createdAt: '2026-06-11T09:25:00.000Z',
      },
    ],
    approvalHistory: [
      {
        submissionId: 'sub-1',
        reviewerId: 'user-rev-old',
        action: ApprovalAction.REQUEST_REVISION,
        createdAt: '2026-06-09T10:00:00.000Z',
      },
      {
        submissionId: 'sub-1',
        reviewerId: 'user-rev-latest',
        action: ApprovalAction.APPROVE,
        createdAt: '2026-06-10T09:00:00.000Z',
      },
    ],
    boothApproverAssignments: [{ boothId: 'booth-2', approverMemberId: 'mem-app-2' }],
    memberProfileNames: {
      'mem-app-1': 'Assigned Member One',
      'mem-app-2': 'Booth Two Approver',
    },
    reviewerProfileNames: {
      'user-rev-old': 'First Reviewer',
      'user-rev-latest': 'Nguyen Van Duyet',
    },
  });

  assert.deepEqual(locationStats['loc-1'], {
    totalChecklists: 2,
    approvedCount: 1,
    boothCount: 1,
  });
  assert.deepEqual(locationStats['loc-2'], {
    totalChecklists: 1,
    approvedCount: 0,
    boothCount: 1,
  });

  assert.equal(detailRows.length, 3);

  const row1 = detailRows[0];
  assert.equal(row1.locationName, 'Vincom Center');
  assert.equal(row1.boothName, 'Booth Alpha');
  assert.equal(row1.boothCode, 'A1');
  assert.equal(row1.checklistTitle, 'Main Backdrop Installed');
  assert.equal(row1.status, SubmissionStatus.APPROVED);
  assert.equal(row1.currentRound, 2);
  assert.equal(row1.approverName, 'Nguyen Van Duyet');
  assert.equal(row1.capturedAt, '2026-06-10T07:58:00.000Z');
  assert.equal(row1.photos.length, 2);
  assert.deepEqual(
    row1.photos.map((p) => p.imageUrl),
    ['https://cdn.example.com/round2-a.jpg', 'https://cdn.example.com/round2-b.jpg']
  );

  const row2 = detailRows[1];
  assert.equal(row2.checklistTitle, 'POSM Standee Placement');
  assert.equal(row2.status, 'NOT_SUBMITTED');
  assert.equal(row2.currentRound, null);
  assert.equal(row2.photos.length, 0);
  assert.equal(row2.approverName, null);

  const row3 = detailRows[2];
  assert.equal(row3.locationName, 'AEON Mall Long Bien');
  assert.equal(row3.boothName, 'Booth Beta');
  assert.equal(row3.status, SubmissionStatus.SUBMITTED);
  assert.equal(row3.approverName, 'Booth Two Approver');
  assert.equal(row3.photos.length, 1);
  assert.equal(row3.latitude, 21.028511);
  assert.equal(row3.longitude, 105.804817);
});

test('buildReportExcelWorkbook creates 2 sheets with accurate summary and checklist evidence detail columns', () => {
  const { detailRows, locationStats } = buildReportDetails({
    locations: sampleLocations,
    booths: [
      { id: 'booth-1', locationId: 'loc-1', name: 'Booth Alpha', code: 'A1' },
      { id: 'booth-2', locationId: 'loc-2', name: 'Booth Beta', code: null },
    ],
    checklistItems: [
      {
        id: 'chk-1',
        boothId: 'booth-1',
        title: 'Main Backdrop Installed',
        category: ChecklistCategory.BRANDING,
        isRequired: true,
        orderIndex: 1,
      },
      {
        id: 'chk-2',
        boothId: 'booth-1',
        title: 'POSM Standee Placement',
        category: ChecklistCategory.POSM,
        isRequired: false,
        orderIndex: 2,
      },
      {
        id: 'chk-3',
        boothId: 'booth-2',
        title: 'Booth Structure Safety',
        category: ChecklistCategory.STRUCTURE,
        isRequired: true,
        orderIndex: 1,
      },
    ],
    submissions: [
      {
        id: 'sub-1',
        boothId: 'booth-1',
        checklistItemId: 'chk-1',
        assignedApproverMemberId: 'mem-app-1',
        currentRound: 2,
        status: SubmissionStatus.APPROVED,
        notes: 'Verified clean lighting',
        submittedAt: '2026-06-10T08:00:00.000Z',
        createdAt: '2026-06-09T08:00:00.000Z',
      },
      {
        id: 'sub-2',
        boothId: 'booth-2',
        checklistItemId: 'chk-3',
        assignedApproverMemberId: null,
        currentRound: 1,
        status: SubmissionStatus.SUBMITTED,
        notes: 'Pending review',
        submittedAt: '2026-06-11T09:30:00.000Z',
        createdAt: '2026-06-11T09:30:00.000Z',
      },
    ],
    evidence: [
      {
        id: 'evi-r2-1',
        submissionId: 'sub-1',
        roundNumber: 2,
        imageUrl: 'https://cdn.example.com/round2-a.jpg',
        thumbnailUrl: 'https://cdn.example.com/round2-a-thumb.jpg',
        latitude: 10.776912,
        longitude: 106.700981,
        capturedAt: '2026-06-10T07:55:00.000Z',
        createdAt: '2026-06-10T07:55:00.000Z',
      },
      {
        id: 'evi-r2-2',
        submissionId: 'sub-1',
        roundNumber: 2,
        imageUrl: 'https://cdn.example.com/round2-b.jpg',
        thumbnailUrl: null,
        latitude: 10.776999,
        longitude: 106.701001,
        capturedAt: '2026-06-10T07:58:00.000Z',
        createdAt: '2026-06-10T07:58:00.000Z',
      },
      {
        id: 'evi-sub2-1',
        submissionId: 'sub-2',
        roundNumber: 1,
        imageUrl: 'https://cdn.example.com/sub2-r1.jpg',
        thumbnailUrl: null,
        latitude: 21.028511,
        longitude: 105.804817,
        capturedAt: '2026-06-11T09:25:00.000Z',
        createdAt: '2026-06-11T09:25:00.000Z',
      },
    ],
    approvalHistory: [
      {
        submissionId: 'sub-1',
        reviewerId: 'user-rev-1',
        action: ApprovalAction.APPROVE,
        createdAt: '2026-06-10T09:00:00.000Z',
      },
    ],
    boothApproverAssignments: [{ boothId: 'booth-2', approverMemberId: 'mem-app-2' }],
    memberProfileNames: { 'mem-app-2': 'Tran Approver' },
    reviewerProfileNames: { 'user-rev-1': 'Nguyen Reviewer' },
  });

  const wb = buildReportExcelWorkbook(
    sampleCampaign,
    sampleLocations,
    locationStats,
    detailRows,
    TEST_LABELS,
    XLSX,
    'en'
  );

  assert.equal(wb.SheetNames.length, 2);
  assert.deepEqual(wb.SheetNames, ['Acceptance_Report', 'Checklist_Evidence_Detail']);

  const sheet1Rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    wb.Sheets['Acceptance_Report']
  );
  assert.equal(sheet1Rows.length, 2);
  assert.equal(sheet1Rows[0]['Location Name'], 'Vincom Center');
  assert.equal(sheet1Rows[0]['Passed Criteria'], '1/2');
  assert.equal(sheet1Rows[0]['Acceptance Status'], 'In Progress (50% - 1/2 passed)');
  assert.equal(sheet1Rows[1]['Location Name'], 'AEON Mall Long Bien');
  assert.equal(sheet1Rows[1]['Passed Criteria'], '0/1');

  const sheet2Rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
    wb.Sheets['Checklist_Evidence_Detail']
  );
  assert.equal(sheet2Rows.length, 3);

  assert.equal(sheet2Rows[0]['No.'], 1);
  assert.equal(sheet2Rows[0]['Location'], 'Vincom Center');
  assert.equal(sheet2Rows[0]['Booth'], 'Booth Alpha (A1)');
  assert.equal(sheet2Rows[0]['Category'], 'Brand Elements');
  assert.equal(sheet2Rows[0]['Checklist Item'], 'Main Backdrop Installed');
  assert.equal(sheet2Rows[0]['Required'], 'Required');
  assert.equal(sheet2Rows[0]['Status'], 'Approved');
  assert.equal(sheet2Rows[0]['Round'], 2);
  assert.notEqual(sheet2Rows[0]['Captured At'], '—');
  assert.equal(sheet2Rows[0]['GPS (Lat, Lng)'], '10.776999, 106.701001');
  assert.equal(sheet2Rows[0]['Approver'], 'Nguyen Reviewer');
  assert.equal(sheet2Rows[0]['Notes'], 'Verified clean lighting');
  assert.equal(
    sheet2Rows[0]['Evidence Image URL(s)'],
    'https://cdn.example.com/round2-a.jpg, https://cdn.example.com/round2-b.jpg'
  );

  // Unsubmitted checklist item row
  assert.equal(sheet2Rows[1]['No.'], 2);
  assert.equal(sheet2Rows[1]['Checklist Item'], 'POSM Standee Placement');
  assert.equal(sheet2Rows[1]['Required'], 'Optional');
  assert.equal(sheet2Rows[1]['Status'], 'Not Submitted');
  assert.equal(sheet2Rows[1]['Round'], '—');
  assert.equal(sheet2Rows[1]['Captured At'], '—');
  assert.equal(sheet2Rows[1]['GPS (Lat, Lng)'], '—');
  assert.equal(sheet2Rows[1]['Approver'], '—');
  assert.equal(sheet2Rows[1]['Evidence Image URL(s)'], '—');

  // Pending submission row with booth approver fallback
  assert.equal(sheet2Rows[2]['No.'], 3);
  assert.equal(sheet2Rows[2]['Booth'], 'Booth Beta');
  assert.equal(sheet2Rows[2]['Status'], 'Pending Review');
  assert.equal(sheet2Rows[2]['Approver'], 'Tran Approver');
  assert.equal(sheet2Rows[2]['GPS (Lat, Lng)'], '21.028511, 105.804817');
  assert.equal(sheet2Rows[2]['Evidence Image URL(s)'], 'https://cdn.example.com/sub2-r1.jpg');
});
