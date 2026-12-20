import React from 'react';
import { notFound } from 'next/navigation';
import { getLocationDetailsUseCase } from '@/application/use-cases/locations/get-location-details';
import { getChecklistItemsUseCase } from '@/application/use-cases/checklists/get-checklist-items';
import { SupervisorSubmitForm } from '@/features/submissions/components/supervisor-submit-form';
import { Metadata } from 'next';
import { getCampaignDetailsUseCase } from '@/application/use-cases/campaigns/get-campaign-details';
import { CampaignRole } from '@/domain/enums';

export const metadata: Metadata = {
  title: 'Nộp Bằng Chứng Nghiệm Thu — EventGo Proof',
};

interface SubmitPageProps {
  params: Promise<{ id: string }>;
}

export default async function LocationSubmitPage({ params }: SubmitPageProps) {
  const { id } = await params;

  let location;
  let campaign;
  let checklistItems;
  try {
    location = await getLocationDetailsUseCase(id);
    const [fetchedCampaign, fetchedChecklist] = await Promise.all([
      getCampaignDetailsUseCase(location.campaignId),
      getChecklistItemsUseCase(location.campaignId),
    ]);
    campaign = fetchedCampaign;
    checklistItems = fetchedChecklist;
  } catch {
    notFound();
  }

  if (campaign.currentUserRole !== CampaignRole.SUPERVISOR) notFound();

  return <SupervisorSubmitForm location={location} checklistItems={checklistItems} />;
}
