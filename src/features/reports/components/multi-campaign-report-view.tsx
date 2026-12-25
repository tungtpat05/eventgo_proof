'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import type {
  MultiCampaignFilterInput,
  MultiCampaignReportResult,
} from '@/application/use-cases/reports/get-multi-campaign-report';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { CheckboxControl } from '@/components/ui/checkbox-control';
import { Input } from '@/components/ui/input';
import { SelectMenu } from '@/components/ui/select-menu';
import { ProductMark } from '@/components/product-brand/product-brand';
import { StatusBadge } from '@/components/shared/status-badge';
import { exportMultiCampaignExcelAction } from '@/features/reports/actions/report-actions';
import { cn, formatDate } from '@/lib/utils';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Printer,
  RotateCcw,
  Sparkles,
  Store,
} from 'lucide-react';

export interface MultiCampaignFiltersState {
  brand: string;
  status: 'ALL' | 'ACTIVE' | 'COMPLETED';
  from: string;
  to: string;
  campaignIds: string[];
}

export interface ReportModeSwitcherProps {
  mode: 'single' | 'multi';
  canAccessMultiCampaign: boolean;
  singleCampaignId?: string;
}

export function ReportModeSwitcher({
  mode,
  canAccessMultiCampaign,
  singleCampaignId,
}: ReportModeSwitcherProps) {
  const t = useTranslations('reports.modeSwitcher');

  const singleHref = singleCampaignId
    ? `/reports?campaignId=${encodeURIComponent(singleCampaignId)}`
    : '/reports';
  const multiHref = '/reports?mode=multi';

  return (
    <nav
      aria-label={t('ariaLabel')}
      className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-1 print:hidden"
    >
      <Link
        href={singleHref}
        aria-current={mode === 'single' ? 'page' : undefined}
        className={cn(
          'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
          mode === 'single'
            ? 'bg-[var(--cust-primary,#18181b)] text-white shadow-2xs'
            : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-item-hover,#f1f1f3)] hover:text-[var(--cust-fg,#18181b)]'
        )}
      >
        <BarChart3 className="h-3.5 w-3.5 shrink-0" />
        <span>{t('singleTab')}</span>
      </Link>

      <Link
        href={multiHref}
        aria-current={mode === 'multi' ? 'page' : undefined}
        className={cn(
          'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
          mode === 'multi'
            ? 'bg-[var(--cust-primary,#18181b)] text-white shadow-2xs'
            : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-item-hover,#f1f1f3)] hover:text-[var(--cust-fg,#18181b)]'
        )}
      >
        {!canAccessMultiCampaign ? (
          <Lock className="h-3.5 w-3.5 shrink-0 opacity-80" />
        ) : (
          <Layers className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{t('multiTab')}</span>
        <Badge
          variant="lime"
          className="px-1.5 py-0 text-[10px] leading-4 tracking-wide"
        >
          {t('proBadge')}
        </Badge>
      </Link>
    </nav>
  );
}

export interface MultiCampaignLockedViewProps {
  singleCampaignId?: string;
}

export function MultiCampaignLockedView({
  singleCampaignId,
}: MultiCampaignLockedViewProps) {
  const t = useTranslations('reports.multi');

  const singleHref = singleCampaignId
    ? `/reports?campaignId=${encodeURIComponent(singleCampaignId)}`
    : '/reports';

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <ReportModeSwitcher
          mode="multi"
          canAccessMultiCampaign={false}
          singleCampaignId={singleCampaignId}
        />
      </div>

      <div className="rounded-2xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-6 sm:p-10 shadow-[var(--cust-shadow-card)]">
        <div className="max-w-2xl space-y-5">
          <div className="inline-flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] flex items-center justify-center shrink-0">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <Badge variant="lime">{t('lockedBadge')}</Badge>
          </div>

          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
              {t('lockedTitle')}
            </h1>
            <p className="text-sm text-[var(--cust-muted,#52525b)] leading-relaxed">
              {t('lockedDesc')}
            </p>
          </div>

          <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--cust-fg,#18181b)]">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>{t('lockedFeature1')}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>{t('lockedFeature2')}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>{t('lockedFeature3')}</span>
            </li>
          </ul>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/settings/billing"
              className={cn(buttonVariants({ variant: 'brand', size: 'default' }), 'gap-2')}
            >
              <span>{t('lockedUpgradeCta')}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={singleHref}
              className={buttonVariants({ variant: 'outline', size: 'default' })}
            >
              {t('lockedBackToSingle')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildMultiReportHref(filters: MultiCampaignFiltersState): string {
  const params = new URLSearchParams();
  params.set('mode', 'multi');
  if (filters.brand && filters.brand !== 'ALL') {
    params.set('brand', filters.brand);
  }
  if (filters.status && filters.status !== 'ALL') {
    params.set('status', filters.status);
  }
  if (filters.from.trim()) {
    params.set('from', filters.from.trim());
  }
  if (filters.to.trim()) {
    params.set('to', filters.to.trim());
  }
  if (filters.campaignIds.length > 0) {
    params.set('campaignIds', filters.campaignIds.join(','));
  }
  return `/reports?${params.toString()}`;
}

export function sanitizeEligibleCampaignIds(
  campaignIds: string[],
  eligibleCampaigns: readonly { id: string }[]
): string[] {
  const eligibleIdSet = new Set(eligibleCampaigns.map((c) => c.id));
  return campaignIds.filter((id) => eligibleIdSet.has(id));
}

export function buildMultiCampaignExportInput(
  initialFilters: MultiCampaignFiltersState,
  sanitizedCampaignIds: string[]
): MultiCampaignFilterInput {
  return {
    brandName:
      initialFilters.brand && initialFilters.brand !== 'ALL'
        ? initialFilters.brand
        : undefined,
    status: initialFilters.status,
    dateFrom: initialFilters.from || undefined,
    dateTo: initialFilters.to || undefined,
    campaignIds:
      sanitizedCampaignIds.length > 0 ? sanitizedCampaignIds : undefined,
  };
}

export interface MultiCampaignReportViewProps {
  report: MultiCampaignReportResult;
  initialFilters: MultiCampaignFiltersState;
  canAccessMultiCampaign?: boolean;
  singleCampaignId?: string;
}

export function MultiCampaignReportView({
  report,
  initialFilters,
  canAccessMultiCampaign = true,
  singleCampaignId,
}: MultiCampaignReportViewProps) {
  const t = useTranslations('reports.multi');
  const tRoles = useTranslations('roles');
  const locale = useLocale();
  const router = useRouter();

  const sanitizedInitialCampaignIds = useMemo(
    () => sanitizeEligibleCampaignIds(initialFilters.campaignIds, report.eligibleCampaigns),
    [initialFilters.campaignIds, report.eligibleCampaigns]
  );

  const [draftFilters, setDraftFilters] = useState<MultiCampaignFiltersState>(() => ({
    ...initialFilters,
    campaignIds: sanitizedInitialCampaignIds,
  }));
  const [explicitSelection, setExplicitSelection] = useState(
    sanitizedInitialCampaignIds.length > 0
  );
  const [campaignsOpen, setCampaignsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<{
    message: string;
    requiresUpgrade: boolean;
  } | null>(null);

  const brandOptions = useMemo(
    () => [
      { value: 'ALL', label: t('filterBrandAll') },
      ...report.availableBrands.map((brand) => ({
        value: brand,
        label: brand,
      })),
    ],
    [report.availableBrands, t]
  );

  const statusOptions = useMemo(
    () => [
      { value: 'ALL', label: t('filterStatusAll') },
      { value: 'ACTIVE', label: tRoles('campaignStatus.ACTIVE') },
      { value: 'COMPLETED', label: tRoles('campaignStatus.COMPLETED') },
    ],
    [t, tRoles]
  );

  const campaignSelectionSummary = useMemo(() => {
    const total = report.eligibleCampaigns.length;
    if (!explicitSelection) {
      return t('filterCampaignsAll', { count: total });
    }
    return t('filterCampaignsSelected', {
      selected: draftFilters.campaignIds.length,
      total,
    });
  }, [explicitSelection, draftFilters.campaignIds.length, report.eligibleCampaigns.length, t]);

  const hasActiveFilters = Boolean(
    initialFilters.brand !== 'ALL' ||
      initialFilters.status !== 'ALL' ||
      initialFilters.from ||
      initialFilters.to ||
      initialFilters.campaignIds.length > 0
  );

  const navigateWithFilters = (nextFilters: MultiCampaignFiltersState) => {
    router.push(buildMultiReportHref(nextFilters));
  };

  const resolveNavigationCampaignIds = () =>
    explicitSelection && draftFilters.campaignIds.length === 0
      ? sanitizedInitialCampaignIds
      : draftFilters.campaignIds;

  const handleBrandChange = (brand: string) => {
    const next: MultiCampaignFiltersState = {
      ...draftFilters,
      brand,
      campaignIds: resolveNavigationCampaignIds(),
    };
    setDraftFilters(next);
    navigateWithFilters(next);
  };

  const handleStatusChange = (statusValue: string) => {
    const status: MultiCampaignFiltersState['status'] =
      statusValue === 'ACTIVE' || statusValue === 'COMPLETED' ? statusValue : 'ALL';
    const next: MultiCampaignFiltersState = {
      ...draftFilters,
      status,
      campaignIds: resolveNavigationCampaignIds(),
    };
    setDraftFilters(next);
    navigateWithFilters(next);
  };

  const handleToggleCampaign = (campaignId: string, checked: boolean) => {
    if (!explicitSelection) {
      setExplicitSelection(true);
      const nextIds = checked
        ? report.eligibleCampaigns.map((item) => item.id)
        : report.eligibleCampaigns
            .filter((item) => item.id !== campaignId)
            .map((item) => item.id);
      setDraftFilters((prev) => ({
        ...prev,
        campaignIds: nextIds,
      }));
      return;
    }

    setDraftFilters((prev) => {
      const currentSet = new Set(prev.campaignIds);
      if (checked) {
        currentSet.add(campaignId);
      } else {
        currentSet.delete(campaignId);
      }
      return {
        ...prev,
        campaignIds: Array.from(currentSet),
      };
    });
  };

  const handleSelectAllCampaigns = () => {
    setExplicitSelection(false);
    setDraftFilters((prev) => ({
      ...prev,
      campaignIds: [],
    }));
  };

  const handleClearCampaigns = () => {
    setExplicitSelection(true);
    setDraftFilters((prev) => ({
      ...prev,
      campaignIds: [],
    }));
  };

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    if (explicitSelection && draftFilters.campaignIds.length === 0) {
      return;
    }
    setCampaignsOpen(false);
    const normalizedFilters: MultiCampaignFiltersState =
      explicitSelection &&
      draftFilters.campaignIds.length === report.eligibleCampaigns.length
        ? { ...draftFilters, campaignIds: [] }
        : draftFilters;
    navigateWithFilters(normalizedFilters);
  };

  const handleResetFilters = () => {
    const reset: MultiCampaignFiltersState = {
      brand: 'ALL',
      status: 'ALL',
      from: '',
      to: '',
      campaignIds: [],
    };
    setExplicitSelection(false);
    setDraftFilters(reset);
    setCampaignsOpen(false);
    navigateWithFilters(reset);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportExcel = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportError(null);

    try {
      const res = await exportMultiCampaignExcelAction(
        buildMultiCampaignExportInput(initialFilters, sanitizedInitialCampaignIds),
        locale
      );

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
        } else if (res.errorCode === 'ERR_INVALID_INPUT') {
          setExportError({
            message: t('exportErrorInvalid'),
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
    <div className="space-y-6">
      {/* Toolbar & Filters (hidden on A4 print) */}
      <div className="flex flex-col gap-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ReportModeSwitcher
            mode="multi"
            canAccessMultiCampaign={canAccessMultiCampaign}
            singleCampaignId={singleCampaignId}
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
              disabled={isExporting || report.campaignRows.length === 0}
              className="gap-1.5 h-9.5"
            >
              {isExporting ? (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--cust-muted,#52525b)]" />
              ) : (
                <Download className="h-4 w-4 text-emerald-700" />
              )}
              <span>{isExporting ? t('exportingExcel') : t('btnExportExcel')}</span>
            </Button>

            <Button
              size="sm"
              onClick={handlePrint}
              disabled={report.campaignRows.length === 0}
              className="gap-1.5 h-9.5"
            >
              <Printer className="h-4 w-4" />
              <span>{t('btnPrint')}</span>
            </Button>
          </div>
        </div>

        {/* Multi-Campaign Filters */}
        {report.eligibleCampaigns.length > 0 && (
          <form
            onSubmit={handleApplyFilters}
            className="rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div className="space-y-1">
                <label
                  htmlFor="multi-filter-brand"
                  className="block text-xs font-semibold text-[var(--cust-muted,#52525b)]"
                >
                  {t('filterBrandLabel')}
                </label>
                <SelectMenu
                  id="multi-filter-brand"
                  size="sm"
                  value={draftFilters.brand}
                  onValueChange={handleBrandChange}
                  options={brandOptions}
                  aria-label={t('filterBrandLabel')}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="multi-filter-status"
                  className="block text-xs font-semibold text-[var(--cust-muted,#52525b)]"
                >
                  {t('filterStatusLabel')}
                </label>
                <SelectMenu
                  id="multi-filter-status"
                  size="sm"
                  value={draftFilters.status}
                  onValueChange={handleStatusChange}
                  options={statusOptions}
                  aria-label={t('filterStatusLabel')}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="multi-filter-from"
                  className="block text-xs font-semibold text-[var(--cust-muted,#52525b)]"
                >
                  {t('filterFromLabel')}
                </label>
                <Input
                  id="multi-filter-from"
                  type="date"
                  value={draftFilters.from}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({ ...prev, from: e.target.value }))
                  }
                  className="h-8 text-xs rounded-lg px-2.5"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="multi-filter-to"
                  className="block text-xs font-semibold text-[var(--cust-muted,#52525b)]"
                >
                  {t('filterToLabel')}
                </label>
                <Input
                  id="multi-filter-to"
                  type="date"
                  value={draftFilters.to}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({ ...prev, to: e.target.value }))
                  }
                  className="h-8 text-xs rounded-lg px-2.5"
                />
              </div>

              <div className="space-y-1 relative">
                <label
                  htmlFor="multi-filter-campaigns"
                  className="block text-xs font-semibold text-[var(--cust-muted,#52525b)]"
                >
                  {t('filterCampaignsLabel')}
                </label>
                <button
                  id="multi-filter-campaigns"
                  type="button"
                  aria-label={t('filterCampaignsLabel')}
                  aria-expanded={campaignsOpen}
                  onClick={() => setCampaignsOpen((prev) => !prev)}
                  className="flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-2.5 text-left text-xs text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-surface-hover,#f8f8fa)] cursor-pointer"
                >
                  <span className="truncate">{campaignSelectionSummary}</span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 text-[var(--cust-muted,#52525b)] transition-transform',
                      campaignsOpen && 'rotate-180'
                    )}
                  />
                </button>
              </div>
            </div>

            {campaignsOpen && (
              <div className="rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface-hover,#f8f8fa)] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                    {t('filterCampaignsLabel')}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAllCampaigns}
                      className="text-[11px] font-semibold text-[var(--cust-fg,#18181b)] hover:underline cursor-pointer"
                    >
                      {t('selectAllCampaigns')}
                    </button>
                    <span className="text-[var(--cust-border-strong,#e4e4e7)]">|</span>
                    <button
                      type="button"
                      onClick={handleClearCampaigns}
                      className="text-[11px] font-medium text-[var(--cust-muted,#52525b)] hover:underline cursor-pointer"
                    >
                      {t('clearCampaigns')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                  {report.eligibleCampaigns.map((camp) => {
                    const isChecked =
                      !explicitSelection ||
                      draftFilters.campaignIds.includes(camp.id);
                    return (
                      <div
                        key={camp.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-2.5 py-1.5"
                      >
                        <CheckboxControl
                          checked={isChecked}
                          onCheckedChange={(checked) =>
                            handleToggleCampaign(camp.id, checked)
                          }
                          label={`${camp.title} (${camp.brandName})`}
                          className="min-w-0 flex-1 py-0"
                        />
                        <StatusBadge status={camp.status} className="shrink-0 text-[10px]" />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                  className="h-8 gap-1.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t('resetFilters')}</span>
                </Button>
              )}
              <Button
                type="submit"
                size="sm"
                disabled={explicitSelection && draftFilters.campaignIds.length === 0}
                className="h-8 text-xs"
              >
                {t('applyFilters')}
              </Button>
            </div>
          </form>
        )}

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
                  buttonVariants({ variant: 'outline', size: 'sm' }),
                  'self-start sm:self-auto shrink-0 h-8 text-xs gap-1.5 bg-white border-rose-300 text-rose-900'
                )}
              >
                <span>{t('lockedUpgradeCta')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Empty states vs Printable A4 Summary Document */}
      {report.eligibleCampaigns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-10 text-center bg-[var(--cust-surface,#ffffff)] space-y-4 print:hidden">
          <div className="space-y-1.5 max-w-md mx-auto">
            <p className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">
              {t('emptyEligibleTitle')}
            </p>
            <p className="text-xs text-[var(--cust-muted,#52525b)]">
              {t('emptyEligibleDesc')}
            </p>
          </div>
          <Link
            href="/campaigns/managed"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            {t('emptyEligibleAction')}
          </Link>
        </div>
      ) : report.campaignRows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-10 text-center bg-[var(--cust-surface,#ffffff)] space-y-4 print:hidden">
          <div className="space-y-1.5 max-w-md mx-auto">
            <p className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">
              {t('emptyFilteredTitle')}
            </p>
            <p className="text-xs text-[var(--cust-muted,#52525b)]">
              {t('emptyFilteredDesc')}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleResetFilters} className="gap-1.5">
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('resetFilters')}</span>
          </Button>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 sm:p-8 shadow-[var(--cust-shadow-card)] print:border-none print:shadow-none print:p-0 space-y-7 print:space-y-5">
          {/* Print Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start border-b border-[var(--cust-border-strong,#e4e4e7)] pb-5 gap-4 break-inside-avoid">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] flex items-center justify-center shrink-0">
                  <ProductMark className="h-4.5 w-4.5" />
                </div>
                <span className="text-lg font-bold text-[var(--cust-fg,#18181b)] tracking-tight">
                  EventGo Proof
                </span>
              </div>
              <p className="text-xs text-[var(--cust-muted,#52525b)]">{t('printSubtitle')}</p>
            </div>

            <div className="sm:text-right text-xs text-[var(--cust-muted,#52525b)] tabular-nums space-y-0.5">
              <p className="font-semibold text-[var(--cust-fg,#18181b)]">
                {t('printGeneratedAt', { date: formatDate(new Date(), locale) })}
              </p>
              <p>
                {hasActiveFilters
                  ? t('printScopeCount', { count: report.summary.totalCampaigns })
                  : t('printScopeAll')}
              </p>
            </div>
          </div>

          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-3 break-inside-avoid">
            <div className="rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface-hover,#f8f8fa)] p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--cust-muted,#52525b)]">
                <span>{t('kpiCampaigns')}</span>
                <Building2 className="h-3.5 w-3.5 shrink-0" />
              </div>
              <p className="text-2xl font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                {report.summary.totalCampaigns}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface-hover,#f8f8fa)] p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--cust-muted,#52525b)]">
                <span>{t('kpiLocations')}</span>
                <MapPin className="h-3.5 w-3.5 shrink-0" />
              </div>
              <p className="text-2xl font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                {report.summary.totalLocations}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface-hover,#f8f8fa)] p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--cust-muted,#52525b)]">
                <span>{t('kpiBooths')}</span>
                <Store className="h-3.5 w-3.5 shrink-0" />
              </div>
              <p className="text-2xl font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                {report.summary.totalBooths}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface-hover,#f8f8fa)] p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--cust-muted,#52525b)]">
                <span>{t('kpiCompliance')}</span>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
              </div>
              <p className="text-2xl font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                {report.summary.compliancePercent}%
              </p>
              <p className="text-[11px] text-[var(--cust-muted,#52525b)] tabular-nums">
                {t('kpiCriteriaSub', {
                  approved: report.summary.approvedChecklists,
                  total: report.summary.totalChecklists,
                })}
              </p>
            </div>
          </div>

          {/* Per-Campaign Comparison Table */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold text-[var(--cust-muted,#52525b)] uppercase tracking-wider">
              {t('campaignTableTitle')}
            </h2>

            {/* Mobile Cards */}
            <div className="md:hidden print:hidden divide-y divide-[var(--cust-border-strong,#e4e4e7)] rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] overflow-hidden">
              {report.campaignRows.map((row, idx) => (
                <div key={row.campaignId} className="p-3.5 space-y-2 text-xs bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-[var(--cust-muted,#52525b)] mr-1.5">
                        #{idx + 1}
                      </span>
                      <Link
                        href={`/reports?campaignId=${encodeURIComponent(row.campaignId)}`}
                        className="font-bold text-[var(--cust-fg,#18181b)] hover:underline"
                      >
                        {row.title}
                      </Link>
                      <p className="text-[11px] text-[var(--cust-muted,#52525b)] mt-0.5">
                        {row.brandName} • {formatDate(row.startDate, locale)} —{' '}
                        {formatDate(row.endDate, locale)}
                      </p>
                    </div>
                    <StatusBadge status={row.status} className="shrink-0 text-[10px]" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums pt-1">
                    <span className="text-[var(--cust-muted,#52525b)]">
                      {row.locationCount} {t('thLocations')} • {row.boothCount} {t('thBooths')} •{' '}
                      {row.approvedChecklists}/{row.totalChecklists}
                    </span>
                    <span className="font-bold text-[var(--cust-fg,#18181b)]">
                      {row.compliancePercent}%
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop & Print Table */}
            <div className="hidden md:block print:block rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] overflow-hidden text-xs">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[var(--cust-surface-hover,#f8f8fa)] border-b border-[var(--cust-border-strong,#e4e4e7)] text-[var(--cust-fg,#18181b)] font-semibold">
                  <tr>
                    <th className="p-3">{t('thIndex')}</th>
                    <th className="p-3">{t('thCampaign')}</th>
                    <th className="p-3">{t('thBrand')}</th>
                    <th className="p-3">{t('thStatus')}</th>
                    <th className="p-3">{t('thPeriod')}</th>
                    <th className="p-3 text-right">{t('thLocations')}</th>
                    <th className="p-3 text-right">{t('thBooths')}</th>
                    <th className="p-3 text-right">{t('thCriteria')}</th>
                    <th className="p-3 text-right">{t('thCompliance')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cust-border-strong,#e4e4e7)]">
                  {report.campaignRows.map((row, idx) => (
                    <tr key={row.campaignId} className="hover:bg-[var(--cust-item-hover,#f1f1f3)]/40">
                      <td className="p-3 font-semibold text-[var(--cust-muted,#52525b)] tabular-nums">
                        #{idx + 1}
                      </td>
                      <td className="p-3 font-semibold text-[var(--cust-fg,#18181b)]">
                        <Link
                          href={`/reports?campaignId=${encodeURIComponent(row.campaignId)}`}
                          className="inline-flex items-center gap-1 hover:underline"
                          title={t('viewSingleReport')}
                        >
                          <span>{row.title}</span>
                          <ExternalLink className="h-3 w-3 text-[var(--cust-muted,#52525b)] print:hidden shrink-0" />
                        </Link>
                      </td>
                      <td className="p-3 text-[var(--cust-muted,#52525b)]">{row.brandName}</td>
                      <td className="p-3">
                        <StatusBadge status={row.status} className="text-[11px]" />
                      </td>
                      <td className="p-3 text-[var(--cust-muted,#52525b)] tabular-nums whitespace-nowrap">
                        {formatDate(row.startDate, locale)} — {formatDate(row.endDate, locale)}
                      </td>
                      <td className="p-3 text-right font-medium text-[var(--cust-fg,#18181b)] tabular-nums">
                        {row.locationCount}
                      </td>
                      <td className="p-3 text-right font-medium text-[var(--cust-fg,#18181b)] tabular-nums">
                        {row.boothCount}
                      </td>
                      <td className="p-3 text-right text-[var(--cust-fg,#18181b)] tabular-nums">
                        {row.approvedChecklists}/{row.totalChecklists}
                      </td>
                      <td className="p-3 text-right font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                        {row.compliancePercent}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-Location Rollup Table */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold text-[var(--cust-muted,#52525b)] uppercase tracking-wider">
              {t('locationTableTitle')}
            </h2>

            {report.locationRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-6 text-center text-xs text-[var(--cust-muted,#52525b)]">
                {t('emptyLocations')}
              </div>
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="md:hidden print:hidden divide-y divide-[var(--cust-border-strong,#e4e4e7)] rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] overflow-hidden">
                  {report.locationRows.map((row, idx) => (
                    <div
                      key={`${row.campaignId}-${row.locationId}`}
                      className="p-3.5 space-y-1.5 text-xs bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold text-[var(--cust-muted,#52525b)] mr-1.5">
                            #{idx + 1}
                          </span>
                          <span className="font-bold text-[var(--cust-fg,#18181b)]">
                            {row.locationName}
                          </span>
                        </div>
                        <span className="font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                          {row.compliancePercent}%
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--cust-muted,#52525b)]">
                        {row.campaignTitle} ({row.brandName}) • {row.city}
                      </p>
                      <p className="text-[11px] text-[var(--cust-fg,#18181b)] tabular-nums">
                        {row.boothCount} {t('thBooths')} • {row.approvedChecklists}/
                        {row.totalChecklists}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Desktop & Print Table */}
                <div className="hidden md:block print:block rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] overflow-hidden text-xs">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[var(--cust-surface-hover,#f8f8fa)] border-b border-[var(--cust-border-strong,#e4e4e7)] text-[var(--cust-fg,#18181b)] font-semibold">
                      <tr>
                        <th className="p-3">{t('thIndex')}</th>
                        <th className="p-3">{t('thLocation')}</th>
                        <th className="p-3">{t('thCampaign')}</th>
                        <th className="p-3">{t('thBrand')}</th>
                        <th className="p-3">{t('thCity')}</th>
                        <th className="p-3 text-right">{t('thBooths')}</th>
                        <th className="p-3 text-right">{t('thCriteria')}</th>
                        <th className="p-3 text-right">{t('thCompliance')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--cust-border-strong,#e4e4e7)]">
                      {report.locationRows.map((row, idx) => (
                        <tr
                          key={`${row.campaignId}-${row.locationId}`}
                          className="hover:bg-[var(--cust-item-hover,#f1f1f3)]/40"
                        >
                          <td className="p-3 font-semibold text-[var(--cust-muted,#52525b)] tabular-nums">
                            #{idx + 1}
                          </td>
                          <td className="p-3 font-semibold text-[var(--cust-fg,#18181b)]">
                            {row.locationName}
                          </td>
                          <td className="p-3 text-[var(--cust-fg,#18181b)]">{row.campaignTitle}</td>
                          <td className="p-3 text-[var(--cust-muted,#52525b)]">{row.brandName}</td>
                          <td className="p-3 text-[var(--cust-muted,#52525b)]">{row.city}</td>
                          <td className="p-3 text-right font-medium text-[var(--cust-fg,#18181b)] tabular-nums">
                            {row.boothCount}
                          </td>
                          <td className="p-3 text-right text-[var(--cust-fg,#18181b)] tabular-nums">
                            {row.approvedChecklists}/{row.totalChecklists}
                          </td>
                          <td className="p-3 text-right font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                            {row.compliancePercent}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
