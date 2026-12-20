'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, CheckCircle, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface WizardFooterProps {
  currentStep: number;
  onBack?: () => void;
  onNext?: () => void;
  isNextLoading?: boolean;
  nextText?: string;
  showSaveDraft?: boolean;
  onSaveDraft?: () => void;
  onCancel?: () => void;
  cancelText?: string;
}

export function WizardFooter({
  currentStep,
  onBack,
  onNext,
  isNextLoading = false,
  nextText,
  showSaveDraft = false,
  onSaveDraft,
  onCancel,
  cancelText,
}: WizardFooterProps) {
  const t = useTranslations('campaigns.wizard.footer');
  const tActions = useTranslations('common.actions');

  const resolvedNextText = nextText || (currentStep === 5 ? t('activateCampaign') : t('continue'));
  const resolvedCancelText = cancelText || tActions('cancel');

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-4 pt-6 border-t border-[var(--cust-border,#e4e4e7)] mt-8">
      <div>
        {currentStep > 1 && onBack ? (
          <Button
            type="button"
            variant="outline"
            onClick={onBack}
            className="text-xs font-medium h-9.5 px-4 gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            {t('back')}
          </Button>
        ) : onCancel ? (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="text-xs font-medium hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50/50 h-9.5 px-4 gap-1.5"
          >
            <X className="h-4 w-4" />
            {resolvedCancelText}
          </Button>
        ) : (
          <div />
        )}
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-3">
        <span className="text-xs text-[var(--cust-muted,#52525b)] hidden md:inline-block">
          {t('autoSaved')}
        </span>

        {showSaveDraft && onSaveDraft && (
          <Button
            type="button"
            variant="outline"
            onClick={onSaveDraft}
            className="text-xs font-semibold h-10 px-4"
          >
            {t('saveDraftExit')}
          </Button>
        )}

        {onNext && (
          <Button
            type="button"
            onClick={onNext}
            isLoading={isNextLoading}
            className="h-10 px-5 gap-1.5 text-xs sm:text-sm"
          >
            <span>{resolvedNextText}</span>
            {currentStep === 5 ? (
              <CheckCircle className="h-4 w-4 ml-0.5" />
            ) : (
              <ArrowRight className="h-4 w-4 ml-0.5" />
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
