'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CampaignWithProgress } from '@/application/use-cases/campaigns/get-managed-campaigns-with-progress';
import { CampaignStatus } from '@/domain/enums';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/shared/status-badge';
import { cloneCampaignAction } from '../actions/campaign-wizard-actions';
import {
  Briefcase,
  Calendar,
  Building2,
  Store,
  ArrowRight,
  Search,
  ChevronLeft,
  ChevronRight,
  Copy,
  Lock,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { cn, formatDate } from '@/lib/utils';
import { useTranslations, useLocale } from 'next-intl';

interface CampaignTableProps {
  campaigns: CampaignWithProgress[];
  canCloneByCampaignId?: Record<string, boolean>;
  isSystemAdmin?: boolean;
}

type TabType = 'ALL' | 'DRAFT' | 'ACTIVE' | 'COMPLETED';

export function CampaignTable({
  campaigns,
  canCloneByCampaignId = {},
  isSystemAdmin = false,
}: CampaignTableProps) {
  const router = useRouter();
  const t = useTranslations('campaigns.table');
  const tClone = useTranslations('campaigns.clone');
  const locale = useLocale();

  const [activeTab, setActiveTab] = useState<TabType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [cloningCampaignId, setCloningCampaignId] = useState<string | null>(null);
  const [cloneError, setCloneError] = useState<{ message: string; requiresUpgrade: boolean } | null>(null);
  const itemsPerPage = 6;

  const handleCloneCampaign = async (campaignId: string) => {
    if (cloningCampaignId) return;
    setCloningCampaignId(campaignId);
    setCloneError(null);

    try {
      const res = await cloneCampaignAction(campaignId);
      if (!res.success || !res.data?.id) {
        if (res.errorCode === 'ERR_PLAN_UPGRADE_REQUIRED') {
          setCloneError({
            message: tClone('errUpgradeRequired'),
            requiresUpgrade: true,
          });
        } else if (res.errorCode === 'ERR_FORBIDDEN' || res.errorCode === 'ERR_UNAUTHORIZED') {
          setCloneError({
            message: tClone('errForbidden'),
            requiresUpgrade: false,
          });
        } else {
          setCloneError({
            message: res.error || tClone('errGeneric'),
            requiresUpgrade: false,
          });
        }
        return;
      }

      router.push(`/campaigns/${res.data.id}/wizard?step=1`);
    } catch {
      setCloneError({
        message: tClone('errGeneric'),
        requiresUpgrade: false,
      });
    } finally {
      setCloningCampaignId(null);
    }
  };

  const counts = useMemo(() => {
    return {
      all: campaigns.length,
      draft: campaigns.filter((c) => c.status === CampaignStatus.DRAFT).length,
      active: campaigns.filter((c) => c.status === CampaignStatus.ACTIVE).length,
      completed: campaigns.filter((c) => c.status === CampaignStatus.COMPLETED).length,
    };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      if (activeTab === 'DRAFT' && c.status !== CampaignStatus.DRAFT) return false;
      if (activeTab === 'ACTIVE' && c.status !== CampaignStatus.ACTIVE) return false;
      if (activeTab === 'COMPLETED' && c.status !== CampaignStatus.COMPLETED) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = c.title.toLowerCase().includes(q);
        const matchesBrand = c.brandName?.toLowerCase().includes(q);
        const matchesCompany = c.companyName?.toLowerCase().includes(q);
        return matchesTitle || matchesBrand || matchesCompany;
      }

      return true;
    });
  }, [campaigns, activeTab, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredCampaigns.length / itemsPerPage));
  const paginatedCampaigns = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredCampaigns.slice(start, start + itemsPerPage);
  }, [filteredCampaigns, currentPage, itemsPerPage]);

  const tabs: { id: TabType; label: string; count: number }[] = [
    { id: 'ALL', label: t('tabAll'), count: counts.all },
    { id: 'DRAFT', label: t('tabDraft'), count: counts.draft },
    { id: 'ACTIVE', label: t('tabActive'), count: counts.active },
    { id: 'COMPLETED', label: t('tabCompleted'), count: counts.completed },
  ];

  return (
    <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)] overflow-hidden">
      {/* 1. Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 border-b border-[var(--cust-border,#e4e4e7)]">
        <div className="flex items-center gap-1 bg-[var(--cust-surface-2,#f1f1f3)] p-1 rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-x-auto max-w-full">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setCurrentPage(1);
                }}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5',
                  isActive
                    ? 'bg-[var(--cust-surface,#ffffff)] text-[var(--cust-fg,#18181b)] font-semibold shadow-2xs'
                    : 'text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]'
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'tabular-nums text-[11px] px-1.5 py-0.5 rounded-full leading-none',
                    isActive
                      ? 'bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] font-semibold'
                      : 'text-[var(--cust-muted,#52525b)]'
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--cust-muted,#52525b)]" />
          <Input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder={t('searchPlaceholder')}
            className="pl-9 h-9 text-xs"
          />
        </div>
      </div>

      {/* Clone Error Notice */}
      {cloneError && (
        <div
          role="alert"
          className="mx-4 mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0" />
            <span>{cloneError.message}</span>
          </div>
          {cloneError.requiresUpgrade && (
            <Link
              href="/settings/billing"
              className={cn(
                buttonVariants({ size: 'sm', variant: 'outline' }),
                'self-start sm:self-auto shrink-0 h-7.5 text-xs gap-1 bg-white border-rose-300 text-rose-900 hover:bg-rose-100'
              )}
            >
              <span>{tClone('upgradeCta')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      )}

      {/* 2A. Mobile Card Stack (< md) */}
      <div className="md:hidden divide-y divide-[var(--cust-border,#e4e4e7)]">
        {paginatedCampaigns.length === 0 ? (
          <div className="py-12 px-4 text-center text-[var(--cust-muted,#52525b)]">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[var(--cust-surface-2,#f1f1f3)] mb-2">
              <Search className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-[var(--cust-fg,#18181b)]">{t('emptyTitle')}</p>
            <p className="text-xs text-[var(--cust-muted,#52525b)] mt-0.5">{t('emptyDesc')}</p>
          </div>
        ) : (
          paginatedCampaigns.map((c) => {
            const isDraft = c.status === CampaignStatus.DRAFT;
            return (
              <div key={c.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={isDraft ? `/campaigns/${c.id}/wizard?step=${c.wizardStep || 1}` : `/campaigns/${c.id}`}
                      className="font-semibold text-sm text-[var(--cust-fg,#18181b)] line-clamp-1"
                    >
                      {c.title}
                    </Link>
                    <p className="text-xs text-[var(--cust-muted,#52525b)] truncate mt-0.5">
                      {c.companyName || c.brandName}
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--cust-muted,#52525b)]">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDate(c.startDate, locale)} – {formatDate(c.endDate, locale)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5" />
                    {t('locationsCount', { count: c.locationCount })}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Store className="h-3.5 w-3.5" />
                    {t('boothsCount', { count: c.boothCount })}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <div className="min-w-[140px] flex-1 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-medium">
                      <span className="text-[var(--cust-fg,#18181b)]">
                        {isDraft ? t('setupStep', { step: c.wizardStep || 1 }) : t('operating')}
                      </span>
                      <span className="tabular-nums text-[var(--cust-muted,#52525b)]">
                        {isDraft ? `${c.setupProgress}%` : '100%'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--cust-surface-2,#f1f1f3)]">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          isDraft ? 'bg-[#18181b]' : 'bg-emerald-600'
                        )}
                        style={{ width: isDraft ? `${Math.max(c.setupProgress, 10)}%` : '100%' }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                    {!isSystemAdmin &&
                      (canCloneByCampaignId[c.id] ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={cloningCampaignId !== null}
                          onClick={() => handleCloneCampaign(c.id)}
                          className="h-8 text-xs gap-1 px-2.5"
                        >
                          {cloningCampaignId === c.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {cloningCampaignId === c.id ? tClone('btnCloning') : tClone('btnClone')}
                          </span>
                        </Button>
                      ) : (
                        <Link
                          href="/settings/billing"
                          title={tClone('lockedTooltip')}
                          className={cn(
                            buttonVariants({ variant: 'outline', size: 'sm' }),
                            'h-8 text-xs gap-1 px-2.5 text-[var(--cust-muted,#52525b)]'
                          )}
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>{tClone('btnClone')}</span>
                          <span className="rounded-full bg-[var(--cust-surface-2,#f1f1f3)] px-1.5 py-0.5 text-[10px] font-semibold border border-[var(--cust-border,#e4e4e7)]">
                            {tClone('starterBadge')}
                          </span>
                        </Link>
                      ))}
                    <Link
                      href={isDraft ? `/campaigns/${c.id}/wizard?step=${c.wizardStep || 1}` : `/campaigns/${c.id}`}
                      className={cn(
                        buttonVariants({ variant: isDraft ? 'default' : 'outline', size: 'sm' }),
                        'shrink-0 h-8 text-xs gap-1'
                      )}
                    >
                      <span>{isDraft ? t('btnContinueStep', { step: c.wizardStep || 1 }) : t('btnOpenWorkspace')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 2B. Desktop Table (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--cust-muted,#52525b)]">
              <th className="py-3 px-3 xl:px-4">{t('thCampaign')}</th>
              <th className="py-3 px-2.5 xl:px-3">{t('thSchedule')}</th>
              <th className="py-3 px-2.5 xl:px-3">{t('thScale')}</th>
              <th className="py-3 px-2.5 xl:px-3">{t('thProgress')}</th>
              <th className="py-3 px-2.5 xl:px-3">{t('thStatus')}</th>
              <th className="py-3 px-3 xl:px-4 text-right">{t('thAction')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--cust-border,#e4e4e7)]">
            {paginatedCampaigns.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-[var(--cust-muted,#52525b)]">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[var(--cust-surface-2,#f1f1f3)] mb-2">
                    <Search className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-medium text-[var(--cust-fg,#18181b)]">{t('emptyTitle')}</p>
                  <p className="text-xs text-[var(--cust-muted,#52525b)] mt-0.5">{t('emptyDesc')}</p>
                </td>
              </tr>
            ) : (
              paginatedCampaigns.map((c) => {
                const isDraft = c.status === CampaignStatus.DRAFT;

                return (
                  <tr key={c.id} className="hover:bg-[var(--cust-hover,#f0f0f3)]/40 transition-colors">
                    <td className="py-3.5 px-3 xl:px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="hidden xl:flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)]">
                          <Briefcase className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={isDraft ? `/campaigns/${c.id}/wizard?step=${c.wizardStep || 1}` : `/campaigns/${c.id}`}
                            className="font-semibold text-[var(--cust-fg,#18181b)] hover:underline truncate block max-w-[140px] xl:max-w-[220px]"
                          >
                            {c.title}
                          </Link>
                          <p className="text-xs text-[var(--cust-muted,#52525b)] truncate max-w-[140px] xl:max-w-[220px]">
                            {c.companyName || c.brandName}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-2.5 xl:px-3 whitespace-nowrap">
                      <div className="flex items-start xl:items-center gap-1.5 text-xs text-[var(--cust-muted,#52525b)] tabular-nums">
                        <Calendar className="h-3.5 w-3.5 shrink-0 mt-0.5 xl:mt-0" />
                        <span className="flex flex-col xl:flex-row xl:gap-1 leading-tight">
                          <span>{formatDate(c.startDate, locale)}</span>
                          <span>– {formatDate(c.endDate, locale)}</span>
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-2.5 xl:px-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1 text-xs text-[var(--cust-muted,#52525b)] tabular-nums leading-tight">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3 w-3 shrink-0" />
                          <span>{t('locationsCount', { count: c.locationCount })}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Store className="h-3 w-3 shrink-0" />
                          <span>{t('boothsCount', { count: c.boothCount })}</span>
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-2.5 xl:px-3 whitespace-nowrap min-w-[125px]">
                      {isDraft ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                              {t('setupStep', { step: c.wizardStep || 1 })}
                            </span>
                            <span className="text-[11px] text-[var(--cust-muted,#52525b)] font-medium tabular-nums">
                              {c.setupProgress}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--cust-surface-2,#f1f1f3)]">
                            <div
                              className="h-full rounded-full bg-[#18181b] transition-all duration-300"
                              style={{ width: `${Math.max(c.setupProgress, 10)}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              {t('operating')}
                            </span>
                            <span className="text-[11px] text-[var(--cust-muted,#52525b)] font-medium tabular-nums">
                              100%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
                            <div className="h-full rounded-full bg-emerald-600 w-full" />
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-2.5 xl:px-3 whitespace-nowrap">
                      <StatusBadge status={c.status} />
                    </td>

                    <td className="py-3.5 px-3 xl:px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {!isSystemAdmin &&
                          (canCloneByCampaignId[c.id] ? (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={cloningCampaignId !== null}
                              onClick={() => handleCloneCampaign(c.id)}
                              className="text-xs h-8 gap-1 px-2.5"
                            >
                              {cloningCampaignId === c.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {cloningCampaignId === c.id ? tClone('btnCloning') : tClone('btnClone')}
                              </span>
                            </Button>
                          ) : (
                            <Link
                              href="/settings/billing"
                              title={tClone('lockedTooltip')}
                              className={cn(
                                buttonVariants({ variant: 'outline', size: 'sm' }),
                                'text-xs h-8 gap-1 px-2.5 text-[var(--cust-muted,#52525b)]'
                              )}
                            >
                              <Lock className="h-3.5 w-3.5" />
                              <span>{tClone('btnClone')}</span>
                              <span className="rounded-full bg-[var(--cust-surface-2,#f1f1f3)] px-1.5 py-0.5 text-[10px] font-semibold border border-[var(--cust-border,#e4e4e7)]">
                                {tClone('starterBadge')}
                              </span>
                            </Link>
                          ))}
                        {isDraft ? (
                          <Link
                            href={`/campaigns/${c.id}/wizard?step=${c.wizardStep || 1}`}
                            className={cn(
                              buttonVariants({ size: 'sm' }),
                              'text-xs h-8 gap-1 px-2.5'
                            )}
                          >
                            {t('btnContinueStep', { step: c.wizardStep || 1 })}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : (
                          <Link
                            href={`/campaigns/${c.id}`}
                            className={cn(
                              buttonVariants({ variant: 'outline', size: 'sm' }),
                              'text-xs h-8 gap-1 px-2.5'
                            )}
                          >
                            {t('btnOpenWorkspace')}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 3. Pagination Footer */}
      {filteredCampaigns.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-3.5 border-t border-[var(--cust-border,#e4e4e7)] text-xs text-[var(--cust-muted,#52525b)] bg-[var(--cust-surface-2,#f1f1f3)]/45">
          <div className="tabular-nums">
            {t('showingRange', {
              from: Math.min(filteredCampaigns.length, (currentPage - 1) * itemsPerPage + 1),
              to: Math.min(filteredCampaigns.length, currentPage * itemsPerPage),
              total: filteredCampaigns.length,
            })}
          </div>

          <div className="flex items-center gap-1 self-end sm:self-auto">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            {Array.from({ length: totalPages }).map((_, idx) => {
              const page = idx + 1;
              const isActive = page === currentPage;
              return (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={cn(
                    'h-8 w-8 rounded-xl text-xs font-medium transition-colors cursor-pointer tabular-nums',
                    isActive
                      ? 'bg-[#18181b] text-white font-semibold'
                      : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-hover,#f0f0f3)] hover:text-[var(--cust-fg,#18181b)]'
                  )}
                >
                  {page}
                </button>
              );
            })}

            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
