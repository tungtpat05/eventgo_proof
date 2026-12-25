'use server';

import * as XLSX from 'xlsx';
import { getTranslations } from 'next-intl/server';
import { z } from 'zod';
import { requireCampaignManager } from '@/application/authorization/campaign-access';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import {
  loadSingleCampaignReportData,
  type SingleCampaignReportData,
} from '@/application/use-cases/reports/get-single-campaign-report';
import { getEffectiveUserPlanTierUseCase } from '@/application/use-cases/subscriptions/plan-entitlement';
import { PlanFeature, hasPlanFeature, type Campaign, type Location } from '@/domain/entities';
import {
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
} from '@/domain/errors';
import {
  CampaignRole,
  ChecklistCategory,
  SubmissionStatus,
  SubscriptionPlanTier,
} from '@/domain/enums';
import {
  buildReportExcelWorkbook,
  type LocationAuditStat,
  type ReportDetailRow,
  type ReportDetailStatus,
  type ReportExcelLabels,
} from '@/features/reports/lib/report-export';
import { defaultLocale, isValidLocale, type Locale } from '@/i18n/config';
import { SupabaseCampaignRepository } from '@/infrastructure/repositories/supabase-campaign-repository';
import { formatActionError } from '@/lib/action-error';
import {
  getChecklistCategoryLabel,
  getSubmissionStatusLabel,
} from '@/lib/i18n/enum-presenters';

export interface ExportExcelActionResult {
  success: boolean;
  fileName?: string;
  base64?: string;
  error?: string;
  errorCode?: string;
  requiredPlan?: SubscriptionPlanTier;
}

export interface ExportSingleCampaignExcelDeps {
  getCurrentUserId: () => Promise<string | null>;
  requireManager: (campaignId: string) => Promise<void>;
  findCampaignById: (campaignId: string) => Promise<Campaign | null>;
  getEffectiveOwnerPlanTier: (ownerId: string) => Promise<SubscriptionPlanTier>;
  loadReportData: (campaign: Campaign) => Promise<SingleCampaignReportData>;
  getExcelLabels: (locale: Locale) => Promise<ReportExcelLabels>;
  buildWorkbook?: (
    campaign: Campaign,
    locations: Location[],
    locationStats: Record<string, LocationAuditStat>,
    detailRows: ReportDetailRow[],
    labels: ReportExcelLabels,
    locale: string
  ) => XLSX.WorkBook;
  writeWorkbookBase64?: (wb: XLSX.WorkBook) => string;
}

const exportInputSchema = z.object({
  campaignId: z.string().trim().min(1),
});

async function resolveExcelLabels(locale: Locale): Promise<ReportExcelLabels> {
  const [tExcel, tRoles] = await Promise.all([
    getTranslations({ locale, namespace: 'reports.excel' }),
    getTranslations({ locale, namespace: 'roles' }),
  ]);

  const categoryLabels: Record<ChecklistCategory, string> = {
    [ChecklistCategory.STRUCTURE]: getChecklistCategoryLabel(ChecklistCategory.STRUCTURE, tRoles),
    [ChecklistCategory.BRANDING]: getChecklistCategoryLabel(ChecklistCategory.BRANDING, tRoles),
    [ChecklistCategory.POSM]: getChecklistCategoryLabel(ChecklistCategory.POSM, tRoles),
    [ChecklistCategory.STAFFING]: getChecklistCategoryLabel(ChecklistCategory.STAFFING, tRoles),
    [ChecklistCategory.CONDITION]: getChecklistCategoryLabel(ChecklistCategory.CONDITION, tRoles),
    [ChecklistCategory.OTHER]: getChecklistCategoryLabel(ChecklistCategory.OTHER, tRoles),
  };

  const statusLabels: Record<ReportDetailStatus, string> = {
    [SubmissionStatus.DRAFT]: getSubmissionStatusLabel(SubmissionStatus.DRAFT, tRoles),
    [SubmissionStatus.SUBMITTED]: getSubmissionStatusLabel(SubmissionStatus.SUBMITTED, tRoles),
    [SubmissionStatus.NEEDS_REVISION]: getSubmissionStatusLabel(
      SubmissionStatus.NEEDS_REVISION,
      tRoles
    ),
    [SubmissionStatus.APPROVED]: getSubmissionStatusLabel(SubmissionStatus.APPROVED, tRoles),
    NOT_SUBMITTED: tExcel('statusNotSubmitted'),
  };

  return {
    sheetName: tExcel('sheetName'),
    detailSheetName: tExcel('detailSheetName'),
    colSTT: tExcel('colSTT'),
    colCampaign: tExcel('colCampaign'),
    colBrand: tExcel('colBrand'),
    colBoothName: tExcel('colBoothName'),
    colAddress: tExcel('colAddress'),
    colCity: tExcel('colCity'),
    colDeadline: tExcel('colDeadline'),
    colPassed: tExcel('colPassed'),
    colStatus: tExcel('colStatus'),
    statusNotConfigured: tExcel('statusNotConfigured'),
    statusExcelCompleted: tExcel('statusExcelCompleted'),
    formatStatusInProgress: ({ percent, approved, total }) =>
      tExcel('statusExcelInProgress', { percent, approved, total }),
    statusExcelNoCriteria: tExcel('statusExcelNoCriteria'),
    colLocation: tExcel('colLocation'),
    colBooth: tExcel('colBooth'),
    colCategory: tExcel('colCategory'),
    colChecklist: tExcel('colChecklist'),
    colRequired: tExcel('colRequired'),
    colDetailStatus: tExcel('colDetailStatus'),
    colRound: tExcel('colRound'),
    colCapturedAt: tExcel('colCapturedAt'),
    colGps: tExcel('colGps'),
    colApprover: tExcel('colApprover'),
    colNotes: tExcel('colNotes'),
    colImageUrls: tExcel('colImageUrls'),
    requiredYes: tExcel('requiredYes'),
    requiredNo: tExcel('requiredNo'),
    categoryLabels,
    statusLabels,
  };
}

