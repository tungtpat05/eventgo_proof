import React from 'react';
import { notFound, redirect } from 'next/navigation';
import { getCampaignWizardDataUseCase } from '@/application/use-cases/campaigns/get-campaign-wizard-data';
import { CampaignWizard } from '@/features/campaigns/components/wizard/campaign-wizard';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('campaigns.wizard');
  return {
    title: t('metaTitle'),
  };
}

interface WizardPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string }>;
}

export default async function CampaignWizardPage({
  params,
  searchParams,
}: WizardPageProps) {
  const { id } = await params;
  const { step } = await searchParams;

  const initialStep = step ? parseInt(step, 10) : 1;

  let wizardData = null;
  try {
    wizardData = await getCampaignWizardDataUseCase(id);
  } catch (err: unknown) {
    // Preserve internal Next.js navigation signals (notFound / redirect)
    if (err && typeof err === 'object' && 'digest' in err) {
      throw err;
    }

    console.error('Wizard error for campaign', id, ':', err);
    const t = await getTranslations('campaigns.wizard');
    const errObj = err as { name?: string; message?: string } | undefined;
    const msg = errObj?.message?.toLowerCase() ?? '';
    const isAuthError =
      errObj?.name === 'AuthorizationError' ||
      msg.includes('forbidden') ||
      msg.includes('permission') ||
      msg.includes('quy\u1ec1n');
    redirect(`/campaigns/managed?error=${encodeURIComponent(isAuthError ? t('errForbidden') : t('errLoadFailed'))}`);
  }

  if (!wizardData) {
    notFound();
  }

  return (
    <CampaignWizard
      initialData={wizardData}
      initialStep={!isNaN(initialStep) ? initialStep : 1}
    />
  );
}
