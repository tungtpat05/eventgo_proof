'use client';

import React, { useState, useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  getAdminPlanConfigsAction,
  updateAdminPlanConfigAction,
} from '@/features/admin/actions/admin-actions';
import { SubscriptionPlanTier } from '@/domain/enums';
import { PlanConfig, PLAN_CONFIGS } from '@/domain/entities';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Loader2, Check, RefreshCw, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

export interface AdminPlansViewProps {
  initialPlanConfigs: PlanConfig[];
}

export function AdminPlansView({ initialPlanConfigs }: AdminPlansViewProps) {
  const t = useTranslations('admin.plans');
  const router = useRouter();
  const [planConfigs, setPlanConfigs] = useState<PlanConfig[]>(initialPlanConfigs);
  const [isLoading, setIsLoading] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [editingPlan, setEditingPlan] = useState<PlanConfig | null>(null);
  const [formName, setFormName] = useState('');
  const [formPrice, setFormPrice] = useState<number | ''>(0);
  const [formMaxCampaigns, setFormMaxCampaigns] = useState<number | ''>(2);
  const [formDescription, setFormDescription] = useState('');
  const [formFeatures, setFormFeatures] = useState('');
  const [formIsPopular, setFormIsPopular] = useState(false);
  const [formIsActive, setFormIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setPlanConfigs(initialPlanConfigs);
  }, [initialPlanConfigs]);

  const loadData = async () => {
    try {
      const configsData = await getAdminPlanConfigsAction();
      setPlanConfigs(configsData);
    } catch (err) {
      console.error('Failed to load plan configs:', err);
      setPlanConfigs([
        PLAN_CONFIGS[SubscriptionPlanTier.FREE],
        PLAN_CONFIGS[SubscriptionPlanTier.STARTER],
        PLAN_CONFIGS[SubscriptionPlanTier.PRO],
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenEditPlan = (plan: PlanConfig) => {
    setEditingPlan(plan);
    setFormName(plan.name);
    setFormPrice(plan.priceMonthlyVnd);
    setFormMaxCampaigns(plan.maxActiveCampaigns);
    setFormDescription(plan.description);
    setFormFeatures(plan.features ? plan.features.join('\n') : '');
    setFormIsPopular(plan.isPopular);
    setFormIsActive(plan.isActive);
    setFormError(null);
  };

  const handleSavePlanConfig = () => {
    if (!editingPlan) return;
    if (!formName.trim()) {
      setFormError(t('errNameRequired'));
      return;
    }
    if (formPrice === '' || formPrice < 0) {
      setFormError(t('errPriceInvalid'));
      return;
    }
    if (formMaxCampaigns === '' || formMaxCampaigns < 1) {
      setFormError(t('errMaxCampaignsMin'));
      return;
    }
    setFormError(null);

    startTransition(async () => {
      try {
        const featureLines = formFeatures
          .split('\n')
          .map((f) => f.trim())
          .filter((f) => f.length > 0);

        await updateAdminPlanConfigAction(editingPlan.tier, {
          name: formName.trim(),
          priceMonthlyVnd: Number(formPrice),
          maxActiveCampaigns: Number(formMaxCampaigns),
          description: formDescription.trim(),
          features: featureLines,
          isPopular: formIsPopular,
          isActive: formIsActive,
        });

        setEditingPlan(null);
        await loadData();
        router.refresh();
      } catch (err: unknown) {
        setFormError(err instanceof Error ? err.message : 'Error updating plan config');
      }
    });
  };

  const freePlan =
    planConfigs.find((p) => p.tier === SubscriptionPlanTier.FREE) ||
    PLAN_CONFIGS[SubscriptionPlanTier.FREE];
  const starterPlan =
    planConfigs.find((p) => p.tier === SubscriptionPlanTier.STARTER) ||
    PLAN_CONFIGS[SubscriptionPlanTier.STARTER];
  const proPlan =
    planConfigs.find((p) => p.tier === SubscriptionPlanTier.PRO) ||
    PLAN_CONFIGS[SubscriptionPlanTier.PRO];

  const plans = [freePlan, starterPlan, proPlan];

  const renderCheckOrDash = (isEnabled: boolean) => {
    if (isEnabled) {
      return (
        <div className="flex items-center justify-center">
          <Check className="size-4 text-[var(--ad-fg)]" aria-hidden="true" />
        </div>
      );
    }
    return (
      <div className="flex items-center justify-center">
        <span className="text-sm text-[var(--ad-muted)] select-none">—</span>
      </div>
    );
  };

  const renderModalCheckbox = (
    checked: boolean,
    onToggle: () => void,
    label: string
  ) => (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className="flex w-full items-center gap-2.5 rounded-xl px-1 py-1 text-left text-xs text-[#2c2c2c] cursor-pointer"
    >
      <span
        className={cn(
          'flex size-4.5 shrink-0 items-center justify-center rounded border transition-colors',
          checked
            ? 'border-[#181818] bg-[#181818] text-white'
            : 'border-[#e4e4e7] bg-white'
        )}
      >
        {checked && <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />}
      </span>
      <span className="font-medium">{label}</span>
    </button>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ad-fg)]">{t('title')}</h1>
        <button
          type="button"
          onClick={() => {
            setIsLoading(true);
            void loadData();
            router.refresh();
          }}
          disabled={isLoading}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3 text-xs font-medium text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-btn-hover)] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={cn('size-3.5 text-[var(--ad-muted)]', isLoading && 'animate-spin')}
            aria-hidden="true"
          />
          <span>{t('refresh')}</span>
        </button>
      </div>

      {isLoading && planConfigs.length === 0 ? (
        <div className="rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] p-16 flex flex-col items-center justify-center gap-2">
          <Loader2 className="size-6 animate-spin text-[var(--ad-muted)]" />
          <p className="text-xs text-[var(--ad-muted)]">{t('loading')}</p>
        </div>
      ) : (
        <>
          {/* Mobile Stacked Plan Cards (< sm, avoids horizontal scroll & column crush) */}
          <div className="sm:hidden space-y-4">
            {plans.map((plan) => (
              <section
                key={plan.tier}
                className="rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--ad-fg)]">{plan.name}</h2>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--ad-fg)]">
                      {plan.priceMonthlyVnd === 0
                        ? t('free')
                        : t('pricePerMonth', {
                            price: plan.priceMonthlyVnd.toLocaleString('vi-VN'),
                          })}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ad-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--ad-neutral-fg)]">
                      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                      <span>{plan.isActive ? t('statusActive') : t('statusInactive')}</span>
                    </span>
                    {plan.isPopular && (
                      <span className="inline-flex items-center rounded-full bg-[var(--ad-bg)] px-2 py-0.5 text-xs font-medium text-[var(--ad-fg)]">
                        {t('popular')}
                      </span>
                    )}
                  </div>
                </div>

                <dl className="divide-y divide-[var(--ad-border)] border-t border-[var(--ad-border)] text-xs">
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[var(--ad-muted)]">{t('activeCampaigns')}</dt>
                    <dd className="font-medium text-[var(--ad-fg)]">
                      {t('campaignUnit', { count: plan.maxActiveCampaigns })}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[var(--ad-muted)]">{t('membersCount')}</dt>
                    <dd className="font-medium text-[var(--ad-fg)]">
                      {plan.maxParticipants === null
                        ? t('unlimited')
                        : t('memberUnit', { count: plan.maxParticipants })}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[var(--ad-muted)]">{t('locationsAndBooths')}</dt>
                    <dd className="font-medium text-[var(--ad-fg)]">
                      {plan.maxBooths === null
                        ? t('unlimited')
                        : t('locationUnit', { count: plan.maxBooths })}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => handleOpenEditPlan(plan)}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] text-sm font-medium text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-btn-hover)]"
                >
                  {t('edit')}
                </button>
              </section>
            ))}
          </div>

          {/* Desktop Comparison Table (>= sm) */}
          <div className="hidden sm:block overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--ad-border)]">
                  <th className="py-4 px-5 text-left text-xs font-medium text-[var(--ad-muted)] min-w-[200px] sticky left-0 bg-[var(--ad-surface)] z-20 shadow-[1px_0_0_0_var(--ad-border)]">
                    {t('featuresHeader')}
                  </th>
                  {plans.map((plan) => (
                    <th
                      key={plan.tier}
                      className="py-4 px-4 text-center min-w-[160px] border-l border-[var(--ad-border)]"
                    >
                      <span className="text-base font-semibold text-[var(--ad-fg)]">{plan.name}</span>
                      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ad-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--ad-neutral-fg)]">
                          <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                          <span>{plan.isActive ? t('statusActive') : t('statusInactive')}</span>
                        </span>
                        {plan.isPopular && (
                          <span className="inline-flex items-center rounded-full bg-[var(--ad-bg)] px-2 py-0.5 text-xs font-medium text-[var(--ad-fg)]">
                            {t('popular')}
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-[var(--ad-border)]">
                {/* Group 1: Plan Info */}
                <tr className="bg-[var(--ad-bg)]/70 border-y border-[var(--ad-border-strong)]">
                  <td
                    colSpan={4}
                    className="py-2 px-5 text-xs font-semibold uppercase tracking-wide text-[var(--ad-muted)]"
                  >
                    {t('groupPlanInfo')}
                  </td>
                </tr>

                <tr>
                  <td className="py-3.5 px-5 font-medium text-[var(--ad-fg)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    {t('monthlyPrice')}
                  </td>
                  {plans.map((plan) => (
                    <td
                      key={plan.tier}
                      className="py-3.5 px-4 text-center border-l border-[var(--ad-border)] font-semibold tabular-nums text-[var(--ad-fg)]"
                    >
                      {plan.priceMonthlyVnd === 0
                        ? t('free')
                        : t('pricePerMonth', {
                            price: plan.priceMonthlyVnd.toLocaleString('vi-VN'),
                          })}
                    </td>
                  ))}
                </tr>

                {/* Group 2: Usage Limits */}
                <tr className="bg-[var(--ad-bg)]/70 border-y border-[var(--ad-border-strong)]">
                  <td
                    colSpan={4}
                    className="py-2 px-5 text-xs font-semibold uppercase tracking-wide text-[var(--ad-muted)]"
                  >
                    {t('groupUsageLimits')}
                  </td>
                </tr>

                <tr>
                  <td className="py-3.5 px-5 font-medium text-balance text-[var(--ad-fg)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    {t('activeCampaigns')}
                  </td>
                  {plans.map((plan) => (
                    <td
                      key={plan.tier}
                      className="py-3.5 px-4 text-center border-l border-[var(--ad-border)] tabular-nums text-[var(--ad-fg)]"
                    >
                      {t('campaignUnit', { count: plan.maxActiveCampaigns })}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-3.5 px-5 font-medium text-[var(--ad-fg)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    <div className="flex items-center gap-2">
                      <span>{t('storageQuota')}</span>
                      <span className="rounded-md bg-[var(--ad-bg)] px-1.5 py-0.5 text-xs font-normal text-[var(--ad-muted)] whitespace-nowrap">
                        {t('storageNotApplied')}
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-center border-l border-[var(--ad-border)] tabular-nums text-[var(--ad-fg)]">
                    1 GB
                  </td>
                  <td className="py-3.5 px-4 text-center border-l border-[var(--ad-border)] tabular-nums text-[var(--ad-fg)]">
                    10 GB
                  </td>
                  <td className="py-3.5 px-4 text-center border-l border-[var(--ad-border)] tabular-nums text-[var(--ad-fg)]">
                    100 GB
                  </td>
                </tr>

                <tr>
                  <td className="py-3.5 px-5 font-medium text-[var(--ad-fg)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    {t('membersCount')}
                  </td>
                  {plans.map((plan) => (
                    <td
                      key={plan.tier}
                      className="py-3.5 px-4 text-center border-l border-[var(--ad-border)] tabular-nums text-[var(--ad-fg)]"
                    >
                      {plan.maxParticipants === null
                        ? t('unlimited')
                        : t('memberUnit', { count: plan.maxParticipants })}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-3.5 px-5 font-medium text-[var(--ad-fg)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    {t('locationsAndBooths')}
                  </td>
                  {plans.map((plan) => (
                    <td
                      key={plan.tier}
                      className="py-3.5 px-4 text-center border-l border-[var(--ad-border)] tabular-nums text-[var(--ad-fg)]"
                    >
                      {plan.maxBooths === null
                        ? t('unlimited')
                        : t('locationUnit', { count: plan.maxBooths })}
                    </td>
                  ))}
                </tr>

                {/* Group 3: Advanced Features */}
                <tr className="bg-[var(--ad-bg)]/70 border-y border-[var(--ad-border-strong)]">
                  <td
                    colSpan={4}
                    className="py-2 px-5 text-xs font-semibold uppercase tracking-wide text-[var(--ad-muted)]"
                  >
                    {t('groupAdvancedFeatures')}
                  </td>
                </tr>

                <tr>
                  <td className="py-3.5 px-5 font-medium text-[var(--ad-fg)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    <span>{t('cloneCampaign')}</span>{' '}
                    <span className="text-xs font-normal text-[var(--ad-muted)]">{t('planned')}</span>
                  </td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(false)}</td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(true)}</td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(true)}</td>
                </tr>

                <tr>
                  <td className="py-3.5 px-5 font-medium text-[var(--ad-fg)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    <span>{t('presetTemplates')}</span>{' '}
                    <span className="text-xs font-normal text-[var(--ad-muted)]">{t('planned')}</span>
                  </td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(false)}</td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(false)}</td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(true)}</td>
                </tr>

                <tr>
                  <td className="py-3.5 px-5 font-medium text-[var(--ad-fg)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    <span>{t('exportReports')}</span>{' '}
                    <span className="text-xs font-normal text-[var(--ad-muted)]">
                      {t('excelSupported')}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(false)}</td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(true)}</td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(true)}</td>
                </tr>

                <tr>
                  <td className="py-3.5 px-5 font-medium text-[var(--ad-fg)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    <span>{t('multiCampaignReport')}</span>{' '}
                    <span className="text-xs font-normal text-[var(--ad-muted)]">{t('planned')}</span>
                  </td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(false)}</td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(false)}</td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(true)}</td>
                </tr>

                <tr>
                  <td className="py-3.5 px-5 font-medium text-[var(--ad-fg)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    {t('support247')}
                  </td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(false)}</td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(false)}</td>
                  <td className="py-3.5 px-4 border-l border-[var(--ad-border)]">{renderCheckOrDash(true)}</td>
                </tr>

                {/* Actions Row */}
                <tr className="border-t border-[var(--ad-border)]">
                  <td className="py-4 px-5 font-medium text-[var(--ad-muted)] sticky left-0 bg-[var(--ad-surface)] z-10 shadow-[1px_0_0_0_var(--ad-border)]">
                    {t('groupAdminActions')}
                  </td>
                  {plans.map((plan) => (
                    <td
                      key={plan.tier}
                      className="py-4 px-4 text-center border-l border-[var(--ad-border)]"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenEditPlan(plan)}
                        className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3 text-xs font-medium text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-btn-hover)]"
                      >
                        {t('edit')}
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {/* Edit Plan Dialog */}
      {editingPlan && (
        <Dialog open={!!editingPlan} onOpenChange={() => setEditingPlan(null)}>
          <DialogContent className="sm:max-w-lg rounded-2xl border border-[#f0f0f3] bg-white p-6 max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-[#2c2c2c]">
                {t('dialogEditTitle', { name: editingPlan.name })}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#6e6e73] mt-1">
                {t('systemCode', { tier: editingPlan.tier })}
              </DialogDescription>
            </DialogHeader>

            {formError && (
              <div className="flex items-center gap-2 p-3 text-xs rounded-xl bg-[#fef2f2] text-[#c10007] border border-[#ffc9c9]">
                <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-4 py-2 text-xs">
              <div>
                <label className="font-medium text-[#2c2c2c] block mb-1.5">{t('fieldName')}</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#e4e4e7] bg-white px-3.5 text-sm text-[#2c2c2c] outline-hidden focus:border-[#181818] focus:ring-2 focus:ring-black/10"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[#2c2c2c] block mb-1.5">{t('fieldPrice')}</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={formPrice}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormPrice(val === '' ? '' : Math.max(0, parseInt(val, 10) || 0));
                    }}
                    className="h-10 w-full rounded-xl border border-[#e4e4e7] bg-white px-3.5 text-sm text-[#2c2c2c] outline-hidden focus:border-[#181818] focus:ring-2 focus:ring-black/10"
                  />
                  <p className="text-[11px] text-[#6e6e73] mt-1">
                    {formPrice === '' || formPrice === 0
                      ? t('free')
                      : `${Number(formPrice).toLocaleString('vi-VN')} đ`}
                  </p>
                </div>

                <div>
                  <label className="font-medium text-[#2c2c2c] block mb-1.5">
                    {t('fieldMaxCampaigns')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={formMaxCampaigns}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormMaxCampaigns(val === '' ? '' : Math.max(1, parseInt(val, 10) || 1));
                    }}
                    className="h-10 w-full rounded-xl border border-[#e4e4e7] bg-white px-3.5 text-sm text-[#2c2c2c] outline-hidden focus:border-[#181818] focus:ring-2 focus:ring-black/10"
                  />
                  <p className="text-[11px] text-[#6e6e73] mt-1">{t('fieldMaxCampaignsHelp')}</p>
                </div>
              </div>

              <div>
                <label className="font-medium text-[#2c2c2c] block mb-1.5">
                  {t('fieldDescription')}
                </label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[#e4e4e7] bg-white px-3.5 text-sm text-[#2c2c2c] outline-hidden focus:border-[#181818] focus:ring-2 focus:ring-black/10"
                />
              </div>

              <div>
                <label className="font-medium text-[#2c2c2c] block mb-1.5">
                  {t('fieldFeatures')}
                </label>
                <textarea
                  rows={4}
                  value={formFeatures}
                  onChange={(e) => setFormFeatures(e.target.value)}
                  className="w-full rounded-xl border border-[#e4e4e7] bg-white p-3.5 font-mono text-xs text-[#2c2c2c] outline-hidden focus:border-[#181818] focus:ring-2 focus:ring-black/10"
                  placeholder={t('fieldFeaturesPlaceholder')}
                />
              </div>

              <div className="pt-2 border-t border-[#f0f0f3] space-y-2">
                {renderModalCheckbox(
                  formIsPopular,
                  () => setFormIsPopular((prev) => !prev),
                  t('fieldIsPopular')
                )}
                {renderModalCheckbox(
                  formIsActive,
                  () => setFormIsActive((prev) => !prev),
                  t('fieldIsActive')
                )}
              </div>
            </div>

            <DialogFooter className="flex sm:justify-end gap-2 pt-2 border-t border-[#f0f0f3]">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-[#e4e4e7] bg-white px-4 text-sm font-medium text-[#2c2c2c] hover:bg-[#f1f1f3] transition-colors cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleSavePlanConfig}
                disabled={isPending}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#181818] px-4 text-sm font-medium text-white hover:bg-[#3f3f46] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                <span>{t('save')}</span>
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
