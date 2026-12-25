import type * as XLSX from 'xlsx';
import type { MultiCampaignReportResult } from '@/application/use-cases/reports/get-multi-campaign-report';
import { CampaignStatus } from '@/domain/enums';
import { formatDate } from '@/lib/utils';

export interface MultiCampaignExcelLabels {
  sheetCampaignSummary: string;
  sheetLocationRollup: string;
  colSTT: string;
  colCampaign: string;
  colBrand: string;
  colCompany: string;
  colStatus: string;
  colStartDate: string;
  colEndDate: string;
  colLocationCount: string;
  colBoothCount: string;
  colPassed: string;
  colCompliance: string;
  colLocation: string;
  colCity: string;
  campaignStatusLabels: Record<CampaignStatus, string>;
}

/**
 * Builds the 2-sheet Multi-Campaign Excel workbook containing Sheet 1 (Campaign Summary)
 * and Sheet 2 (Location Rollup) with localized column headers and readable widths.
 */
export function buildMultiCampaignExcelWorkbook(
  report: MultiCampaignReportResult,
  labels: MultiCampaignExcelLabels,
  xlsxModule: typeof XLSX,
  locale = 'vi'
): XLSX.WorkBook {
  const campaignHeaders = [
    labels.colSTT,
    labels.colCampaign,
    labels.colBrand,
    labels.colCompany,
    labels.colStatus,
    labels.colStartDate,
    labels.colEndDate,
    labels.colLocationCount,
    labels.colBoothCount,
    labels.colPassed,
    labels.colCompliance,
  ];

  const campaignSheetRows = report.campaignRows.map((row, idx) => ({
    [labels.colSTT]: idx + 1,
    [labels.colCampaign]: row.title,
    [labels.colBrand]: row.brandName,
    [labels.colCompany]: row.companyName,
    [labels.colStatus]: labels.campaignStatusLabels[row.status] ?? row.status,
    [labels.colStartDate]: formatDate(row.startDate, locale),
    [labels.colEndDate]: formatDate(row.endDate, locale),
    [labels.colLocationCount]: row.locationCount,
    [labels.colBoothCount]: row.boothCount,
    [labels.colPassed]: `${row.approvedChecklists}/${row.totalChecklists}`,
    [labels.colCompliance]: `${row.compliancePercent}%`,
  }));

  const locationHeaders = [
    labels.colSTT,
    labels.colCampaign,
    labels.colBrand,
    labels.colLocation,
    labels.colCity,
    labels.colBoothCount,
    labels.colPassed,
    labels.colCompliance,
  ];

  const locationSheetRows = report.locationRows.map((row, idx) => ({
    [labels.colSTT]: idx + 1,
    [labels.colCampaign]: row.campaignTitle,
    [labels.colBrand]: row.brandName,
    [labels.colLocation]: row.locationName,
    [labels.colCity]: row.city,
    [labels.colBoothCount]: row.boothCount,
    [labels.colPassed]: `${row.approvedChecklists}/${row.totalChecklists}`,
    [labels.colCompliance]: `${row.compliancePercent}%`,
  }));

  const campaignSheet = xlsxModule.utils.json_to_sheet(campaignSheetRows, {
    header: campaignHeaders,
  });
  campaignSheet['!cols'] = [
    { wch: 6 },
    { wch: 30 },
    { wch: 18 },
    { wch: 24 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
  ];

  const locationSheet = xlsxModule.utils.json_to_sheet(locationSheetRows, {
    header: locationHeaders,
  });
  locationSheet['!cols'] = [
    { wch: 6 },
    { wch: 30 },
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
  ];

  const wb = xlsxModule.utils.book_new();
  xlsxModule.utils.book_append_sheet(wb, campaignSheet, labels.sheetCampaignSummary);
  xlsxModule.utils.book_append_sheet(wb, locationSheet, labels.sheetLocationRollup);
  return wb;
}
