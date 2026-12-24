import React from 'react';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound, redirect } from 'next/navigation';
import { getLocationDetailsUseCase } from '@/application/use-cases/locations/get-location-details';
import { getCampaignDetailsUseCase } from '@/application/use-cases/campaigns/get-campaign-details';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';
import { SupabaseChecklistRepository } from '@/infrastructure/repositories/supabase-checklist-repository';
import { CampaignRole } from '@/domain/enums';
import { SupervisorSubmitForm } from '@/features/submissions/components/supervisor-submit-form';
import {
  groupChecklistsByBooth,
  selectAssignedLocationBooths,
} from '@/features/submissions/lib/location-submit-helpers';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('operations.submissions');
  return {
    title: t('metaTitle'),
  };
}

interface SubmitPageProps {
  params: Promise<{ id: string }>;
}

export default async function LocationSubmitPage({ params }: SubmitPageProps) {
  const { id } = await params;

  const session = await getCurrentUserSession();
  if (!session) redirect('/login');

  const supabase = await createServerSupabaseClient();

  let location;
  let campaign;
  let member;
  try {
    location = await getLocationDetailsUseCase(id);
    const [fetchedCampaign, memberRes] = await Promise.all([
      getCampaignDetailsUseCase(location.campaignId),
      supabase
        .from('campaign_members')
        .select('id, role, status')
        .eq('campaign_id', location.campaignId)
        .eq('user_id', session.user.id)
        .maybeSingle(),
    ]);
    if (memberRes.error) throw new Error(memberRes.error.message);
    campaign = fetchedCampaign;
    member = memberRes.data;
  } catch {
    notFound();
  }

  if (
    campaign.currentUserRole !== CampaignRole.SUPERVISOR ||
    !member ||
    member.status !== 'ACTIVE' ||
    member.role !== CampaignRole.SUPERVISOR
  ) {
    notFound();
  }

  const assignedBooths = selectAssignedLocationBooths(
    location.booths || [],
    member.id
  );
  const checklistRepo = new SupabaseChecklistRepository();
  const checklistItems = await checklistRepo.findByBooths(
    assignedBooths.map((booth) => booth.id)
  );
  const checklistsByBooth = groupChecklistsByBooth(checklistItems);
  const supervisorName = session.user.fullName || session.user.email;

  return (
    <SupervisorSubmitForm
      location={location}
      assignedBooths={assignedBooths}
      checklistsByBooth={checklistsByBooth}
      supervisorName={supervisorName}
    />
  );
}
