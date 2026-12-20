import React from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale } from 'next-intl/server';
import { getMessagesForNamespaces } from '@/i18n/request';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { PwaInstallButton } from '@/components/shared/pwa-install-button';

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
      <div className="min-h-screen bg-white relative">
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-50 flex items-center gap-2">
          <PwaInstallButton
            variant="outline"
            size="sm"
            className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs h-7.5 px-2.5"
          />
          <LanguageSwitcher />
        </div>
        {children}
      </div>
    </NextIntlClientProvider>
  );
}
