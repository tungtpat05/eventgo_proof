import React from 'react';
import Link from 'next/link';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale } from 'next-intl/server';
import { getMessagesForNamespaces } from '@/i18n/request';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { PwaInstallButton } from '@/components/shared/pwa-install-button';
import { ProductBrand } from '@/components/product-brand/product-brand';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessagesForNamespaces(locale, [
    'common',
    'auth',
    'roles',
    'errors',
  ]);

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <div className="customer-shell min-h-screen bg-[var(--cust-bg,#f4f4f6)] text-[var(--cust-fg,#18181b)] flex flex-col">
        <header className="sticky top-0 z-40 h-14 border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
          <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
            <Link href="/" className="min-w-0 shrink-0">
              <ProductBrand variant="lime" name="EventGo Proof" />
            </Link>
            <div className="flex items-center gap-2 shrink-0">
              <PwaInstallButton
                variant="outline"
                size="sm"
                className="hidden sm:inline-flex h-8 text-xs font-medium rounded-lg"
              />
              <LanguageSwitcher variant="neutral" />
            </div>
          </div>
        </header>
        <div className="flex-1 flex flex-col">{children}</div>
      </div>
    </NextIntlClientProvider>
  );
}