function sanitizeFilenameSegment(value: string): string {
  const sanitized = value.trim().replace(/[\\/:*?"<>|\s]+/g, '_');
  return sanitized.length > 0 ? sanitized : 'Campaign';
}

export async function exportSingleCampaignExcelWithDeps(
  campaignId: string,
  locale: string,
  deps: ExportSingleCampaignExcelDeps
): Promise<ExportExcelActionResult> {
  try {
    const parsed = exportInputSchema.parse({ campaignId });
    const safeLocale: Locale = isValidLocale(locale) ? locale : defaultLocale;

    const userId = await deps.getCurrentUserId();
    if (!userId) {
      return {
        success: false,
        errorCode: 'ERR_UNAUTHORIZED',
        error: 'Chưa xác thực người dùng. Vui lòng đăng nhập lại.',
      };
    }

    await deps.requireManager(parsed.campaignId);

    const campaign = await deps.findCampaignById(parsed.campaignId);
    if (!campaign) {
      return {
        success: false,
        errorCode: 'ERR_NOT_FOUND',
        error: 'Không tìm thấy chiến dịch.',
      };
    }

    if (campaign.currentUserRole !== CampaignRole.MANAGER) {
      return {
        success: false,
        errorCode: 'ERR_FORBIDDEN',
        error: 'Chỉ Manager của chiến dịch mới được thực hiện hành động này.',
      };
    }

    const ownerPlanTier = await deps.getEffectiveOwnerPlanTier(campaign.createdBy);
    if (!hasPlanFeature(ownerPlanTier, PlanFeature.EXCEL_2SHEET_EXPORT)) {
      return {
        success: false,
        errorCode: 'ERR_PLAN_UPGRADE_REQUIRED',
        requiredPlan: SubscriptionPlanTier.STARTER,
        error: 'Gói hiện tại chưa hỗ trợ xuất báo cáo Excel 2 sheet.',
      };
    }

    const [reportData, labels] = await Promise.all([
      deps.loadReportData(campaign),
      deps.getExcelLabels(safeLocale),
    ]);

    const buildWorkbook =
      deps.buildWorkbook ??
      ((camp, locs, stats, rows, excelLabels, activeLocale) =>
        buildReportExcelWorkbook(camp, locs, stats, rows, excelLabels, XLSX, activeLocale));

    const writeWorkbookBase64 =
      deps.writeWorkbookBase64 ??
      ((wb) => XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }) as string);

    const workbook = buildWorkbook(
      campaign,
      reportData.locations,
      reportData.locationStats,
      reportData.detailRows,
      labels,
      safeLocale
    );

    const base64 = writeWorkbookBase64(workbook);
    const dateStamp = new Date().toISOString().split('T')[0];
    const fileName = `EventGo_Report_${sanitizeFilenameSegment(campaign.brandName)}_${dateStamp}.xlsx`;

    return {
      success: true,
      fileName,
      base64,
    };
  } catch (err: unknown) {
    if (err instanceof AuthenticationError) {
      return {
        success: false,
        errorCode: 'ERR_UNAUTHORIZED',
        error: err.message,
      };
    }
    if (err instanceof AuthorizationError) {
      return {
        success: false,
        errorCode: 'ERR_FORBIDDEN',
        error: err.message,
      };
    }
    if (err instanceof NotFoundError) {
      return {
        success: false,
        errorCode: 'ERR_NOT_FOUND',
        error: err.message,
      };
    }
    const formatted = formatActionError(err, 'ERR_UNKNOWN');
    return {
      success: false,
      errorCode: formatted.errorCode,
      error: formatted.error,
    };
  }
}

export async function exportSingleCampaignExcelAction(
  campaignId: string,
  locale: string
): Promise<ExportExcelActionResult> {
  return exportSingleCampaignExcelWithDeps(campaignId, locale, {
    getCurrentUserId: async () => {
      const session = await getCurrentUserSession();
      return session?.user?.id ?? null;
    },
    requireManager: requireCampaignManager,
    findCampaignById: async (id) => {
      const repo = new SupabaseCampaignRepository();
      return repo.findById(id);
    },
    getEffectiveOwnerPlanTier: (ownerId) => getEffectiveUserPlanTierUseCase(ownerId),
    loadReportData: loadSingleCampaignReportData,
    getExcelLabels: resolveExcelLabels,
  });
}
