'use client';

import React, { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { WifiOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductBrand } from '@/components/product-brand/product-brand';
import viCommon from '../../../messages/vi/common.json';
import enCommon from '../../../messages/en/common.json';

type OfflineLocale = 'vi' | 'en';

function subscribeLocaleHints(callback: () => void) {
  window.addEventListener('languagechange', callback);
  window.addEventListener('focus', callback);
  return () => {
    window.removeEventListener('languagechange', callback);
    window.removeEventListener('focus', callback);
  };
}

function getClientOfflineLocale(): OfflineLocale {
  if (typeof document !== 'undefined') {
    const cookieMatch = document.cookie.match(/(?:^|;\s*)NEXT_LOCALE=(vi|en)(?:;|$)/);
    if (cookieMatch) {
      return cookieMatch[1] as OfflineLocale;
    }
  }
  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('en')) {
    return 'en';
  }
  return 'vi';
}

export default function OfflinePage() {
  const locale = useSyncExternalStore<OfflineLocale>(
    subscribeLocaleHints,
    getClientOfflineLocale,
    () => 'vi'
  );
  const copy = locale === 'en' ? enCommon.offline : viCommon.offline;

  const handleRetry = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  return (
    <div className="customer-shell min-h-screen bg-[var(--cust-bg,#f4f4f6)] text-[var(--cust-fg,#18181b)] flex flex-col">
      <header className="sticky top-0 z-40 h-14 border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="min-w-0 shrink-0">
            <ProductBrand variant="lime" name="EventGo Proof" />
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-[var(--cust-surface,#ffffff)] rounded-2xl border border-[var(--cust-border,#e4e4e7)] p-7 sm:p-8 text-center space-y-6 shadow-[var(--cust-shadow-card)]">
          <div className="w-12 h-12 mx-auto rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
            <WifiOff className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold text-[var(--cust-fg,#18181b)]">
              {copy.title}
            </h1>
            <p className="text-sm text-[var(--cust-muted,#52525b)] leading-relaxed">
              {copy.description}
            </p>
          </div>

          <Button type="button" onClick={handleRetry} className="w-full h-11 gap-2">
            <RefreshCw className="w-4 h-4" />
            {copy.retryButton}
          </Button>

          <p className="text-xs text-[var(--cust-muted,#52525b)]">
            {copy.brandTagline}
          </p>
        </div>
      </main>
    </div>
  );
}
