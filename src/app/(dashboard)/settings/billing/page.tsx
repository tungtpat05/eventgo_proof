import React from 'react';
import { redirect } from 'next/navigation';
import { fetchBillingPageData } from '@/features/subscriptions/queries/billing-queries';
import { BillingView } from '@/features/subscriptions/components/billing-view';

export default async function BillingPage() {
  const data = await fetchBillingPageData();
  if (!data) {
    redirect('/login');
  }

  return (
    <BillingView
      initialSummary={data.summary}
      initialPlanConfigs={data.planConfigs}
      initialTransactions={data.transactions}
    />
  );
}
