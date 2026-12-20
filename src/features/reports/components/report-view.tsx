'use client';

import React from 'react';
import { Campaign, Location } from '@/domain/entities';
import { Button } from '@/components/ui/button';
import { ProductMark } from '@/components/product-brand/product-brand';
import { formatDate } from '@/lib/utils';
import { Clock, Download, CheckCircle2, Printer } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';

export interface LocationAuditStat {
  totalChecklists: number;
  approvedCount: number;
  boothCount: number;
}

interface ReportViewProps {
  campaign: Campaign;
  locations: Location[];
  locationStats?: Record<string, LocationAuditStat>;
}

export function ReportView({ campaign, locations, locationStats }: ReportViewProps) {
  const t = useTranslations('reports.view');
  const tExcel = useTranslations('reports.excel');
  const locale = useLocale();

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = async () => {
    const data = locations.map((loc, idx) => {
      const stat = locationStats?.[loc.id] || { totalChecklists: 0, approvedCount: 0, boothCount: 0 };
      let statusText = tExcel('statusNotConfigured');
      if (stat.totalChecklists > 0) {
        if (stat.approvedCount >= stat.totalChecklists) {
          statusText = tExcel('statusExcelCompleted');
        } else {
          statusText = tExcel('statusExcelInProgress', {
            percent: Math.round((stat.approvedCount / stat.totalChecklists) * 100),
            approved: stat.approvedCount,
            total: stat.totalChecklists,
          });
        }
      } else {
        statusText = tExcel('statusExcelNoCriteria');
      }

      return {
        [tExcel('colSTT')]: idx + 1,
        [tExcel('colCampaign')]: campaign.title,
        [tExcel('colBrand')]: campaign.brandName,
        [tExcel('colBoothName')]: loc.name,
        [tExcel('colAddress')]: loc.address,
        [tExcel('colCity')]: loc.city,
        [tExcel('colDeadline')]: loc.deadline ? formatDate(loc.deadline, locale) : '—',
        [tExcel('colPassed')]: `${stat.approvedCount}/${stat.totalChecklists}`,
        [tExcel('colStatus')]: statusText,
      };
    });

    const XLSX = await import('xlsx');
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tExcel('sheetName'));
    XLSX.writeFile(wb, `EventGo_Report_${campaign.brandName}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Action Toolbar (hidden when printing) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
            {t('title')}
          </h1>
          <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">
            {t('subtitle')}
          </p>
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
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 sm:p-8 shadow-[var(--cust-shadow-card)] print:border-none print:shadow-none print:p-0 space-y-8">
        {/* Document Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start border-b border-[var(--cust-border,#e4e4e7)] pb-6 gap-4">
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

          <div className="sm:text-right text-xs text-[var(--cust-muted,#52525b)] tabular-nums">
            <p className="font-semibold text-[var(--cust-fg,#18181b)]">
              {t('reportCode', { code: campaign.id.substring(0, 8).toUpperCase() })}
            </p>
            <p>{t('issueDate', { date: formatDate(new Date(), locale) })}</p>
          </div>
        </div>

        {/* Campaign Executive Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] p-4 border border-[var(--cust-border,#e4e4e7)] text-xs">
          <div className="space-y-1.5">
            <div>
              <span className="text-[var(--cust-muted,#52525b)]">{t('campaignName')} </span>
              <strong className="text-[var(--cust-fg,#18181b)]">{campaign.title}</strong>
            </div>
            <div>
              <span className="text-[var(--cust-muted,#52525b)]">{t('brand')} </span>
              <strong className="text-[var(--cust-fg,#18181b)]">{campaign.brandName}</strong>
            </div>
          </div>

          <div className="space-y-1.5 sm:text-right">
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
            </div>
          </div>
        </div>

        {/* Audit Verification Table / Mobile Cards */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-[var(--cust-muted,#52525b)] uppercase tracking-wider">
            {t('tableTitle')}
          </h3>

          {/* Mobile Card List (< md, hidden on print) */}
          <div className="md:hidden print:hidden divide-y divide-[var(--cust-border,#e4e4e7)] rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-hidden">
            {locations.map((loc, idx) => {
              const stat = locationStats?.[loc.id] || { totalChecklists: 0, approvedCount: 0, boothCount: 0 };
              const isFullyApproved = stat.totalChecklists > 0 && stat.approvedCount >= stat.totalChecklists;
              const isInProgress = stat.approvedCount > 0 && stat.approvedCount < stat.totalChecklists;
              const hasNoChecklists = stat.totalChecklists === 0;

              return (
                <div key={loc.id} className="p-3.5 space-y-2 text-xs bg-[var(--cust-surface,#ffffff)]">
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
                        {t('statusInProgress', { percent: Math.round((stat.approvedCount / stat.totalChecklists) * 100) })}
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
                      ? t('criteriaCount', { approved: stat.approvedCount, total: stat.totalChecklists })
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
                  const stat = locationStats?.[loc.id] || { totalChecklists: 0, approvedCount: 0, boothCount: 0 };
                  const isFullyApproved = stat.totalChecklists > 0 && stat.approvedCount >= stat.totalChecklists;
                  const isInProgress = stat.approvedCount > 0 && stat.approvedCount < stat.totalChecklists;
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
                          ? t('criteriaCount', { approved: stat.approvedCount, total: stat.totalChecklists })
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
                            {t('statusInProgress', { percent: Math.round((stat.approvedCount / stat.totalChecklists) * 100) })}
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

        {/* Signature Block */}
        <div className="grid grid-cols-2 gap-8 pt-8 border-t border-[var(--cust-border,#e4e4e7)] text-center text-xs">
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
