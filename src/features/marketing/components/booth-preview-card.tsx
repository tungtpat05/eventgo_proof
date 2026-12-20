import React from 'react';
import { getTranslations } from 'next-intl/server';
import { BoothPreviewInteractive } from './booth-preview-interactive';

export async function BoothPreviewCard() {
  const t = await getTranslations('marketing.evidenceDemo');

  return (
    <BoothPreviewInteractive
      boothName={t('boothName')}
      supervisorName={t('supervisorName')}
      checklistItem={t('checklistItem')}
      statusVerified={t('statusVerified')}
      timestamp={t('timestamp')}
      photoSpec={t('photoSpec')}
      complianceRatio={t('complianceRatio')}
      checklistPass={t('checklistPass')}
      tabApproved={t('previewTabApproved')}
      tabPending={t('previewTabPending')}
      tabRejected={t('previewTabRejected')}
      pendingNote={t('previewPendingNote')}
      rejectedNote={t('previewRejectedNote')}
      gpsTag={t('gpsTag')}
      boothCardTitle={t('boothCardTitle')}
    />
  );
}
