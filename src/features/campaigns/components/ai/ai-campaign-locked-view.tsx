'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';

export function AiCampaignLockedView() {
  const t = useTranslations('campaigns.aiBuilder.locked');

  return (
    <div className="rounded-2xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 sm:p-10 shadow-[var(--cust-shadow-card)]">
      <div className="max-w-2xl space-y-5">
        <div className="inline-flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] flex items-center justify-center shrink-0">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <Badge variant="lime">{t('badge')}</Badge>
        </div>

        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
            {t('title')}
          </h1>
          <p className="text-sm text-[var(--cust-muted,#52525b)] leading-relaxed">
            {t('description')}
          </p>
        </div>

        <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--cust-fg,#18181b)]">
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>{t('feature1')}</span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>{t('feature2')}</span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>{t('feature3')}</span>
          </li>
        </ul>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link
            href="/settings/billing"
            className={cn(buttonVariants({ variant: 'brand', size: 'default' }), 'gap-2')}
          >
            <span>{t('upgradeCta')}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/campaigns/new?mode=manual"
            className={buttonVariants({ variant: 'outline', size: 'default' })}
          >
            {t('manualFallback')}
          </Link>
        </div>
      </div>
    </div>
  );
}
