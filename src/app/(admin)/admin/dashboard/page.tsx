import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { fetchAdminOverviewData } from '@/features/admin/queries/admin-queries';
import { AdminDashboardView } from '@/features/admin/components/admin-dashboard-view';

export default async function AdminDashboardPage() {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    redirect('/login');
  }
  if (!session.user.isSystemAdmin) {
    redirect('/dashboard');
  }

  const initialData = await fetchAdminOverviewData();
  return <AdminDashboardView initialData={initialData} />;
}
