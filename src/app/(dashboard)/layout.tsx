import React from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale } from 'next-intl/server';
import { getMessagesForNamespaces } from '@/i18n/request';
import { Sidebar } from '@/components/shared/sidebar';
import { Header } from '@/components/shared/header';
import { PwaInstallBanner } from '@/components/shared/pwa-install-banner';
import { CustomerLayoutProvider } from '@/features/dashboard/context/customer-layout-context';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [session, cookieStore, locale] = await Promise.all([
    getCurrentUserSession(),
    cookies(),
    getLocale(),
  ]);
  if (!session?.user) {
    redirect('/login');
  }

  const viewMode = cookieStore.get('eventgo_view_mode')?.value;

  // Guard: If user is system admin, only redirect to admin dashboard if they haven't switched to client view
  if (session.user.isSystemAdmin && viewMode !== 'client') {
    redirect('/admin/dashboard');
  }

  const messages = await getMessagesForNamespaces(locale, [
    'common',
    'roles',
    'campaigns',
    'operations',
    'locations',
    'billing',
    'reports',
    'errors',
  ]);

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <CustomerLayoutProvider>
        <div className="customer-shell min-h-screen w-full bg-[var(--cust-bg,#f4f4f6)] text-[var(--cust-fg,#18181b)] flex print:block print:min-h-0 print:bg-white">
          <Sidebar />

          <div className="flex-1 min-w-0 flex flex-col print:block print:flex-none">
            <PwaInstallBanner />
            <Header user={session.user} />
            <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto print:p-0 print:max-w-none">
              {children}
            </main>
          </div>
        </div>
      </CustomerLayoutProvider>
    </NextIntlClientProvider>
  );
}
