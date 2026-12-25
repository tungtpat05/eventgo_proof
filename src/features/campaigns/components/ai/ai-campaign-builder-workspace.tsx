'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { AiBriefDraft } from '@/application/validation/ai-brief-schema';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AiBriefIntakeForm } from '@/features/campaigns/components/ai/ai-brief-intake-form';
import { AiBriefPreviewEditor } from '@/features/campaigns/components/ai/ai-brief-preview-editor';
import { AlertTriangle, ChevronRight } from 'lucide-react';

export function AiCampaignBuilderWorkspace() {
  const t = useTranslations('campaigns.aiBuilder.workspace');
  const tWizardHeader = useTranslations('campaigns.wizard.header');
  const tLocked = useTranslations('campaigns.aiBuilder.locked');

  const [briefText, setBriefText] = useState('');
  const [draft, setDraft] = useState<AiBriefDraft | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [showRescanConfirm, setShowRescanConfirm] = useState(false);

  const handleDraftParsed = (parsedDraft: AiBriefDraft) => {
    setDraft(parsedDraft);
    setIsDirty(false);
  };

  const handleDraftChange = (nextDraft: AiBriefDraft) => {
    setDraft(nextDraft);
    setIsDirty(true);
  };

  const handleRequestRescan = () => {
    if (!isDirty) {
      setDraft(null);
      return;
    }
    setShowRescanConfirm(true);
  };

  const handleConfirmRescan = () => {
    setShowRescanConfirm(false);
    setDraft(null);
    setIsDirty(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-1.5 text-xs text-[var(--cust-muted,#52525b)] font-medium mb-1">
          <Link href="/campaigns/managed" className="hover:text-[var(--cust-fg,#18181b)] transition-colors">
            {tWizardHeader('managedCampaigns')}
          </Link>
          <ChevronRight className="h-3 w-3 opacity-60" />
          <span className="truncate text-[var(--cust-fg,#18181b)]">{tLocked('title')}</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
          {tLocked('title')}
        </h1>
      </div>

      {draft === null ? (
        <AiBriefIntakeForm
          briefText={briefText}
          onBriefTextChange={setBriefText}
          onDraftParsed={handleDraftParsed}
        />
      ) : (
        <AiBriefPreviewEditor
          draft={draft}
          onDraftChange={handleDraftChange}
          onRequestRescan={handleRequestRescan}
        />
      )}

      <Dialog open={showRescanConfirm} onOpenChange={setShowRescanConfirm}>
        <DialogContent className="sm:max-w-md bg-white rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base sm:text-lg font-bold text-[var(--cust-fg,#18181b)] flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
              <span>{t('confirmRescanTitle')}</span>
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-[var(--cust-muted,#52525b)] pt-1">
              {t('confirmRescanDesc')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowRescanConfirm(false)}
            >
              {t('confirmRescanCancel')}
            </Button>
            <Button type="button" size="sm" onClick={handleConfirmRescan}>
              {t('confirmRescanConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
