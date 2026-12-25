'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { AiBriefDraft } from '@/application/validation/ai-brief-schema';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ACCEPTED_AI_BRIEF_FILE_INPUT,
  AI_BRIEF_SAMPLE_SCENARIOS,
  MAX_AI_BRIEF_TEXT_CHARS,
  formatMegabytes,
  prepareBriefFileForUpload,
} from '@/features/campaigns/lib/ai-brief-client-utils';
import { cn } from '@/lib/utils';
import {
  AlertCircle,
  ArrowRight,
  Download,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

export interface AiBriefIntakeFormProps {
  briefText: string;
  onBriefTextChange: (nextText: string) => void;
  onDraftParsed: (draft: AiBriefDraft) => void;
}

interface AttachedBriefFile {
  file: File;
  wasCompressed: boolean;
  originalSizeBytes: number;
  finalSizeBytes: number;
}

interface IntakeErrorState {
  message: string;
  showBillingLink?: boolean;
  showManualFallback?: boolean;
}

export function AiBriefIntakeForm({
  briefText,
  onBriefTextChange,
  onDraftParsed,
}: AiBriefIntakeFormProps) {
  const t = useTranslations('campaigns.aiBuilder.intake');
  const tSamples = useTranslations('campaigns.aiBuilder.samples');
  const locale = useLocale();
  const numberLocale = locale === 'en' ? 'en-US' : 'vi-VN';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [attachedFile, setAttachedFile] = useState<AttachedBriefFile | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorState, setErrorState] = useState<IntakeErrorState | null>(null);

  const templateHref =
    locale === 'en'
      ? '/templates/EventGo_Event_Brief_Template_EN.docx'
      : '/templates/EventGo_Event_Brief_Template_VI.docx';

  const processSelectedFile = async (rawFile: File | null | undefined) => {
    if (!rawFile || isSubmitting) return;
    setErrorState(null);
    setIsCompressing(true);

    try {
      const prepared = await prepareBriefFileForUpload(rawFile);
      if (!prepared.ok) {
        setAttachedFile(null);
        setErrorState({ message: t(prepared.errorKey) });
        return;
      }

      setAttachedFile({
        file: prepared.file,
        wasCompressed: prepared.wasCompressed,
        originalSizeBytes: prepared.originalSizeBytes,
        finalSizeBytes: prepared.finalSizeBytes,
      });
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    await processSelectedFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isSubmitting || isCompressing) return;
    const file = e.dataTransfer.files?.[0];
    await processSelectedFile(file);
  };

  const handleSelectSample = (scenarioId: 'supermarket' | 'mall' | 'roadshow') => {
    if (isSubmitting) return;
    setErrorState(null);
    onBriefTextChange(tSamples(`${scenarioId}.briefText`));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isCompressing) return;

    const trimmed = briefText.trim();
    if (!attachedFile && trimmed.length < 10) {
      setErrorState({ message: t('errInputRequired') });
      return;
    }

    if (trimmed.length > MAX_AI_BRIEF_TEXT_CHARS) {
      setErrorState({
        message: t('errTextTooLong', { max: MAX_AI_BRIEF_TEXT_CHARS.toLocaleString(numberLocale) }),
      });
      return;
    }

    setIsSubmitting(true);
    setErrorState(null);

    try {
      const formData = new FormData();
      formData.set('locale', locale === 'en' ? 'en' : 'vi');
      if (trimmed) {
        formData.set('briefText', trimmed);
      }
      if (attachedFile) {
        formData.set('briefFile', attachedFile.file);
      }

      const response = await fetch('/api/ai/parse-brief', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as
        | { success: true; data: AiBriefDraft }
        | { success: false; error?: string; errorCode?: string }
        | null;

      if (!response.ok || !payload || !payload.success) {
        const errorCode = payload && !payload.success ? payload.errorCode : undefined;
        const message =
          (payload && !payload.success && payload.error) || t('errGenericParse');
        setErrorState({
          message,
          showBillingLink:
            errorCode === 'ERR_PLAN_UPGRADE_REQUIRED' ||
            (response.status === 403 && errorCode !== 'ERR_FORBIDDEN'),
          showManualFallback:
            response.status === 429 ||
            response.status === 502 ||
            response.status === 503 ||
            response.status === 422,
        });
        return;
      }

      onDraftParsed(payload.data);
    } catch {
      setErrorState({
        message: t('errNetwork'),
        showManualFallback: true,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
      <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-base sm:text-lg font-bold text-[var(--cust-fg,#18181b)]">
                {t('title')}
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm text-[var(--cust-muted,#52525b)] mt-0.5">
                {t('subtitle')}
              </CardDescription>
            </div>
          </div>

          <Badge variant="lime" className="shrink-0">
            {t('badge')}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-5 sm:p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Brief Textarea */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="ai-brief-text"
                className="text-xs sm:text-sm font-semibold text-[var(--cust-fg,#18181b)]"
              >
                {t('textLabel')}
              </label>
              <span className="text-[11px] font-medium text-[var(--cust-muted,#52525b)] tabular-nums">
                {t('textHint', {
                  count: briefText.length.toLocaleString(numberLocale),
                  max: MAX_AI_BRIEF_TEXT_CHARS.toLocaleString(numberLocale),
                })}
              </span>
            </div>

            <textarea
              id="ai-brief-text"
              rows={7}
              value={briefText}
              disabled={isSubmitting}
              onChange={(e) => {
                setErrorState(null);
                onBriefTextChange(e.target.value);
              }}
              placeholder={t('textPlaceholder')}
              className="w-full min-w-0 rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-3.5 py-3 text-xs sm:text-sm text-[var(--cust-fg,#18181b)] placeholder:text-[var(--cust-muted,#52525b)]/75 outline-hidden transition-colors focus-visible:border-[var(--cust-border-focus,#18181b)] focus-visible:ring-2 focus-visible:ring-[var(--cust-ring-focus,rgba(24,24,27,0.14))] disabled:opacity-60"
            />
          </div>

          {/* Sample Scenarios & Optional Template Download */}
          <div className="rounded-xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 p-4 space-y-3.5">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                {t('sampleHeading')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {AI_BRIEF_SAMPLE_SCENARIOS.map((scenario) => (
                  <button
                    key={scenario.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleSelectSample(scenario.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-brand-tile,#e2f051)]/35 hover:border-[#18181b]/40 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3 text-[var(--cust-muted,#52525b)] shrink-0" />
                    <span>{tSamples(`${scenario.id}.label`)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--cust-border,#e4e4e7)] pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-medium text-[var(--cust-fg,#18181b)]">
                  {t('optionalTemplateHint')}
                </p>
                <p className="text-[11px] text-[var(--cust-muted,#52525b)]">
                  {t('optionalTemplateNote')}
                </p>
              </div>
              <a
                href={templateHref}
                download
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'sm' }),
                  'gap-1.5 self-start sm:self-auto shrink-0 whitespace-nowrap bg-white'
                )}
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>{t('optionalTemplateLink')}</span>
              </a>
            </div>
          </div>

          {/* File Dropzone */}
          <div className="space-y-2">
            <label
              htmlFor="ai-brief-file-input"
              className="block text-xs sm:text-sm font-semibold text-[var(--cust-fg,#18181b)]"
            >
              {t('fileLabel')}
            </label>

            <input
              ref={fileInputRef}
              id="ai-brief-file-input"
              type="file"
              accept={ACCEPTED_AI_BRIEF_FILE_INPUT}
              onChange={handleFileInputChange}
              disabled={isSubmitting || isCompressing}
              className="hidden"
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isSubmitting && !isCompressing) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={cn(
                'rounded-xl border-2 border-dashed p-5 text-center transition-colors',
                isDragging
                  ? 'border-[#18181b] bg-[var(--cust-brand-tile,#e2f051)]/15'
                  : 'border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/30'
              )}
            >
              {isCompressing ? (
                <div className="flex flex-col items-center justify-center gap-2 py-2">
                  <Loader2 className="h-6 w-6 animate-spin text-[var(--cust-fg,#18181b)]" />
                  <p className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                    {t('compressingImage')}
                  </p>
                </div>
              ) : attachedFile ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left bg-white rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] p-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--cust-brand-tile,#e2f051)]/45 text-[var(--cust-fg,#18181b)]">
                      <FileText className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs sm:text-sm font-semibold text-[var(--cust-fg,#18181b)] truncate">
                        {attachedFile.file.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--cust-muted,#52525b)]">
                        <span className="tabular-nums">
                          {formatMegabytes(attachedFile.finalSizeBytes)} MB
                        </span>
                        {attachedFile.wasCompressed && (
                          <Badge variant="success" className="text-[10px] py-0">
                            {t('compressedBadge', {
                              originalMb: formatMegabytes(attachedFile.originalSizeBytes),
                              compressedMb: formatMegabytes(attachedFile.finalSizeBytes),
                            })}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={t('removeFileAria')}
                    disabled={isSubmitting}
                    onClick={() => {
                      setAttachedFile(null);
                      setErrorState(null);
                    }}
                    className="self-end sm:self-center inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--cust-muted,#52525b)] hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-[var(--cust-border,#e4e4e7)] text-[var(--cust-fg,#18181b)]">
                    <Upload className="h-4.5 w-4.5" />
                  </div>
                  <div className="space-y-1">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs sm:text-sm font-semibold text-[var(--cust-fg,#18181b)] underline underline-offset-4 hover:opacity-80 cursor-pointer"
                    >
                      {t('dropzonePrompt')}
                    </button>
                    <p className="text-[11px] text-[var(--cust-muted,#52525b)]">
                      {t('dropzoneFormats')}
                    </p>
                    <p className="text-[11px] font-medium text-[var(--cust-muted,#52525b)]">
                      {t('dropzoneSizeHint')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Inline / Server Error Alert */}
          {errorState && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-900 space-y-2.5 text-xs"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
                <span className="font-medium leading-relaxed">{errorState.message}</span>
              </div>
              {(errorState.showBillingLink || errorState.showManualFallback) && (
                <div className="flex flex-wrap items-center gap-2 pl-6">
                  {errorState.showBillingLink && (
                    <Link
                      href="/settings/billing"
                      className={cn(
                        buttonVariants({ variant: 'outline', size: 'sm' }),
                        'h-8 text-xs gap-1.5 bg-white border-rose-300 text-rose-900'
                      )}
                    >
                      <span>{t('upgradeLink')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                  {errorState.showManualFallback && (
                    <Link
                      href="/campaigns/new?mode=manual"
                      className={cn(
                        buttonVariants({ variant: 'outline', size: 'sm' }),
                        'h-8 text-xs gap-1.5 bg-white border-rose-300 text-rose-900'
                      )}
                    >
                      <span>{t('manualFallbackLink')}</span>
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Submit Row */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[var(--cust-border,#e4e4e7)]">
            <Button
              type="submit"
              variant="brand"
              size="lg"
              isLoading={isSubmitting}
              disabled={isSubmitting || isCompressing}
              className="w-full sm:w-auto gap-2"
            >
              {!isSubmitting && <Sparkles className="h-4 w-4 shrink-0" />}
              <span>{isSubmitting ? t('submittingBtn') : t('submitBtn')}</span>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
