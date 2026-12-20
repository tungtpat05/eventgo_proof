'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { ProductBrand } from '@/components/product-brand/product-brand';

export default function ErrorBoundaryPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('errors.serverError');
  const tBrand = useTranslations('common.brand');

  useEffect(() => {
    console.error('Unhandled app error caught by root boundary:', error);
  }, [error]);

  return (
    <div className="customer-shell min-h-screen bg-[var(--cust-bg,#f4f4f6)] text-[var(--cust-fg,#18181b)] flex flex-col">
      <header className="sticky top-0 z-40 h-14 border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="min-w-0 shrink-0">
            <ProductBrand variant="lime" name="EventGo Proof" />
          </Link>
          <LanguageSwitcher variant="neutral" />
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-[var(--cust-surface,#ffffff)] rounded-2xl border border-[var(--cust-border,#e4e4e7)] p-7 sm:p-9 shadow-[var(--cust-shadow-card)] space-y-6">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-700 border border-rose-200">
            <AlertTriangle className="h-6 w-6" />
          </div>

          <div className="space-y-2">
            <div className="inline-block px-3 py-1 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-semibold uppercase tracking-wider">
              {t('badge')}
            </div>
            <h1 className="text-2xl font-bold text-[var(--cust-fg,#18181b)] tracking-tight">
              {t('title')}
            </h1>
            <p className="text-sm text-[var(--cust-muted,#52525b)] leading-relaxed">
              {t('description')}
            </p>
          </div>

          <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <Button onClick={() => reset()} className="w-full sm:w-auto gap-2">
              <RefreshCw className="h-4 w-4" />
              <span>{t('tryAgain')}</span>
            </Button>
            <Link href="/dashboard" className="w-full sm:w-auto">
              <Button variant="outline" className="w-full sm:w-auto gap-1.5">
                <Home className="h-4 w-4" />
                <span>{t('backDashboard')}</span>
              </Button>
            </Link>
          </div>
        </div>

        <p className="text-xs text-[var(--cust-muted,#52525b)] mt-6">
          {tBrand('title')} — {tBrand('subtitle')}
        </p>
      </main>
    </div>
  );
}
