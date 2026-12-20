import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { fetchAdminSubscriptionsData } from '@/features/admin/queries/admin-queries';
import { AdminSubscriptionsView } from '@/features/admin/components/admin-subscriptions-view';

export default async function AdminSubscriptionsPage() {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    redirect('/login');
  }
  if (!session.user.isSystemAdmin) {
    redirect('/dashboard');
  }

  const { users, planConfigs } = await fetchAdminSubscriptionsData();
  return (
    <AdminSubscriptionsView
      initialUsers={users}
      initialPlanConfigs={planConfigs}
    />
  );
}
