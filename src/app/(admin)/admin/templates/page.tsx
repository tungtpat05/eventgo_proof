import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { fetchAdminChecklistTemplatesData } from '@/features/admin/queries/admin-queries';
import { AdminTemplatesView } from '@/features/admin/components/admin-templates-view';

export default async function AdminTemplatesPage() {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    redirect('/login');
  }
  if (!session.user.isSystemAdmin) {
    redirect('/dashboard');
  }

  const initialTemplates = await fetchAdminChecklistTemplatesData();
  return <AdminTemplatesView initialTemplates={initialTemplates} />;
}
