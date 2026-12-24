import React from 'react';
import { NewCampaignStep1 } from '@/features/campaigns/components/wizard/new-campaign-step1';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('campaigns.wizard');
  return {
    title: t('metaNewTitle'),
  };
}

export default function NewCampaignPage() {
  return <NewCampaignStep1 />;
}
