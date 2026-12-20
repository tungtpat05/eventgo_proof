'use client';

import React, { useState, useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createSubscriptionPaymentAction } from '@/features/subscriptions/actions/subscription-actions';
import type { UserSubscriptionSummary } from '@/features/subscriptions/queries/billing-queries';
import { TransactionHistoryTable } from '@/features/subscriptions/components/transaction-history-table';
import { PayOSCheckoutModal } from '@/features/subscriptions/components/payos-checkout-modal';
import { ExpirationWarningBanner } from '@/features/subscriptions/components/expiration-warning-banner';
import { BillingQuotaCard } from '@/features/subscriptions/components/billing-quota-card';
import { BillingPlanGrid } from '@/features/subscriptions/components/billing-plan-grid';
import { UpgradeConfirmDialog } from '@/features/subscriptions/components/upgrade-confirm-dialog';
import { SubscriptionPlanTier, type Transaction, type PlanConfig } from '@/domain/entities';
import { Button } from '@/components/ui/button';
import { CreditCard, RefreshCw, AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';

export interface BillingViewProps {
  initialSummary: UserSubscriptionSummary;
  initialPlanConfigs: PlanConfig[];
  initialTransactions: Transaction[];
}

const PLAN_TIER_LEVEL: Record<SubscriptionPlanTier, number> = {
  [SubscriptionPlanTier.FREE]: 0,
  [SubscriptionPlanTier.STARTER]: 1,
  [SubscriptionPlanTier.PRO]: 2,
};

export function BillingView({
  initialSummary,
  initialPlanConfigs,
  initialTransactions,
}: BillingViewProps) {
  const router = useRouter();
  const t = useTranslations('billing.page');
  const tBilling = useTranslations('billing');
  const tCommon = useTranslations('common');

  const [summary, setSummary] = useState<UserSubscriptionSummary>(initialSummary);
  const [planConfigs, setPlanConfigs] = useState<PlanConfig[]>(initialPlanConfigs);
  const [transactions, setTransactions] = useState<Transaction[]>(initialTransactions);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isRefreshing, startRefreshTransition] = useTransition();

  useEffect(() => {
    setSummary(initialSummary);
  }, [initialSummary]);

  useEffect(() => {
    setPlanConfigs(initialPlanConfigs);
  }, [initialPlanConfigs]);

  useEffect(() => {
    setTransactions(initialTransactions);
  }, [initialTransactions]);

  // Modal checkout state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalData, setModalData] = useState<{
    targetPlan: SubscriptionPlanTier;
    planName?: string;
    qrCodeUrl: string;
    orderCode: number;
    amount: number;
    transactionCode: string;
    accountNumber?: string;
    accountName?: string;
    bankName?: string;
    bin?: string;
    checkoutUrl?: string;
    description?: string;
  } | null>(null);

  // Upgrade confirmation modal state
  const [upgradeConfirmData, setUpgradeConfirmData] = useState<{
    targetPlan: SubscriptionPlanTier;
    planName: string;
    price: number;
  } | null>(null);

  const handleRefresh = () => {
    setRefreshError(null);
    startRefreshTransition(() => {
      try {
        router.refresh();
      } catch (err: unknown) {
        console.error('Failed to refresh billing summary:', err);
        setRefreshError(err instanceof Error ? err.message : tCommon('status.error'));
      }
    });
  };

  const handleOpenCheckout = (planTier: SubscriptionPlanTier, planName?: string) => {
    startTransition(async () => {
      try {
        const result = await createSubscriptionPaymentAction(planTier);
        setModalData({
          targetPlan: planTier,
          planName,
          qrCodeUrl: result.qrCode,
          orderCode: result.orderCode,
          amount: result.amount,
          transactionCode: result.transaction.transactionCode,
          accountNumber: result.accountNumber,
          accountName: result.accountName,
          bankName: result.bankName,
          bin: result.bin,
          checkoutUrl: result.checkoutUrl,
          description: result.description,
        });
        setIsModalOpen(true);
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : t('errInitPayment'));
      }
    });
  };

  const currentTier = summary.subscription?.plan || SubscriptionPlanTier.FREE;
  const isCurrentSubActive = !!(
    summary.subscription &&
    summary.subscription.plan !== SubscriptionPlanTier.FREE &&
    summary.subscription.expiresAt &&
    !summary.isExpired &&
    (summary.daysRemaining === null || summary.daysRemaining > 0)
  );

  const handlePlanAction = (targetPlan: SubscriptionPlanTier, planName: string, price: number) => {
    const currentTierLevel = isCurrentSubActive ? PLAN_TIER_LEVEL[currentTier] : 0;
    const targetLevel = PLAN_TIER_LEVEL[targetPlan];

    // Case 1: Downgrade from active higher tier -> blocked
    if (isCurrentSubActive && targetLevel < currentTierLevel) {
      return;
    }

    // Case 2: Upgrade from active lower tier (e.g. Starter -> Pro) -> confirmation dialog
    if (isCurrentSubActive && targetLevel > currentTierLevel) {
      setUpgradeConfirmData({
        targetPlan,
        planName,
        price,
      });
      return;
    }

    // Case 3: Renewal (same tier) or purchase from Free/Expired
    handleOpenCheckout(targetPlan, planName);
  };

  const localizedCurrentPlanName = summary.planConfig.tier
    ? tBilling(`tiers.${summary.planConfig.tier}.name`)
    : summary.planConfig.name;

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-12">
      {/* Expiration warning banner */}
      <ExpirationWarningBanner
        daysRemaining={summary.daysRemaining}
        isExpired={summary.isExpired}
        planName={localizedCurrentPlanName}
      />

      {refreshError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{refreshError}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--cust-fg,#18181b)] tracking-tight flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] shrink-0">
              <CreditCard className="h-4.5 w-4.5" />
            </span>
            <span>{t('title')}</span>
          </h1>
          <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">
            {t('subtitle')}
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          disabled={isRefreshing}
          onClick={handleRefresh}
          className="gap-1.5 text-xs self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-[var(--cust-muted,#52525b)] ${isRefreshing ? 'animate-spin' : ''}`}
          />
          {t('btnRefresh')}
        </Button>
      </div>

      {/* Sub-component 1: Current Subscription Quota Overview */}
      <BillingQuotaCard summary={summary} />

      {/* Sub-component 2: Modular Pricing Plan Grid */}
      <BillingPlanGrid
        planConfigs={planConfigs}
        currentTier={currentTier}
        isCurrentSubActive={isCurrentSubActive}
        onSelectPlan={handlePlanAction}
      />

      {/* Sub-component 3: Transaction History Table */}
      <TransactionHistoryTable transactions={transactions} />

      {/* Sub-component 4: Upgrade Confirmation Modal */}
      {upgradeConfirmData && (
        <UpgradeConfirmDialog
          isOpen={!!upgradeConfirmData}
          onClose={() => setUpgradeConfirmData(null)}
          planName={upgradeConfirmData.planName}
          price={upgradeConfirmData.price}
          isPending={isPending}
          onConfirm={() => {
            const data = upgradeConfirmData;
            setUpgradeConfirmData(null);
            handleOpenCheckout(data.targetPlan, data.planName);
          }}
        />
      )}

      {/* Sub-component 5: PayOS Checkout Modal */}
      {modalData && (
        <PayOSCheckoutModal
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setModalData(null);
          }}
          targetPlan={modalData.targetPlan}
          planName={modalData.planName}
          qrCodeUrl={modalData.qrCodeUrl}
          orderCode={modalData.orderCode}
          amount={modalData.amount}
          transactionCode={modalData.transactionCode}
          accountNumber={modalData.accountNumber}
          accountName={modalData.accountName}
          bankName={modalData.bankName}
          bin={modalData.bin}
          checkoutUrl={modalData.checkoutUrl}
          description={modalData.description}
          onSuccess={handleRefresh}
        />
      )}
    </div>
  );
}
