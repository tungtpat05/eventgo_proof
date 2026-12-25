'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Briefcase, Lock, Sparkles } from 'lucide-react';

export interface NewCampaignModeSwitcherProps {
  mode: 'manual' | 'ai';
  canUseAiBuilder: boolean;
}

export function NewCampaignModeSwitcher({
  mode,
  canUseAiBuilder,
}: NewCampaignModeSwitcherProps) {
  const t = useTranslations('campaigns.modeSwitcher');

  return (
    <nav
      aria-label={t('ariaLabel')}
      className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-1"
    >
      <Link
        href="/campaigns/new?mode=manual"
        aria-current={mode === 'manual' ? 'page' : undefined}
        className={cn(
          'inline-flex min-w-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
          mode === 'manual'
            ? 'bg-[var(--cust-primary,#18181b)] text-white shadow-2xs'
            : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-item-hover,#f1f1f3)] hover:text-[var(--cust-fg,#18181b)]'
        )}
      >
        <Briefcase className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{t('manualTab')}</span>
      </Link>

      <Link
        href="/campaigns/new?mode=ai"
        aria-current={mode === 'ai' ? 'page' : undefined}
        className={cn(
          'inline-flex min-w-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
          mode === 'ai'
            ? 'bg-[var(--cust-primary,#18181b)] text-white shadow-2xs'
            : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-item-hover,#f1f1f3)] hover:text-[var(--cust-fg,#18181b)]'
        )}
      >
        {!canUseAiBuilder ? (
          <Lock className="h-3.5 w-3.5 shrink-0 opacity-80" />
        ) : (
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="truncate">{t('aiTab')}</span>
        <Badge
          variant="lime"
          className="px-1.5 py-0 text-[10px] leading-4 tracking-wide shrink-0"
        >
          {t('proBadge')}
        </Badge>
      </Link>
    </nav>
  );
}
