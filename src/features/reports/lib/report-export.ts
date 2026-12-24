import type * as XLSX from 'xlsx';
import type { Campaign, Location } from '@/domain/entities';
import { ApprovalAction, ChecklistCategory, SubmissionStatus } from '@/domain/enums';
import { formatDate, formatDateTime } from '@/lib/utils';

export interface LocationAuditStat {
  totalChecklists: number;
  approvedCount: number;
  boothCount: number;
}

export type ReportDetailStatus = SubmissionStatus | 'NOT_SUBMITTED';

export interface ReportDetailPhoto {
  imageUrl: string;
  thumbnailUrl: string | null;
  capturedAt: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface ReportDetailRow {
  locationId: string;
  locationName: string;
  locationAddress: string;
  locationCity: string;
  boothId: string;
  boothName: string;
  boothCode: string | null;
  checklistItemId: string;
  checklistCategory: ChecklistCategory;
  checklistTitle: string;
  isRequired: boolean;
  status: ReportDetailStatus;
  currentRound: number | null;
  capturedAt: string | null;
  latitude: number | null;
  longitude: number | null;
  approverName: string | null;
  notes: string | null;
  photos: ReportDetailPhoto[];
}

export interface ReportBoothInput {
  id: string;
  locationId: string;
  name: string;
  code: string | null;
  deadline?: string | null;
}

export interface ReportChecklistItemInput {
  id: string;
  boothId: string;
  title: string;
  category: ChecklistCategory;
  isRequired: boolean;
  orderIndex: number;
}

export interface ReportSubmissionInput {
  id: string;
  boothId: string;
  checklistItemId: string;
  assignedApproverMemberId: string | null;
  currentRound: number;
  status: SubmissionStatus;
  notes: string | null;
  submittedAt: string | null;
  createdAt: string;
}

export interface ReportEvidenceInput {
  id: string;
  submissionId: string;
  roundNumber: number;
  imageUrl: string;
  thumbnailUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  capturedAt: string | null;
  createdAt: string;
}

export interface ReportApprovalHistoryInput {
  submissionId: string;
  reviewerId: string;
  action: ApprovalAction | string;
  createdAt: string;
}

export interface ReportBoothApproverAssignmentInput {
  boothId: string;
  approverMemberId: string | null;
}

export interface BuildReportDetailsInput {
  locations: Location[];
  booths: ReportBoothInput[];
  checklistItems: ReportChecklistItemInput[];
  submissions: ReportSubmissionInput[];
  evidence: ReportEvidenceInput[];
  approvalHistory: ReportApprovalHistoryInput[];
  boothApproverAssignments: ReportBoothApproverAssignmentInput[];
  memberProfileNames: Record<string, string>;
  reviewerProfileNames: Record<string, string>;
}

export interface ReportExcelLabels {
  sheetName: string;
  detailSheetName: string;
  colSTT: string;
  colCampaign: string;
  colBrand: string;
  colBoothName: string;
  colAddress: string;
  colCity: string;
  colDeadline: string;
  colPassed: string;
  colStatus: string;
  statusNotConfigured: string;
  statusExcelCompleted: string;
  formatStatusInProgress: (params: {
    percent: number;
    approved: number;
    total: number;
  }) => string;
  statusExcelNoCriteria: string;
  colLocation: string;
  colBooth: string;
  colCategory: string;
  colChecklist: string;
  colRequired: string;
  colDetailStatus: string;
  colRound: string;
  colCapturedAt: string;
  colGps: string;
  colApprover: string;
  colNotes: string;
  colImageUrls: string;
  requiredYes: string;
  requiredNo: string;
  categoryLabels: Record<ChecklistCategory, string>;
  statusLabels: Record<ReportDetailStatus, string>;
}

function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function selectRoundEvidence(
  rows: ReportEvidenceInput[],
  currentRound: number
): ReportEvidenceInput[] {
  if (rows.length === 0) return [];

  const currentRoundRows = rows.filter((r) => r.roundNumber === currentRound);
  const selected =
    currentRoundRows.length > 0
      ? currentRoundRows
      : (() => {
          const maxRound = Math.max(...rows.map((r) => r.roundNumber));
          return rows.filter((r) => r.roundNumber === maxRound);
        })();

  return [...selected].sort((a, b) => {
    const timeA = parseTimestampMs(a.capturedAt ?? a.createdAt);
    const timeB = parseTimestampMs(b.capturedAt ?? b.createdAt);
    if (timeA !== timeB) return timeA - timeB;
    return a.id.localeCompare(b.id);
  });
}

function resolveLatestPhotoTimestamp(
  photos: ReportDetailPhoto[],
  fallbackSubmittedAt: string | null
): string | null {
  let latestPhotoTime: string | null = null;
  let latestMs = -1;

  for (const photo of photos) {
    if (!photo.capturedAt) continue;
    const ms = parseTimestampMs(photo.capturedAt);
    if (ms >= latestMs) {
      latestMs = ms;
      latestPhotoTime = photo.capturedAt;
    }
  }

  return latestPhotoTime ?? fallbackSubmittedAt ?? null;
}

function resolveRepresentativeGps(photos: ReportDetailPhoto[]): {
  latitude: number | null;
  longitude: number | null;
} {
  for (let i = photos.length - 1; i >= 0; i -= 1) {
    const photo = photos[i];
    if (photo.latitude != null && photo.longitude != null) {
      return { latitude: photo.latitude, longitude: photo.longitude };
    }
  }
  return { latitude: null, longitude: null };
}

/**
 * Aggregates campaign locations, booths, checklist items, submissions, latest-round evidence,
 * and reviewer/approver names into flat detail rows and per-location statistics.
 */
export function buildReportDetails(input: BuildReportDetailsInput): {
  detailRows: ReportDetailRow[];
  locationStats: Record<string, LocationAuditStat>;
} {
  const boothsByLocation = new Map<string, ReportBoothInput[]>();
  for (const booth of input.booths) {
    const existing = boothsByLocation.get(booth.locationId);
    if (existing) {
      existing.push(booth);
    } else {
      boothsByLocation.set(booth.locationId, [booth]);
    }
  }

  const checklistsByBooth = new Map<string, ReportChecklistItemInput[]>();
  for (const item of input.checklistItems) {
    const existing = checklistsByBooth.get(item.boothId);
    if (existing) {
      existing.push(item);
    } else {
      checklistsByBooth.set(item.boothId, [item]);
    }
  }

  const submissionByKey = new Map<string, ReportSubmissionInput>();
  for (const sub of input.submissions) {
    submissionByKey.set(`${sub.boothId}::${sub.checklistItemId}`, sub);
  }

  const evidenceBySubmission = new Map<string, ReportEvidenceInput[]>();
  for (const evi of input.evidence) {
    const existing = evidenceBySubmission.get(evi.submissionId);
    if (existing) {
      existing.push(evi);
    } else {
      evidenceBySubmission.set(evi.submissionId, [evi]);
    }
  }

  const historyBySubmission = new Map<string, ReportApprovalHistoryInput[]>();
  for (const entry of input.approvalHistory) {
    const existing = historyBySubmission.get(entry.submissionId);
    if (existing) {
      existing.push(entry);
    } else {
      historyBySubmission.set(entry.submissionId, [entry]);
    }
  }

  const boothApproverMap = new Map<string, string>();
  for (const assignment of input.boothApproverAssignments) {
    if (assignment.approverMemberId) {
      boothApproverMap.set(assignment.boothId, assignment.approverMemberId);
    }
  }

  const detailRows: ReportDetailRow[] = [];
  const locationStats: Record<string, LocationAuditStat> = {};

  for (const location of input.locations) {
    const locBooths = [...(boothsByLocation.get(location.id) ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    let totalChecklists = 0;
    let approvedCount = 0;

    for (const booth of locBooths) {
      const items = [...(checklistsByBooth.get(booth.id) ?? [])].sort((a, b) => {
        if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
        return a.id.localeCompare(b.id);
      });

      totalChecklists += items.length;

      for (const item of items) {
        const submission = submissionByKey.get(`${booth.id}::${item.id}`);

        if (!submission) {
          detailRows.push({
            locationId: location.id,
            locationName: location.name,
            locationAddress: location.address,
            locationCity: location.city,
            boothId: booth.id,
            boothName: booth.name,
            boothCode: booth.code,
            checklistItemId: item.id,
            checklistCategory: item.category,
            checklistTitle: item.title,
            isRequired: item.isRequired,
            status: 'NOT_SUBMITTED',
            currentRound: null,
            capturedAt: null,
            latitude: null,
            longitude: null,
            approverName: null,
            notes: null,
            photos: [],
          });
          continue;
        }

        if (submission.status === SubmissionStatus.APPROVED) {
          approvedCount += 1;
        }

        const rawEvidence = evidenceBySubmission.get(submission.id) ?? [];
        const selectedEvidence = selectRoundEvidence(rawEvidence, submission.currentRound);
        const photos: ReportDetailPhoto[] = selectedEvidence.map((evi) => ({
          imageUrl: evi.imageUrl,
          thumbnailUrl: evi.thumbnailUrl,
          capturedAt: evi.capturedAt,
          latitude: evi.latitude,
          longitude: evi.longitude,
        }));

        const capturedAt = resolveLatestPhotoTimestamp(photos, submission.submittedAt);
        const { latitude, longitude } = resolveRepresentativeGps(photos);

        const historyEntries = [...(historyBySubmission.get(submission.id) ?? [])].sort(
          (a, b) => parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt)
        );

        let approverName: string | null = null;
        for (const entry of historyEntries) {
          const reviewerName = input.reviewerProfileNames[entry.reviewerId];
          if (reviewerName) {
            approverName = reviewerName;
            break;
          }
        }
        if (!approverName && submission.assignedApproverMemberId) {
          approverName = input.memberProfileNames[submission.assignedApproverMemberId] ?? null;
        }
        if (!approverName) {
          const fallbackMemberId = boothApproverMap.get(booth.id);
          if (fallbackMemberId) {
            approverName = input.memberProfileNames[fallbackMemberId] ?? null;
          }
        }

        detailRows.push({
          locationId: location.id,
          locationName: location.name,
          locationAddress: location.address,
          locationCity: location.city,
          boothId: booth.id,
          boothName: booth.name,
          boothCode: booth.code,
          checklistItemId: item.id,
          checklistCategory: item.category,
          checklistTitle: item.title,
          isRequired: item.isRequired,
          status: submission.status,
          currentRound: submission.currentRound,
          capturedAt,
          latitude,
          longitude,
          approverName,
          notes: submission.notes,
          photos,
        });
      }
    }

    locationStats[location.id] = {
      totalChecklists,
      approvedCount,
      boothCount: locBooths.length,
    };
  }

  return { detailRows, locationStats };
}

/**
 * Builds the 2-sheet Excel workbook containing Sheet 1 (location acceptance summary)
 * and Sheet 2 (per-booth checklist & evidence detail rows).
 */
export function buildReportExcelWorkbook(
  campaign: Campaign,
  locations: Location[],
  locationStats: Record<string, LocationAuditStat>,
  detailRows: ReportDetailRow[],
  labels: ReportExcelLabels,
  xlsxModule: typeof XLSX,
  locale = 'vi'
): XLSX.WorkBook {
  const summaryHeaders = [
    labels.colSTT,
    labels.colCampaign,
    labels.colBrand,
    labels.colBoothName,
    labels.colAddress,
    labels.colCity,
    labels.colDeadline,
    labels.colPassed,
    labels.colStatus,
  ];

  const summaryRows = locations.map((loc, idx) => {
    const stat = locationStats[loc.id] ?? {
      totalChecklists: 0,
      approvedCount: 0,
      boothCount: 0,
    };

    let statusText = labels.statusNotConfigured;
    if (stat.totalChecklists > 0) {
      if (stat.approvedCount >= stat.totalChecklists) {
        statusText = labels.statusExcelCompleted;
      } else {
        statusText = labels.formatStatusInProgress({
          percent: Math.round((stat.approvedCount / stat.totalChecklists) * 100),
          approved: stat.approvedCount,
          total: stat.totalChecklists,
        });
      }
    } else {
      statusText = labels.statusExcelNoCriteria;
    }

    return {
      [labels.colSTT]: idx + 1,
      [labels.colCampaign]: campaign.title,
      [labels.colBrand]: campaign.brandName,
      [labels.colBoothName]: loc.name,
      [labels.colAddress]: loc.address,
      [labels.colCity]: loc.city,
      [labels.colDeadline]: loc.deadline ? formatDate(loc.deadline, locale) : '—',
      [labels.colPassed]: `${stat.approvedCount}/${stat.totalChecklists}`,
      [labels.colStatus]: statusText,
    };
  });

  const detailHeaders = [
    labels.colSTT,
    labels.colLocation,
    labels.colBooth,
    labels.colCategory,
    labels.colChecklist,
    labels.colRequired,
    labels.colDetailStatus,
    labels.colRound,
    labels.colCapturedAt,
    labels.colGps,
    labels.colApprover,
    labels.colNotes,
    labels.colImageUrls,
  ];

  const sheet2Rows = detailRows.map((row, idx) => {
    const boothDisplay = row.boothCode ? `${row.boothName} (${row.boothCode})` : row.boothName;
    const gpsDisplay =
      row.latitude != null && row.longitude != null
        ? `${row.latitude.toFixed(6)}, ${row.longitude.toFixed(6)}`
        : '—';
    const imageUrlsDisplay =
      row.photos.length > 0 ? row.photos.map((p) => p.imageUrl).join(', ') : '—';

    return {
      [labels.colSTT]: idx + 1,
      [labels.colLocation]: row.locationName,
      [labels.colBooth]: boothDisplay,
      [labels.colCategory]: labels.categoryLabels[row.checklistCategory] ?? row.checklistCategory,
      [labels.colChecklist]: row.checklistTitle,
      [labels.colRequired]: row.isRequired ? labels.requiredYes : labels.requiredNo,
      [labels.colDetailStatus]: labels.statusLabels[row.status] ?? row.status,
      [labels.colRound]: row.currentRound != null ? row.currentRound : '—',
      [labels.colCapturedAt]: row.capturedAt ? formatDateTime(row.capturedAt, true, locale) : '—',
      [labels.colGps]: gpsDisplay,
      [labels.colApprover]: row.approverName || '—',
      [labels.colNotes]: row.notes || '—',
      [labels.colImageUrls]: imageUrlsDisplay,
    };
  });

  const summarySheet = xlsxModule.utils.json_to_sheet(summaryRows, { header: summaryHeaders });
  summarySheet['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 18 },
    { wch: 26 },
    { wch: 30 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
  ];

  const detailSheet = xlsxModule.utils.json_to_sheet(sheet2Rows, { header: detailHeaders });
  detailSheet['!cols'] = [
    { wch: 6 },
    { wch: 24 },
    { wch: 22 },
    { wch: 20 },
    { wch: 30 },
    { wch: 12 },
    { wch: 18 },
    { wch: 8 },
    { wch: 20 },
    { wch: 24 },
    { wch: 22 },
    { wch: 28 },
    { wch: 52 },
  ];

  const wb = xlsxModule.utils.book_new();
  xlsxModule.utils.book_append_sheet(wb, summarySheet, labels.sheetName);
  xlsxModule.utils.book_append_sheet(wb, detailSheet, labels.detailSheetName);
  return wb;
}
