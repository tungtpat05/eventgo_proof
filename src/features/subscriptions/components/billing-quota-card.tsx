'use client';

import React from 'react';
import { UserSubscriptionSummary } from '../actions/subscription-actions';
import { PlanFeature, hasPlanFeature } from '@/domain/entities';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, AlertTriangle, Clock, Layers } from 'lucide-react';
import { cn, formatDate } from '@/lib/utils';
import { useTranslations, useLocale } from 'next-intl';

interface BillingQuotaCardProps {
  summary: UserSubscriptionSummary;
}

export function BillingQuotaCard({ summary }: BillingQuotaCardProps) {
  const t = useTranslations('billing.quota');
  const tBilling = useTranslations('billing');
  const locale = useLocale();

  const activeCount = summary.activeCampaignCount;
  const maxAllowed = summary.planConfig.maxActiveCampaigns;
  const percentUsed = Math.min(100, Math.round((activeCount / maxAllowed) * 100));

  const isExpiringSoon = summary.isExpiringSoon;
  const isExpired = summary.isExpired;
  const planTier = summary.planConfig.tier;
  const localizedPlanName = planTier ? tBilling(`tiers.${planTier}.name`) : summary.planConfig.name;
  const hasReportBase =
    hasPlanFeature(planTier, PlanFeature.PRESET_TEMPLATES) &&
    hasPlanFeature(planTier, PlanFeature.PRINT_PDF_REPORT);
  const hasExcelAndClone =
    hasPlanFeature(planTier, PlanFeature.EXCEL_2SHEET_EXPORT) &&
    hasPlanFeature(planTier, PlanFeature.CLONE_CAMPAIGN);
  const hasMultiCampaign = hasPlanFeature(planTier, PlanFeature.MULTI_CAMPAIGN_REPORT);
  const hasAiCampaignBuilder = hasPlanFeature(planTier, PlanFeature.AI_CAMPAIGN_BUILDER);

  return (
    <Card className="border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)] rounded-2xl overflow-hidden">
      <CardHeader className="pb-4 border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cust-muted,#52525b)]">
              {t('currentBadge')}
            </span>
            <div className="flex items-center gap-2.5 mt-1 flex-wrap">
              <CardTitle className="text-xl sm:text-2xl font-bold text-[var(--cust-fg,#18181b)]">
                {localizedPlanName}
              </CardTitle>
              {isExpired ? (
                <Badge variant="destructive" className="gap-1 text-xs">
                  <AlertTriangle className="h-3 w-3" />
                  {t('statusExpired')}
                </Badge>
              ) : isExpiringSoon ? (
                <Badge variant="warning" className="gap-1 text-xs">
                  <Clock className="h-3 w-3" />
                  {t('statusExpiringSoon')}
                </Badge>
              ) : (
                <Badge variant="lime" className="gap-1 text-xs">
                  <CheckCircle2 className="h-3 w-3" />
                  {t('statusActive')}
                </Badge>
              )}
            </div>
          </div>

          <div className="text-left sm:text-right">
            {summary.subscription?.expiresAt ? (
              <div>
                <p className="text-xs text-[var(--cust-muted,#52525b)]">{t('expiresOn')}</p>
                <p className="text-sm font-bold text-[var(--cust-fg,#18181b)] tabular-nums mt-0.5">
                  {formatDate(summary.subscription.expiresAt, locale)}
                  {summary.daysRemaining !== null && (
                    <span
                      className={cn(
                        'ml-2 text-xs font-semibold px-2 py-0.5 rounded-full inline-block',
                        summary.daysRemaining <= 3
                          ? 'bg-rose-100 text-rose-800'
                          : summary.daysRemaining <= 7
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)]'
                      )}
                    >
                      {t('daysRemainingBadge', { days: summary.daysRemaining })}
                    </span>
                  )}
                </p>
              </div>
            ) : (
              <div>
                <p className="text-xs text-[var(--cust-muted,#52525b)]">{t('permanentDuration')}</p>
                <p className="text-sm font-bold text-[var(--cust-fg,#18181b)] mt-0.5">
                  {t('permanentFree')}
                </p>
              </div>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5 pb-6">
        <div className="grid md:grid-cols-2 gap-6 items-center">
          <div>
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-[var(--cust-fg,#18181b)] mb-2">
              <span className="flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-[var(--cust-muted,#52525b)]" />
                {t('activeCampaigns')}
              </span>
              <span className="tabular-nums">
                <strong className="text-[var(--cust-fg,#18181b)] text-base">{activeCount}</strong> / {maxAllowed} slots
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[var(--cust-surface-2,#f1f1f3)] overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  percentUsed >= 100
                    ? 'bg-rose-600'
                    : percentUsed >= 80
                      ? 'bg-amber-500'
                      : 'bg-[#18181b]'
                )}
                style={{ width: `${percentUsed}%` }}
              />
            </div>

            <p className="text-xs text-[var(--cust-muted,#52525b)] mt-2">
              {percentUsed >= 100
                ? t('quotaExceeded')
                : t('slotsRemaining', { count: maxAllowed - activeCount })}
            </p>
          </div>

          <div className="bg-[var(--cust-surface-2,#f1f1f3)]/70 rounded-xl p-4 border border-[var(--cust-border,#e4e4e7)] text-xs space-y-1.5">
            <span className="font-bold text-[var(--cust-fg,#18181b)] block text-xs mb-1">
              {t('benefitsHeading', { name: localizedPlanName })}
            </span>
            <div className="grid grid-cols-1 gap-1.5 text-[var(--cust-muted,#52525b)]">
              <span>{t('benefitMaxCampaigns', { count: maxAllowed })}</span>
              <span>{t('benefitGps')}</span>
              {hasReportBase && <span>{t('benefitReportBase')}</span>}
              {hasExcelAndClone && <span>{t('benefitExcelAndClone')}</span>}
              {hasMultiCampaign && <span>{t('benefitMultiCampaign')}</span>}
              {hasAiCampaignBuilder && <span>{t('benefitAiCampaignBuilder')}</span>}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
