import React from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale } from 'next-intl/server';
import { getMessagesForNamespaces } from '@/i18n/request';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { redirect } from 'next/navigation';
import { AdminSidebar } from '@/features/admin/components/admin-sidebar';
import { AdminHeader } from '@/features/admin/components/admin-header';
import { AdminLayoutProvider } from '@/features/admin/context/admin-layout-context';
import './admin.css';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [session, locale] = await Promise.all([
    getCurrentUserSession(),
    getLocale(),
  ]);

  // Guard: Must be authenticated
  if (!session?.user) {
    redirect('/login');
  }

  // Guard: Must be system admin
  if (!session.user.isSystemAdmin) {
    redirect('/dashboard');
  }

  const messages = await getMessagesForNamespaces(locale, [
    'common',
    'admin',
    'roles',
    'errors',
  ]);

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <AdminLayoutProvider>
        <div className="admin-shell min-h-screen w-full bg-[var(--ad-bg)] text-[var(--ad-fg)] flex">
          <AdminSidebar />

          {/* Main Admin Content Area */}
          <div className="flex flex-1 flex-col min-w-0 min-h-screen">
            <AdminHeader user={session.user} />

            <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full">
              {children}
            </main>
          </div>
        </div>
      </AdminLayoutProvider>
    </NextIntlClientProvider>
  );
}
