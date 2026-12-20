'use client';

import React, { useState, useEffect } from 'react';
import { Copy, Check } from 'lucide-react';
import type { PaymentGatewayConfigData } from '@/features/admin/queries/admin-queries';
import { useTranslations } from 'next-intl';

export interface AdminPaymentSettingsViewProps {
  initialData: PaymentGatewayConfigData;
}

export function AdminPaymentSettingsView({ initialData }: AdminPaymentSettingsViewProps) {
  const t = useTranslations('admin.paymentSettings');
  const [data, setData] = useState<PaymentGatewayConfigData>(initialData);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const bank = data.beneficiaryBank;
  const payos = data.payos;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-xl font-semibold tracking-tight text-balance text-[var(--ad-fg)]">
        {t('title')}
      </h1>

      {/* Beneficiary Bank Account */}
      <section className="overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)]">
        <header className="border-b border-[var(--ad-border)] px-5 py-4">
          <h2 className="text-base font-semibold text-balance text-[var(--ad-fg)]">
            {t('bankAccount')}
          </h2>
        </header>
        <dl className="divide-y divide-[var(--ad-border)] text-sm">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between px-5 py-3.5">
            <dt className="text-[var(--ad-muted)]">{t('bankName')}</dt>
            <dd className="font-medium sm:text-right text-pretty text-[var(--ad-fg)]">
              {bank.bankName}
            </dd>
          </div>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between px-5 py-3.5">
            <dt className="text-[var(--ad-muted)]">{t('accountNumber')}</dt>
            <dd className="flex items-center gap-2">
              <span className="font-mono font-semibold text-[var(--ad-fg)]">{bank.accountNumber}</span>
              <button
                type="button"
                onClick={() => handleCopy(bank.accountNumber, 'acc')}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-2.5 text-xs font-medium text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-btn-hover)]"
              >
                {copiedKey === 'acc' ? (
                  <>
                    <Check className="size-3.5" aria-hidden="true" />
                    <span>{t('copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" aria-hidden="true" />
                    <span>{t('copy')}</span>
                  </>
                )}
              </button>
            </dd>
          </div>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between px-5 py-3.5">
            <dt className="text-[var(--ad-muted)]">{t('accountName')}</dt>
            <dd className="font-mono font-medium uppercase sm:text-right text-[var(--ad-fg)]">
              {bank.accountName}
            </dd>
          </div>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between px-5 py-3.5">
            <dt className="text-[var(--ad-muted)]">{t('transferSyntax')}</dt>
            <dd className="font-mono sm:text-right text-[var(--ad-fg)]">
              {bank.transferSyntaxPrefix} [PLAN]
            </dd>
          </div>
        </dl>
      </section>

      {/* Automated PayOS Gateway */}
      <section className="overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)]">
        <header className="flex items-center justify-between gap-3 border-b border-[var(--ad-border)] px-5 py-4">
          <h2 className="text-base font-semibold text-balance text-[var(--ad-fg)]">
            {t('payosWebhook')}
          </h2>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--ad-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--ad-neutral-fg)]">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            <span>{payos.isConfigured ? t('configured') : t('notConfigured')}</span>
          </span>
        </header>
        <dl className="divide-y divide-[var(--ad-border)] text-sm">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between px-5 py-3.5">
            <dt className="text-[var(--ad-muted)]">{t('payosStatus')}</dt>
            <dd className="font-medium sm:text-right text-pretty text-[var(--ad-fg)]">
              {payos.gatewayName}
            </dd>
          </div>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between px-5 py-3.5">
            <dt className="text-[var(--ad-muted)] shrink-0">{t('webhookUrl')}</dt>
            <dd className="truncate font-mono text-xs text-[var(--ad-muted)]">{payos.webhookUrl}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
