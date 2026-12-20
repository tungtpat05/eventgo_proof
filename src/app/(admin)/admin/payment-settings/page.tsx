import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { fetchPaymentGatewayConfigData } from '@/features/admin/queries/admin-queries';
import { AdminPaymentSettingsView } from '@/features/admin/components/admin-payment-settings-view';

export default async function AdminPaymentSettingsPage() {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    redirect('/login');
  }
  if (!session.user.isSystemAdmin) {
    redirect('/dashboard');
  }

  const initialData = await fetchPaymentGatewayConfigData();
  return <AdminPaymentSettingsView initialData={initialData} />;
}
