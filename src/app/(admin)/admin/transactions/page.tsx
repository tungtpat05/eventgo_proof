import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { fetchAdminTransactionsData } from '@/features/admin/queries/admin-queries';
import { AdminTransactionsView } from '@/features/admin/components/admin-transactions-view';

export default async function AdminTransactionsPage() {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    redirect('/login');
  }
  if (!session.user.isSystemAdmin) {
    redirect('/dashboard');
  }

  const initialTransactions = await fetchAdminTransactionsData();
  return <AdminTransactionsView initialTransactions={initialTransactions} />;
}
