'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Campaign, Location } from '@/domain/entities';
import { SubmissionStatus } from '@/domain/enums';
import { Button, buttonVariants } from '@/components/ui/button';
import { SelectMenu } from '@/components/ui/select-menu';
import { ProductMark } from '@/components/product-brand/product-brand';
import { cn, formatDate, formatDateTime } from '@/lib/utils';
import {
  getChecklistCategoryLabel,
  getSubmissionStatusLabel,
} from '@/lib/i18n/enum-presenters';
import { exportSingleCampaignExcelAction } from '@/features/reports/actions/report-actions';
import { ReportModeSwitcher } from '@/features/reports/components/multi-campaign-report-view';
import type {
  LocationAuditStat,
  ReportDetailRow,
  ReportDetailStatus,
} from '@/features/reports/lib/report-export';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Lock,
  MapPin,
  Printer,
  UserCheck,
} from 'lucide-react';

export type { LocationAuditStat, ReportDetailRow };

export interface ReportViewProps {
  campaign: Campaign;
  campaigns?: Campaign[];
  locations: Location[];
  locationStats?: Record<string, LocationAuditStat>;
  detailRows?: ReportDetailRow[];
  canExportExcel?: boolean;
  /** Reserved extension hook point for Task 6 (PRO Multi-Campaign mode tab). */
  canAccessMultiCampaign?: boolean;
  multiCampaignSlot?: React.ReactNode;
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

function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function ReportView({
  campaign,
  campaigns,
  locations,
  locationStats,
  detailRows = [],
  canExportExcel = false,
  canAccessMultiCampaign = false,
  multiCampaignSlot,
}: ReportViewProps) {
  const t = useTranslations('reports.view');
  const tRoles = useTranslations('roles');
  const locale = useLocale();
  const router = useRouter();

  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<{
    message: string;
    requiresUpgrade: boolean;
  } | null>(null);

  const campaignOptions = useMemo(() => {
    const list = campaigns && campaigns.length > 0 ? campaigns : [campaign];
    return list.map((item) => ({
      value: item.id,
      label: item.title,
      description: item.brandName,
    }));
  }, [campaigns, campaign]);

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

  const handleCampaignChange = (nextCampaignId: string) => {
    if (!nextCampaignId || nextCampaignId === campaign.id) return;
    router.push(`/reports?campaignId=${encodeURIComponent(nextCampaignId)}`);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = async () => {
    if (!canExportExcel || isExporting) return;

    setIsExporting(true);
    setExportError(null);

    try {
      const res = await exportSingleCampaignExcelAction(campaign.id, locale);
      if (!res.success || !res.base64 || !res.fileName) {
        if (res.errorCode === 'ERR_PLAN_UPGRADE_REQUIRED') {
          setExportError({
            message: t('exportErrorUpgradeRequired'),
            requiresUpgrade: true,
          });
        } else if (res.errorCode === 'ERR_FORBIDDEN' || res.errorCode === 'ERR_UNAUTHORIZED') {
          setExportError({
            message: t('exportErrorForbidden'),
            requiresUpgrade: false,
          });
        } else {
          setExportError({
            message: t('exportErrorGeneric'),
            requiresUpgrade: false,
          });
        }
        return;
      }

      const bytes = decodeBase64ToUint8Array(res.base64);
      const blob = new Blob([bytes.buffer as ArrayBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = res.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 1000);
    } catch {
      setExportError({
        message: t('exportErrorGeneric'),
        requiresUpgrade: false,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6" data-multi-campaign-enabled={canAccessMultiCampaign ? 'true' : 'false'}>
      {/* Action Toolbar (hidden when printing) */}
      <div className="flex flex-col gap-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ReportModeSwitcher
            mode="single"
            canAccessMultiCampaign={canAccessMultiCampaign}
            singleCampaignId={campaign.id}
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
              {t('title')}
            </h1>
            <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">{t('subtitle')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              disabled={!canExportExcel || isExporting}
              className="gap-1.5 h-9.5"
            >
              {isExporting ? (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--cust-muted,#52525b)]" />
              ) : canExportExcel ? (
                <Download className="h-4 w-4 text-emerald-700" />
              ) : (
                <Lock className="h-4 w-4 text-[var(--cust-muted,#52525b)]" />
              )}
              <span>{isExporting ? t('exportingExcel') : t('btnExportExcel')}</span>
              {!canExportExcel && (
                <span className="ml-0.5 rounded-full bg-[var(--cust-surface-2,#f1f1f3)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--cust-muted,#52525b)] border border-[var(--cust-border-strong,#e4e4e7)]">
                  {t('starterBadge')}
                </span>
              )}
            </Button>

            <Button size="sm" onClick={handlePrint} className="gap-1.5 h-9.5">
              <Printer className="h-4 w-4" />
              {t('btnPrint')}
            </Button>
          </div>
        </div>

        {/* Managed Campaign Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] px-4 py-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <label
              htmlFor="report-campaign-switcher"
              className="text-xs font-semibold text-[var(--cust-muted,#52525b)] shrink-0"
            >
              {t('campaignSwitcherLabel')}
            </label>
            <div className="w-full sm:max-w-sm">
              <SelectMenu
                id="report-campaign-switcher"
                size="sm"
                value={campaign.id}
                onValueChange={handleCampaignChange}
                options={campaignOptions}
                placeholder={t('campaignSwitcherPlaceholder')}
                aria-label={t('campaignSwitcherLabel')}
              />
            </div>
          </div>

          {canAccessMultiCampaign && multiCampaignSlot ? multiCampaignSlot : null}
        </div>

        {/* Starter+ Upgrade Banner for FREE campaign owner */}
        {!canExportExcel && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5">
              <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
              <div className="text-xs space-y-0.5">
                <p className="font-semibold">{t('upgradeBannerTitle')}</p>
                <p className="text-amber-800">{t('upgradeBannerDesc')}</p>
              </div>
            </div>
            <Link
              href="/settings/billing"
              className={cn(
                buttonVariants({ size: 'sm', variant: 'outline' }),
                'self-start sm:self-auto shrink-0 h-8 text-xs gap-1.5 bg-white border-amber-300 text-amber-950 hover:bg-amber-100/70'
              )}
            >
              <span>{t('upgradeCta')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {/* Runtime Action Error Banner */}
        {exportError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-700 shrink-0" />
              <span className="font-medium">{exportError.message}</span>
            </div>
            {exportError.requiresUpgrade && (
              <Link
                href="/settings/billing"
                className={cn(
                  buttonVariants({ size: 'sm', variant: 'outline' }),
                  'self-start sm:self-auto shrink-0 h-8 text-xs gap-1.5 bg-white border-rose-300 text-rose-900'
                )}
              >
                <span>{t('upgradeCta')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        )}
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
                                        {item.photos.map((photo, photoIdx) => {
                                          const photoSrc = photo.imageUrl || photo.thumbnailUrl || '';
                                          return (
                                            <figure
                                              key={`${item.checklistItemId}-photo-${photoIdx}`}
                                              className="rounded-lg border border-[var(--cust-border-strong,#e4e4e7)] overflow-hidden bg-[var(--cust-surface-2,#f1f1f3)] break-inside-avoid"
                                            >
                                              <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-100">
                                                {photoSrc ? (
                                                  <Image
                                                    src={photoSrc}
                                                    alt={t('photoAlt', {
                                                      title: item.checklistTitle,
                                                      index: photoIdx + 1,
                                                    })}
                                                    fill
                                                    unoptimized
                                                    loading="eager"
                                                    sizes="(max-width: 640px) 50vw, 33vw"
                                                    className="object-cover"
                                                  />
                                                ) : null}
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
                                          );
                                        })}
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
