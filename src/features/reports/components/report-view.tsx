'use client';

import React, { useMemo } from 'react';
import { Campaign, Location } from '@/domain/entities';
import { ChecklistCategory, SubmissionStatus } from '@/domain/enums';
import { Button } from '@/components/ui/button';
import { ProductMark } from '@/components/product-brand/product-brand';
import { formatDate, formatDateTime } from '@/lib/utils';
import {
  getChecklistCategoryLabel,
  getSubmissionStatusLabel,
} from '@/lib/i18n/enum-presenters';
import {
  buildReportExcelWorkbook,
  type LocationAuditStat,
  type ReportDetailRow,
  type ReportDetailStatus,
  type ReportExcelLabels,
} from '@/features/reports/lib/report-export';
import {
  Camera,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Printer,
  UserCheck,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

export type { LocationAuditStat, ReportDetailRow };

interface ReportViewProps {
  campaign: Campaign;
  locations: Location[];
  locationStats?: Record<string, LocationAuditStat>;
  detailRows?: ReportDetailRow[];
}

interface GroupedBoothSection {
  boothId: string;
  boothName: string;
  boothCode: string | null;
  items: ReportDetailRow[];
}

interface GroupedLocationSection {
  location: Location;
  booths: GroupedBoothSection[];
}

function getDetailStatusBadgeClass(status: ReportDetailStatus): string {
  switch (status) {
    case SubmissionStatus.APPROVED:
      return 'text-emerald-800 bg-emerald-50 border-emerald-200';
    case SubmissionStatus.SUBMITTED:
      return 'text-amber-800 bg-amber-50 border-amber-200';
    case SubmissionStatus.NEEDS_REVISION:
      return 'text-rose-800 bg-rose-50 border-rose-200';
    case SubmissionStatus.DRAFT:
    case 'NOT_SUBMITTED':
    default:
      return 'text-[var(--cust-muted,#52525b)] bg-[var(--cust-surface-2,#f1f1f3)] border-[var(--cust-border-strong,#e4e4e7)]';
  }
}

export function ReportView({
  campaign,
  locations,
  locationStats,
  detailRows = [],
}: ReportViewProps) {
  const t = useTranslations('reports.view');
  const tExcel = useTranslations('reports.excel');
  const tRoles = useTranslations('roles');
  const locale = useLocale();

  const summaryTotals = useMemo(() => {
    let totalBooths = 0;
    let totalChecklists = 0;
    let approvedChecklists = 0;

    for (const loc of locations) {
      const stat = locationStats?.[loc.id];
      if (!stat) continue;
      totalBooths += stat.boothCount;
      totalChecklists += stat.totalChecklists;
      approvedChecklists += stat.approvedCount;
    }

    const compliancePercent =
      totalChecklists > 0 ? Math.round((approvedChecklists / totalChecklists) * 100) : 0;

    return {
      totalBooths,
      totalChecklists,
      approvedChecklists,
      compliancePercent,
    };
  }, [locations, locationStats]);

  const groupedSections = useMemo<GroupedLocationSection[]>(() => {
    const rowsByLocation = new Map<string, ReportDetailRow[]>();
    for (const row of detailRows) {
      const existing = rowsByLocation.get(row.locationId);
      if (existing) {
        existing.push(row);
      } else {
        rowsByLocation.set(row.locationId, [row]);
      }
    }

    const sections: GroupedLocationSection[] = [];
    for (const loc of locations) {
      const locRows = rowsByLocation.get(loc.id) ?? [];
      if (locRows.length === 0) continue;

      const boothMap = new Map<string, GroupedBoothSection>();
      for (const row of locRows) {
        const existingBooth = boothMap.get(row.boothId);
        if (existingBooth) {
          existingBooth.items.push(row);
        } else {
          boothMap.set(row.boothId, {
            boothId: row.boothId,
            boothName: row.boothName,
            boothCode: row.boothCode,
            items: [row],
          });
        }
      }

      sections.push({
        location: loc,
        booths: Array.from(boothMap.values()),
      });
    }

    return sections;
  }, [locations, detailRows]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = async () => {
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

    const labels: ReportExcelLabels = {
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

    const XLSX = await import('xlsx');
    const wb = buildReportExcelWorkbook(
      campaign,
      locations,
      locationStats ?? {},
      detailRows,
      labels,
      XLSX,
      locale
    );
    XLSX.writeFile(
      wb,
      `EventGo_Report_${campaign.brandName}_${new Date().toISOString().split('T')[0]}.xlsx`
    );
  };

  return (
    <div className="space-y-6">
      {/* Action Toolbar (hidden when printing) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
            {t('title')}
          </h1>
          <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">{t('subtitle')}</p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <Button variant="outline" size="sm" onClick={handleExportExcel} className="gap-1.5 h-9.5">
            <Download className="h-4 w-4 text-emerald-700" />
            {t('btnExportExcel')}
          </Button>

          <Button size="sm" onClick={handlePrint} className="gap-1.5 h-9.5">
            <Printer className="h-4 w-4" />
            {t('btnPrint')}
          </Button>
        </div>
      </div>

      {/* Audit Document Canvas */}
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 sm:p-8 shadow-[var(--cust-shadow-card)] print:border-none print:shadow-none print:p-0 space-y-8 print:space-y-6">
        {/* Commercial Cover Metadata Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start border-b border-[var(--cust-border,#e4e4e7)] pb-6 gap-4 break-inside-avoid">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] flex items-center justify-center shrink-0">
                <ProductMark className="h-4.5 w-4.5" />
              </div>
              <span className="text-lg font-bold text-[var(--cust-fg,#18181b)] tracking-tight">
                EventGo Proof
              </span>
            </div>
            <p className="text-xs text-[var(--cust-muted,#52525b)]">{t('systemSub')}</p>
          </div>

          <div className="sm:text-right text-xs text-[var(--cust-muted,#52525b)] tabular-nums space-y-0.5">
            <p className="font-semibold text-[var(--cust-fg,#18181b)]">
              {t('reportCode', { code: campaign.id.substring(0, 8).toUpperCase() })}
            </p>
            <p>{t('issueDate', { date: formatDate(new Date(), locale) })}</p>
          </div>
        </div>

        {/* Campaign Executive Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] p-4 border border-[var(--cust-border,#e4e4e7)] text-xs break-inside-avoid">
          <div className="space-y-1.5">
            <div>
              <span className="text-[var(--cust-muted,#52525b)]">{t('campaignName')} </span>
              <strong className="text-[var(--cust-fg,#18181b)]">{campaign.title}</strong>
            </div>
            <div>
              <span className="text-[var(--cust-muted,#52525b)]">{t('brand')} </span>
              <strong className="text-[var(--cust-fg,#18181b)]">{campaign.brandName}</strong>
            </div>
            {campaign.companyName ? (
              <div>
                <span className="text-[var(--cust-muted,#52525b)]">{t('companyName')} </span>
                <strong className="text-[var(--cust-fg,#18181b)]">{campaign.companyName}</strong>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5 sm:text-right tabular-nums">
            <div>
              <span className="text-[var(--cust-muted,#52525b)]">{t('period')} </span>
              <strong className="text-[var(--cust-fg,#18181b)]">
                {formatDate(campaign.startDate, locale)} — {formatDate(campaign.endDate, locale)}
              </strong>
            </div>
            <div>
              <span className="text-[var(--cust-muted,#52525b)]">{t('totalScale')} </span>
              <strong className="text-[var(--cust-fg,#18181b)]">
                {t('scaleCount', { count: locations.length })}
              </strong>
              <span className="text-[var(--cust-muted,#52525b)]"> • </span>
              <span className="text-[var(--cust-muted,#52525b)]">{t('totalBoothsLabel')} </span>
              <strong className="text-[var(--cust-fg,#18181b)]">
                {t('boothCount', { count: summaryTotals.totalBooths })}
              </strong>
            </div>
            <div>
              <span className="text-[var(--cust-muted,#52525b)]">
                {t('overallComplianceLabel')}{' '}
              </span>
              <strong className="text-[var(--cust-fg,#18181b)]">
                {t('complianceRate', {
                  percent: summaryTotals.compliancePercent,
                  approved: summaryTotals.approvedChecklists,
                  total: summaryTotals.totalChecklists,
                })}
              </strong>
            </div>
          </div>
        </div>

        {/* Audit Verification Summary Table / Mobile Cards */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-[var(--cust-muted,#52525b)] uppercase tracking-wider">
            {t('tableTitle')}
          </h3>

          {/* Mobile Card List (< md, hidden on print) */}
          <div className="md:hidden print:hidden divide-y divide-[var(--cust-border,#e4e4e7)] rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-hidden">
            {locations.map((loc, idx) => {
              const stat = locationStats?.[loc.id] || {
                totalChecklists: 0,
                approvedCount: 0,
                boothCount: 0,
              };
              const isFullyApproved =
                stat.totalChecklists > 0 && stat.approvedCount >= stat.totalChecklists;
              const isInProgress =
                stat.approvedCount > 0 && stat.approvedCount < stat.totalChecklists;
              const hasNoChecklists = stat.totalChecklists === 0;

              return (
                <div
                  key={loc.id}
                  className="p-3.5 space-y-2 text-xs bg-[var(--cust-surface,#ffffff)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-[var(--cust-muted,#52525b)] mr-1.5">
                        #{idx + 1}
                      </span>
                      <span className="font-bold text-[var(--cust-fg,#18181b)]">{loc.name}</span>
                    </div>
                    {isFullyApproved ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 text-[10px]">
                        <CheckCircle2 className="h-3 w-3" />
                        {t('statusCompleted')}
                      </span>
                    ) : isInProgress ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 text-[10px]">
                        <Clock className="h-3 w-3" />
                        {t('statusInProgress', {
                          percent: Math.round((stat.approvedCount / stat.totalChecklists) * 100),
                        })}
                      </span>
                    ) : hasNoChecklists ? (
                      <span className="inline-flex items-center font-medium text-[var(--cust-muted,#52525b)] bg-[var(--cust-surface-2,#f1f1f3)] px-2 py-0.5 rounded-full text-[10px]">
                        {t('statusNoCriteria')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center font-medium text-rose-800 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200 text-[10px]">
                        {t('statusNotAccepted')}
                      </span>
                    )}
                  </div>
                  <p className="text-[var(--cust-muted,#52525b)]">
                    {loc.address}, {loc.city}
                  </p>
                  <p className="text-[11px] font-medium text-[var(--cust-fg,#18181b)] tabular-nums">
                    {stat.totalChecklists > 0
                      ? t('criteriaCount', {
                          approved: stat.approvedCount,
                          total: stat.totalChecklists,
                        })
                      : t('zeroCriteria')}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Desktop & Print Table */}
          <div className="hidden md:block print:block rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-hidden text-xs">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[var(--cust-surface-2,#f1f1f3)] border-b border-[var(--cust-border,#e4e4e7)] text-[var(--cust-fg,#18181b)] font-semibold">
                <tr>
                  <th className="p-3">{t('thIndex')}</th>
                  <th className="p-3">{t('thLocation')}</th>
                  <th className="p-3">{t('thAddress')}</th>
                  <th className="p-3">{t('thCriteria')}</th>
                  <th className="p-3 text-right">{t('thStatus')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cust-border,#e4e4e7)]">
                {locations.map((loc, idx) => {
                  const stat = locationStats?.[loc.id] || {
                    totalChecklists: 0,
                    approvedCount: 0,
                    boothCount: 0,
                  };
                  const isFullyApproved =
                    stat.totalChecklists > 0 && stat.approvedCount >= stat.totalChecklists;
                  const isInProgress =
                    stat.approvedCount > 0 && stat.approvedCount < stat.totalChecklists;
                  const hasNoChecklists = stat.totalChecklists === 0;

                  return (
                    <tr key={loc.id} className="hover:bg-[var(--cust-hover,#f0f0f3)]/40">
                      <td className="p-3 font-semibold text-[var(--cust-muted,#52525b)] tabular-nums">
                        #{idx + 1}
                      </td>
                      <td className="p-3 font-semibold text-[var(--cust-fg,#18181b)]">{loc.name}</td>
                      <td className="p-3 text-[var(--cust-muted,#52525b)]">
                        {loc.address}, {loc.city}
                      </td>
                      <td className="p-3 text-[var(--cust-fg,#18181b)] tabular-nums">
                        {stat.totalChecklists > 0
                          ? t('criteriaCount', {
                              approved: stat.approvedCount,
                              total: stat.totalChecklists,
                            })
                          : t('zeroCriteria')}
                      </td>
                      <td className="p-3 text-right">
                        {isFullyApproved ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 text-[11px]">
                            <CheckCircle2 className="h-3 w-3" />
                            {t('statusCompleted')}
                          </span>
                        ) : isInProgress ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200 text-[11px]">
                            <Clock className="h-3 w-3" />
                            {t('statusInProgress', {
                              percent: Math.round(
                                (stat.approvedCount / stat.totalChecklists) * 100
                              ),
                            })}
                          </span>
                        ) : hasNoChecklists ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--cust-muted,#52525b)] bg-[var(--cust-surface-2,#f1f1f3)] px-2.5 py-0.5 rounded-full text-[11px]">
                            {t('statusNoCriteria')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-rose-800 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200 text-[11px]">
                            {t('statusNotAccepted')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Evidence Photo Grid Grouped by Location -> Booth */}
        <div className="space-y-4">
          <h3 className="text-xs font-bold text-[var(--cust-muted,#52525b)] uppercase tracking-wider">
            {t('evidenceSectionTitle')}
          </h3>

          {groupedSections.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-6 text-center text-xs text-[var(--cust-muted,#52525b)]">
              {t('evidenceEmpty')}
            </div>
          ) : (
            <div className="space-y-6">
              {groupedSections.map((locSection, locIdx) => {
                const locStat = locationStats?.[locSection.location.id] || {
                  totalChecklists: 0,
                  approvedCount: 0,
                  boothCount: 0,
                };

                return (
                  <section
                    key={locSection.location.id}
                    className="rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] overflow-hidden"
                  >
                    <header className="bg-[var(--cust-surface-2,#f1f1f3)] px-4 py-3 border-b border-[var(--cust-border-strong,#e4e4e7)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[var(--cust-fg,#18181b)]">
                          #{locIdx + 1} — {locSection.location.name}
                        </p>
                        <p className="text-xs text-[var(--cust-muted,#52525b)]">
                          {locSection.location.address}, {locSection.location.city}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[var(--cust-fg,#18181b)] tabular-nums">
                        {t('criteriaCount', {
                          approved: locStat.approvedCount,
                          total: locStat.totalChecklists,
                        })}
                      </span>
                    </header>

                    <div className="divide-y divide-[var(--cust-border,#e4e4e7)]">
                      {locSection.booths.map((boothSection) => {
                        const boothApprovedCount = boothSection.items.filter(
                          (item) => item.status === SubmissionStatus.APPROVED
                        ).length;

                        return (
                          <div key={boothSection.boothId} className="p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <h4 className="text-xs font-bold text-[var(--cust-fg,#18181b)]">
                                  {boothSection.boothName}
                                </h4>
                                {boothSection.boothCode ? (
                                  <span className="text-[11px] font-medium text-[var(--cust-muted,#52525b)] bg-[var(--cust-surface-2,#f1f1f3)] px-2 py-0.5 rounded-md">
                                    {t('boothCodeBadge', { code: boothSection.boothCode })}
                                  </span>
                                ) : null}
                              </div>
                              <span className="text-[11px] font-semibold text-[var(--cust-muted,#52525b)] tabular-nums">
                                {t('boothProgress', {
                                  approved: boothApprovedCount,
                                  total: boothSection.items.length,
                                })}
                              </span>
                            </div>

                            <div className="space-y-3">
                              {boothSection.items.map((item) => {
                                const statusLabel =
                                  item.status === 'NOT_SUBMITTED'
                                    ? t('statusNotSubmitted')
                                    : getSubmissionStatusLabel(item.status, tRoles);
                                const categoryLabel = getChecklistCategoryLabel(
                                  item.checklistCategory,
                                  tRoles
                                );

                                return (
                                  <div
                                    key={item.checklistItemId}
                                    className="rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] p-3.5 space-y-2.5 break-inside-avoid bg-[var(--cust-surface,#ffffff)]"
                                  >
                                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                                      <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                                            {item.checklistTitle}
                                          </span>
                                          <span className="text-[10px] font-medium text-[var(--cust-muted,#52525b)] bg-[var(--cust-surface-2,#f1f1f3)] px-2 py-0.5 rounded-full">
                                            {categoryLabel}
                                          </span>
                                          <span className="text-[10px] font-medium text-[var(--cust-muted,#52525b)] border border-[var(--cust-border-strong,#e4e4e7)] px-2 py-0.5 rounded-full">
                                            {item.isRequired
                                              ? t('requiredBadge')
                                              : t('optionalBadge')}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                        {item.currentRound != null ? (
                                          <span className="text-[10px] font-semibold text-[var(--cust-fg,#18181b)] bg-[var(--cust-surface-2,#f1f1f3)] px-2 py-0.5 rounded-full tabular-nums">
                                            {t('roundBadge', { round: item.currentRound })}
                                          </span>
                                        ) : null}
                                        <span
                                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${getDetailStatusBadgeClass(
                                            item.status
                                          )}`}
                                        >
                                          {statusLabel}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--cust-muted,#52525b)] tabular-nums">
                                      {item.capturedAt ? (
                                        <span className="inline-flex items-center gap-1">
                                          <Clock className="h-3 w-3 shrink-0" />
                                          {t('capturedAtLabel', {
                                            time: formatDateTime(item.capturedAt, true, locale),
                                          })}
                                        </span>
                                      ) : null}
                                      {item.latitude != null && item.longitude != null ? (
                                        <span className="inline-flex items-center gap-1">
                                          <MapPin className="h-3 w-3 shrink-0" />
                                          {t('gpsLabel', {
                                            lat: item.latitude.toFixed(6),
                                            lng: item.longitude.toFixed(6),
                                          })}
                                        </span>
                                      ) : item.status !== 'NOT_SUBMITTED' ? (
                                        <span className="inline-flex items-center gap-1">
                                          <MapPin className="h-3 w-3 shrink-0" />
                                          {t('gpsMissing')}
                                        </span>
                                      ) : null}
                                      <span className="inline-flex items-center gap-1">
                                        <UserCheck className="h-3 w-3 shrink-0" />
                                        {item.approverName
                                          ? t('approverLabel', { name: item.approverName })
                                          : t('approverUnassigned')}
                                      </span>
                                    </div>

                                    {item.notes ? (
                                      <p className="text-[11px] text-[var(--cust-fg,#18181b)] bg-[var(--cust-surface-2,#f1f1f3)] rounded-lg px-2.5 py-1.5">
                                        <span className="font-semibold text-[var(--cust-muted,#52525b)]">
                                          {t('notesLabel')}{' '}
                                        </span>
                                        {item.notes}
                                      </p>
                                    ) : null}

                                    {item.photos.length > 0 ? (
                                      <div className="grid grid-cols-2 sm:grid-cols-3 print:grid-cols-3 gap-2.5 pt-1">
                                        {item.photos.map((photo, photoIdx) => (
                                          <figure
                                            key={`${item.checklistItemId}-photo-${photoIdx}`}
                                            className="rounded-lg border border-[var(--cust-border-strong,#e4e4e7)] overflow-hidden bg-[var(--cust-surface-2,#f1f1f3)] break-inside-avoid"
                                          >
                                            <div className="aspect-[4/3] w-full overflow-hidden bg-zinc-100">
                                              {/* eslint-disable-next-line @next/next/no-img-element */}
                                              <img
                                                src={photo.imageUrl || photo.thumbnailUrl || undefined}
                                                alt={t('photoAlt', {
                                                  title: item.checklistTitle,
                                                  index: photoIdx + 1,
                                                })}
                                                className="h-full w-full object-cover"
                                              />
                                            </div>
                                            {(photo.capturedAt ||
                                              (photo.latitude != null &&
                                                photo.longitude != null)) && (
                                              <figcaption className="px-2 py-1 text-[10px] text-[var(--cust-muted,#52525b)] tabular-nums truncate">
                                                {photo.capturedAt
                                                  ? formatDateTime(photo.capturedAt, true, locale)
                                                  : ''}
                                                {photo.capturedAt &&
                                                photo.latitude != null &&
                                                photo.longitude != null
                                                  ? ' • '
                                                  : ''}
                                                {photo.latitude != null && photo.longitude != null
                                                  ? `${photo.latitude.toFixed(5)}, ${photo.longitude.toFixed(5)}`
                                                  : ''}
                                              </figcaption>
                                            )}
                                          </figure>
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--cust-border-strong,#e4e4e7)] px-3 py-2 text-[11px] text-[var(--cust-muted,#52525b)]">
                                        <Camera className="h-3.5 w-3.5 shrink-0" />
                                        <span>{t('noPhotoSubmitted')}</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {/* Signature Block */}
        <div className="grid grid-cols-2 gap-8 pt-8 border-t border-[var(--cust-border,#e4e4e7)] text-center text-xs break-inside-avoid">
          <div className="space-y-12">
            <p className="font-bold text-[var(--cust-fg,#18181b)]">{t('agencyRep')}</p>
            <p className="text-[var(--cust-muted,#52525b)] italic">{t('signNote')}</p>
          </div>
          <div className="space-y-12">
            <p className="font-bold text-[var(--cust-fg,#18181b)]">{t('clientRep')}</p>
            <p className="text-[var(--cust-muted,#52525b)] italic">{t('signNote')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
