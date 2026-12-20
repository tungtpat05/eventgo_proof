'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight, CheckCircle2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface WizardHeaderProps {
  campaignTitle?: string;
  isSaved?: boolean;
}

export function WizardHeader({
  campaignTitle,
  isSaved = true,
}: WizardHeaderProps) {
  const t = useTranslations('campaigns.wizard.header');

  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
      <div>
        <div className="flex items-center gap-1.5 text-xs text-[var(--cust-muted,#52525b)] font-medium mb-1">
          <Link href="/campaigns/managed" className="hover:text-[var(--cust-fg,#18181b)] transition-colors">
            {t('managedCampaigns')}
          </Link>
          <ChevronRight className="h-3 w-3 opacity-60" />
          <span className="truncate max-w-xs text-[var(--cust-fg,#18181b)]">
            {campaignTitle ? campaignTitle : t('createNew')}
          </span>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
            {campaignTitle ? t('setupPrefix', { title: campaignTitle }) : t('createNew')}
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)] border border-[var(--cust-border,#e4e4e7)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--cust-brand-tile,#e2f051)] ring-1 ring-black/15" />
            {t('draftBadge')}
          </span>
        </div>

        <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">
          {t('subtitle')}
        </p>
      </div>

      <div className="shrink-0 self-start sm:self-auto">
        <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 border border-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
          <div>
            <div className="leading-tight">{isSaved ? t('saved') : t('saving')}</div>
            <div className="text-[10px] font-normal text-emerald-700/80">{t('autosavedTip')}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
