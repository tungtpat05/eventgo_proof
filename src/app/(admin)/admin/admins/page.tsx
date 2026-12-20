import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { fetchAdminMembersAndInvitesData } from '@/features/admin/queries/admin-queries';
import { AdminMembersView } from '@/features/admin/components/admin-members-view';

export default async function AdminMembersPage() {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    redirect('/login');
  }
  if (!session.user.isSystemAdmin) {
    redirect('/dashboard');
  }

  const { admins, invites } = await fetchAdminMembersAndInvitesData();
  return (
    <AdminMembersView
      initialAdmins={admins}
      initialInvites={invites}
    />
  );
}
