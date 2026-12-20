import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { fetchAdminPlanConfigsData } from '@/features/admin/queries/admin-queries';
import { AdminPlansView } from '@/features/admin/components/admin-plans-view';

export default async function AdminPlansPage() {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    redirect('/login');
  }
  if (!session.user.isSystemAdmin) {
    redirect('/dashboard');
  }

  const initialPlanConfigs = await fetchAdminPlanConfigsData();
  return <AdminPlansView initialPlanConfigs={initialPlanConfigs} />;
}
