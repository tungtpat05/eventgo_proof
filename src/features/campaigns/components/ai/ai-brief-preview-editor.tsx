'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type {
  AiBriefBoothDraft,
  AiBriefChecklistItemDraft,
  AiBriefDraft,
  AiBriefLocationDraft,
} from '@/application/validation/ai-brief-schema';
import { ChecklistCategory } from '@/domain/enums';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckboxControl } from '@/components/ui/checkbox-control';
import { Input } from '@/components/ui/input';
import { SelectMenu } from '@/components/ui/select-menu';
import { createCampaignFromAiDraftAction } from '@/features/campaigns/actions/campaign-wizard-actions';
import {
  createEmptyBoothDraft,
  createEmptyChecklistItemDraft,
  createEmptyLocationDraft,
  shouldAutoExpandCompanyDetails,
  submitAiBriefDraft,
  validateDraftForSubmission,
} from '@/features/campaigns/lib/ai-brief-client-utils';
import { getChecklistCategoryLabel } from '@/lib/i18n/enum-presenters';
import { cn } from '@/lib/utils';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Info,
  Mail,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Sparkles,
  Store,
  Trash2,
} from 'lucide-react';

export interface AiBriefPreviewEditorProps {
  draft: AiBriefDraft;
  onDraftChange: (nextDraft: AiBriefDraft) => void;
  onRequestRescan: () => void;
}

export function AiBriefPreviewEditor({
  draft,
  onDraftChange,
  onRequestRescan,
}: AiBriefPreviewEditorProps) {
  const router = useRouter();
  const t = useTranslations('campaigns.aiBuilder.preview');
  const tLocked = useTranslations('campaigns.aiBuilder.locked');
  const tRoles = useTranslations('roles');

  const validation = useMemo(() => validateDraftForSubmission(draft), [draft]);
  const [showCompanyDetails, setShowCompanyDetails] = useState(
    () => shouldAutoExpandCompanyDetails(draft) || validation.hasMissingCompanyDetails
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{
    message: string;
    requiresUpgrade: boolean;
  } | null>(null);

  const totalBooths = useMemo(
    () => draft.locations.reduce((acc, loc) => acc + loc.booths.length, 0),
    [draft.locations]
  );

  const categoryOptions = useMemo(
    () =>
      Object.values(ChecklistCategory).map((cat) => ({
        value: cat,
        label: getChecklistCategoryLabel(cat, tRoles),
      })),
    [tRoles]
  );

  const updateCampaignField = (
    field: keyof AiBriefDraft['campaign'],
    value: string
  ) => {
    onDraftChange({
      ...draft,
      campaign: {
        ...draft.campaign,
        [field]: value,
      },
    });
  };

  const updateLocation = (
    tempId: string,
    updater: (loc: AiBriefLocationDraft) => AiBriefLocationDraft
  ) => {
    onDraftChange({
      ...draft,
      locations: draft.locations.map((loc) => (loc.tempId === tempId ? updater(loc) : loc)),
    });
  };

  const addLocation = () => {
    onDraftChange({
      ...draft,
      locations: [...draft.locations, createEmptyLocationDraft()],
    });
  };

  const removeLocation = (tempId: string) => {
    onDraftChange({
      ...draft,
      locations: draft.locations.filter((loc) => loc.tempId !== tempId),
    });
  };

  const addBooth = (locationTempId: string) => {
    updateLocation(locationTempId, (loc) => ({
      ...loc,
      booths: [...loc.booths, createEmptyBoothDraft()],
    }));
  };

  const updateBooth = (
    locationTempId: string,
    boothTempId: string,
    updater: (booth: AiBriefBoothDraft) => AiBriefBoothDraft
  ) => {
    updateLocation(locationTempId, (loc) => ({
      ...loc,
      booths: loc.booths.map((b) => (b.tempId === boothTempId ? updater(b) : b)),
    }));
  };

  const removeBooth = (locationTempId: string, boothTempId: string) => {
    updateLocation(locationTempId, (loc) => ({
      ...loc,
      booths: loc.booths.filter((b) => b.tempId !== boothTempId),
    }));
  };

  const addChecklistItem = () => {
    onDraftChange({
      ...draft,
      checklistItems: [...draft.checklistItems, createEmptyChecklistItemDraft()],
    });
  };

  const updateChecklistItem = (
    tempId: string,
    updater: (item: AiBriefChecklistItemDraft) => AiBriefChecklistItemDraft
  ) => {
    onDraftChange({
      ...draft,
      checklistItems: draft.checklistItems.map((item) =>
        item.tempId === tempId ? updater(item) : item
      ),
    });
  };

  const removeChecklistItem = (tempId: string) => {
    onDraftChange({
      ...draft,
      checklistItems: draft.checklistItems.filter((item) => item.tempId !== tempId),
    });
  };

  const handleCreateCampaign = async () => {
    if (isSubmitting || !validation.isValid || !validation.zodResult.success) return;

    await submitAiBriefDraft({
      data: validation.zodResult.data,
      submitDraft: createCampaignFromAiDraftAction,
      onSuccessRedirect: (campaignId) => {
        router.push(`/campaigns/${campaignId}/wizard?step=4`);
      },
      setIsSubmitting,
      setSubmitError,
      fallbackErrorMessage: t('errSubmitGeneric'),
    });
  };

  const campaignErr = validation.errors.campaign;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-4 sm:p-5 shadow-[var(--cust-shadow-card)]">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[var(--cust-fg,#18181b)]">
              {t('title')}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--cust-muted,#52525b)] mt-0.5">
              {t('subtitle')}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isSubmitting}
          onClick={onRequestRescan}
          className="gap-1.5 self-start sm:self-auto shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t('rescanBtn')}</span>
        </Button>
      </div>

      {/* AI Notes: Assumptions & Missing Info Hints */}
      {(draft.assumptions.length > 0 || draft.missingInfoHints.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {draft.assumptions.length > 0 && (
            <div className="rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--cust-fg,#18181b)]">
                <Info className="h-4 w-4 text-[var(--cust-muted,#52525b)] shrink-0" />
                <span>{t('assumptionsTitle')}</span>
              </div>
              <ul className="space-y-1 text-xs text-[var(--cust-muted,#52525b)] list-disc pl-5">
                {draft.assumptions.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {draft.missingInfoHints.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                <span>{t('hintsTitle')}</span>
              </div>
              <ul className="space-y-1 text-xs text-amber-900/90 list-disc pl-5">
                {draft.missingInfoHints.map((hint, idx) => (
                  <li key={idx}>{hint}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Missing-Fields Stop Banner */}
      {!validation.isValid && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:p-5 text-rose-900 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-5 w-5 text-rose-700 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <h3 className="text-sm font-bold text-rose-950">
                {t('missingBannerTitle')}
              </h3>
              <p className="text-xs text-rose-800 leading-relaxed">
                {t('missingBannerDesc')}
              </p>
            </div>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-7 text-xs font-medium text-rose-900 list-disc">
            {validation.missingSummaryCodes.map((code) => (
              <li key={code}>{t(`summary.${code}`)}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Section 1: Campaign Info */}
      <Card className="border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
        <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 p-4 sm:p-5">
          <CardTitle className="text-sm sm:text-base font-bold">
            {t('sectionCampaignTitle')}
          </CardTitle>
          <CardDescription className="text-xs">{t('sectionCampaignDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="ai-camp-title" className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                {t('fieldTitle')} <span className="text-rose-600">*</span>
              </label>
              <Input
                id="ai-camp-title"
                value={draft.campaign.title}
                onChange={(e) => updateCampaignField('title', e.target.value)}
                error={
                  campaignErr.title === 'maxLength'
                    ? t('errTitleMax')
                    : campaignErr.title === 'minLength'
                    ? t('errTitleMin')
                    : undefined
                }
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ai-camp-brand" className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                {t('fieldBrand')} <span className="text-rose-600">*</span>
              </label>
              <Input
                id="ai-camp-brand"
                value={draft.campaign.brandName}
                onChange={(e) => updateCampaignField('brandName', e.target.value)}
                error={
                  campaignErr.brandName === 'maxLength'
                    ? t('errBrandMax')
                    : campaignErr.brandName === 'minLength'
                    ? t('errBrandMin')
                    : undefined
                }
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ai-camp-company" className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                {t('fieldCompany')} <span className="text-rose-600">*</span>
              </label>
              <Input
                id="ai-camp-company"
                value={draft.campaign.companyName}
                onChange={(e) => updateCampaignField('companyName', e.target.value)}
                error={
                  campaignErr.companyName === 'maxLength'
                    ? t('errCompanyMax')
                    : campaignErr.companyName === 'minLength'
                    ? t('errCompanyMin')
                    : undefined
                }
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ai-camp-start"
                className="text-xs font-semibold text-[var(--cust-fg,#18181b)] flex items-center gap-1.5"
              >
                <Calendar className="h-3.5 w-3.5 text-[var(--cust-muted,#52525b)]" />
                <span>{t('fieldStartDate')} <span className="text-rose-600">*</span></span>
              </label>
              <Input
                id="ai-camp-start"
                type="date"
                value={draft.campaign.startDate}
                onChange={(e) => updateCampaignField('startDate', e.target.value)}
                error={campaignErr.startDate ? t('errStartDate') : undefined}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ai-camp-end"
                className="text-xs font-semibold text-[var(--cust-fg,#18181b)] flex items-center gap-1.5"
              >
                <Calendar className="h-3.5 w-3.5 text-[var(--cust-muted,#52525b)]" />
                <span>{t('fieldEndDate')} <span className="text-rose-600">*</span></span>
              </label>
              <Input
                id="ai-camp-end"
                type="date"
                value={draft.campaign.endDate}
                onChange={(e) => updateCampaignField('endDate', e.target.value)}
                error={
                  campaignErr.endDate === 'endBeforeStart'
                    ? t('errEndBeforeStart')
                    : campaignErr.endDate === 'invalidDate'
                    ? t('errEndDate')
                    : undefined
                }
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ai-camp-desc" className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
              {t('fieldDescription')}
            </label>
            <textarea
              id="ai-camp-desc"
              rows={2}
              value={draft.campaign.description}
              onChange={(e) => updateCampaignField('description', e.target.value)}
              className="w-full min-w-0 rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[var(--cust-fg,#18181b)] outline-hidden transition-colors focus-visible:border-[var(--cust-border-focus,#18181b)] focus-visible:ring-2 focus-visible:ring-[var(--cust-ring-focus,rgba(24,24,27,0.14))]"
            />
          </div>

          {/* Collapsible Corporate & Contact Details */}
          <div className="pt-1">
            <button
              type="button"
              aria-expanded={showCompanyDetails}
              onClick={() => setShowCompanyDetails((prev) => !prev)}
              className={cn(
                'w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer text-left',
                validation.hasMissingCompanyDetails
                  ? 'border-rose-300 bg-rose-50/40 hover:bg-rose-50/70'
                  : 'border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/60 hover:bg-[var(--cust-surface-2,#f1f1f3)]'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-7 w-7 rounded-lg bg-white border border-[var(--cust-border,#e4e4e7)] text-[var(--cust-muted,#52525b)] flex items-center justify-center shrink-0">
                  <Building2 className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[var(--cust-fg,#18181b)] block">
                    {t('companyAccordionTitle')}
                  </span>
                  <span className="text-[11px] text-[var(--cust-muted,#52525b)] block">
                    {t('companyAccordionHint')}
                  </span>
                </div>
              </div>
              <ChevronDown
                className={cn(
                  'h-4 w-4 text-[var(--cust-muted,#52525b)] shrink-0 transition-transform duration-150',
                  showCompanyDetails && 'rotate-180'
                )}
              />
            </button>

            {showCompanyDetails && (
              <div className="mt-3 p-4 rounded-xl border border-[var(--cust-border,#e4e4e7)] bg-white space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="ai-camp-tax" className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                      {t('fieldTaxCode')}
                    </label>
                    <Input
                      id="ai-camp-tax"
                      value={draft.campaign.companyTaxCode}
                      onChange={(e) => updateCampaignField('companyTaxCode', e.target.value)}
                      error={campaignErr.companyTaxCode ? t('errCompanyTaxCodeMax') : undefined}
                      className="h-9 text-xs rounded-lg"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="ai-camp-contact-name" className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                      {t('fieldContactName')}
                    </label>
                    <Input
                      id="ai-camp-contact-name"
                      value={draft.campaign.companyContactName}
                      onChange={(e) => updateCampaignField('companyContactName', e.target.value)}
                      error={campaignErr.companyContactName ? t('errContactNameMax') : undefined}
                      className="h-9 text-xs rounded-lg"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="ai-camp-contact-email" className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                      {t('fieldContactEmail')}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-3.5 w-3.5 text-[var(--cust-muted,#52525b)] pointer-events-none" />
                      <Input
                        id="ai-camp-contact-email"
                        type="email"
                        value={draft.campaign.companyContactEmail}
                        onChange={(e) => updateCampaignField('companyContactEmail', e.target.value)}
                        error={campaignErr.companyContactEmail ? t('errContactEmail') : undefined}
                        className="h-9 pl-9 text-xs rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="ai-camp-contact-phone" className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                      {t('fieldContactPhone')}
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-3 h-3.5 w-3.5 text-[var(--cust-muted,#52525b)] pointer-events-none" />
                      <Input
                        id="ai-camp-contact-phone"
                        value={draft.campaign.companyContactPhone}
                        onChange={(e) => updateCampaignField('companyContactPhone', e.target.value)}
                        error={campaignErr.companyContactPhone ? t('errContactPhoneMax') : undefined}
                        className="h-9 pl-9 text-xs rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ai-camp-company-addr" className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                    {t('fieldCompanyAddress')}
                  </label>
                  <Input
                    id="ai-camp-company-addr"
                    value={draft.campaign.companyAddress}
                    onChange={(e) => updateCampaignField('companyAddress', e.target.value)}
                    className="h-9 text-xs rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Locations & Booths */}
      <Card
        className={cn(
          'bg-[var(--cust-surface,#ffffff)]',
          validation.errors.noLocations
            ? 'border-rose-300'
            : 'border-[var(--cust-border-strong,#e4e4e7)]'
        )}
      >
        <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-[var(--cust-fg,#18181b)]" />
                <span>
                  {t('sectionLocationsTitle', {
                    locCount: draft.locations.length,
                    boothCount: totalBooths,
                  })}
                </span>
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                {t('sectionLocationsDesc')}
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addLocation}
              className="gap-1.5 self-start sm:self-auto shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('addLocationBtn')}</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 space-y-4">
          {draft.locations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-rose-300 bg-rose-50/50 p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-900">{t('emptyLocationsTitle')}</p>
              <p className="text-xs text-rose-700">{t('emptyLocationsDesc')}</p>
              <Button type="button" size="sm" variant="outline" onClick={addLocation} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                <span>{t('addLocationBtn')}</span>
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {draft.locations.map((loc, locIdx) => {
                const locErr = validation.errors.locations[loc.tempId];
                const hasLocIssue = Boolean(
                  locErr?.name ||
                    locErr?.address ||
                    locErr?.city ||
                    locErr?.noBooths ||
                    Object.keys(locErr?.booths ?? {}).length > 0
                );

                return (
                  <div
                    key={loc.tempId}
                    className={cn(
                      'rounded-xl border p-4 space-y-4 bg-white',
                      hasLocIssue
                        ? 'border-rose-300 bg-rose-50/20'
                        : 'border-[var(--cust-border-strong,#e4e4e7)]'
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline" className="font-semibold">
                        {t('locationBadge', { index: locIdx + 1 })}
                      </Badge>
                      <button
                        type="button"
                        aria-label={t('removeLocationAria')}
                        onClick={() => removeLocation(loc.tempId)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--cust-muted,#52525b)] hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                          {t('fieldLocationName')} <span className="text-rose-600">*</span>
                        </label>
                        <Input
                          value={loc.name}
                          onChange={(e) =>
                            updateLocation(loc.tempId, (prev) => ({ ...prev, name: e.target.value }))
                          }
                          error={
                            locErr?.name === 'maxLength'
                              ? t('errLocationNameMax')
                              : locErr?.name === 'required'
                              ? t('errLocationName')
                              : undefined
                          }
                          className="h-9 text-xs rounded-lg"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                          {t('fieldLocationAddress')} <span className="text-rose-600">*</span>
                        </label>
                        <Input
                          value={loc.address}
                          onChange={(e) =>
                            updateLocation(loc.tempId, (prev) => ({ ...prev, address: e.target.value }))
                          }
                          error={locErr?.address ? t('errLocationAddress') : undefined}
                          className="h-9 text-xs rounded-lg"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                          {t('fieldLocationCity')} <span className="text-rose-600">*</span>
                        </label>
                        <Input
                          value={loc.city}
                          onChange={(e) =>
                            updateLocation(loc.tempId, (prev) => ({ ...prev, city: e.target.value }))
                          }
                          error={
                            locErr?.city === 'maxLength'
                              ? t('errLocationCityMax')
                              : locErr?.city === 'required'
                              ? t('errLocationCity')
                              : undefined
                          }
                          className="h-9 text-xs rounded-lg"
                        />
                      </div>
                    </div>

                    {/* Booth Sub-rows */}
                    <div className="rounded-xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 p-3 sm:p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--cust-fg,#18181b)] inline-flex items-center gap-1.5">
                          <Store className="h-3.5 w-3.5 text-[var(--cust-muted,#52525b)]" />
                          <span>{t('locationBoothsHeading', { count: loc.booths.length })}</span>
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => addBooth(loc.tempId)}
                          className="h-8 text-xs gap-1 bg-white"
                        >
                          <Plus className="h-3 w-3" />
                          <span>{t('addBoothBtn')}</span>
                        </Button>
                      </div>

                      {loc.booths.length === 0 ? (
                        <div
                          role="alert"
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800"
                        >
                          {t('emptyBoothsAlert')}
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {loc.booths.map((booth) => {
                            const boothErr = locErr?.booths[booth.tempId];
                            return (
                              <div
                                key={booth.tempId}
                                className="rounded-lg border border-[var(--cust-border,#e4e4e7)] bg-white p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start"
                              >
                                <div className="sm:col-span-4 space-y-1">
                                  <label className="text-[11px] font-semibold text-[var(--cust-fg,#18181b)]">
                                    {t('fieldBoothName')} <span className="text-rose-600">*</span>
                                  </label>
                                  <Input
                                    value={booth.name}
                                    onChange={(e) =>
                                      updateBooth(loc.tempId, booth.tempId, (b) => ({
                                        ...b,
                                        name: e.target.value,
                                      }))
                                    }
                                    error={
                                      boothErr?.name === 'maxLength'
                                        ? t('errBoothNameMax')
                                        : boothErr?.name === 'required'
                                        ? t('errBoothName')
                                        : undefined
                                    }
                                    className="h-8.5 text-xs rounded-lg"
                                  />
                                </div>

                                <div className="sm:col-span-3 space-y-1">
                                  <label className="text-[11px] font-semibold text-[var(--cust-fg,#18181b)]">
                                    {t('fieldBoothCode')}
                                  </label>
                                  <Input
                                    value={booth.code}
                                    onChange={(e) =>
                                      updateBooth(loc.tempId, booth.tempId, (b) => ({
                                        ...b,
                                        code: e.target.value,
                                      }))
                                    }
                                    error={boothErr?.code ? t('errBoothCodeMax') : undefined}
                                    className="h-8.5 text-xs rounded-lg"
                                  />
                                </div>

                                <div className="sm:col-span-4 space-y-1">
                                  <label className="text-[11px] font-semibold text-[var(--cust-fg,#18181b)]">
                                    {t('fieldBoothDesc')}
                                  </label>
                                  <Input
                                    value={booth.description}
                                    onChange={(e) =>
                                      updateBooth(loc.tempId, booth.tempId, (b) => ({
                                        ...b,
                                        description: e.target.value,
                                      }))
                                    }
                                    className="h-8.5 text-xs rounded-lg"
                                  />
                                </div>

                                <div className="sm:col-span-1 flex justify-end sm:pt-5">
                                  <button
                                    type="button"
                                    aria-label={t('removeBoothAria')}
                                    onClick={() => removeBooth(loc.tempId, booth.tempId)}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--cust-muted,#52525b)] hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 3: Shared Acceptance Checklist */}
      <Card
        className={cn(
          'bg-[var(--cust-surface,#ffffff)]',
          validation.errors.noChecklistItems
            ? 'border-rose-300'
            : 'border-[var(--cust-border-strong,#e4e4e7)]'
        )}
      >
        <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                <CheckSquare className="h-4 w-4 shrink-0 text-[var(--cust-fg,#18181b)]" />
                <span>
                  {t('sectionChecklistTitle', { count: draft.checklistItems.length })}
                </span>
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                {t('sectionChecklistDesc')}
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addChecklistItem}
              className="gap-1.5 self-start sm:self-auto shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('addChecklistBtn')}</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 space-y-3">
          {draft.checklistItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-rose-300 bg-rose-50/50 p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-900">{t('emptyChecklistTitle')}</p>
              <p className="text-xs text-rose-700">{t('emptyChecklistDesc')}</p>
              <Button type="button" size="sm" variant="outline" onClick={addChecklistItem} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                <span>{t('addChecklistBtn')}</span>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {draft.checklistItems.map((item) => {
                const itemErr = validation.errors.checklistItems[item.tempId];
                return (
                  <div
                    key={item.tempId}
                    className={cn(
                      'rounded-xl border p-3.5 space-y-3 bg-white',
                      itemErr?.title
                        ? 'border-rose-300 bg-rose-50/20'
                        : 'border-[var(--cust-border-strong,#e4e4e7)]'
                    )}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                      <div className="sm:col-span-5 space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--cust-fg,#18181b)]">
                          {t('fieldChecklistTitle')} <span className="text-rose-600">*</span>
                        </label>
                        <Input
                          value={item.title}
                          onChange={(e) =>
                            updateChecklistItem(item.tempId, (prev) => ({
                              ...prev,
                              title: e.target.value,
                            }))
                          }
                          error={
                            itemErr?.title === 'maxLength'
                              ? t('errChecklistTitleMax')
                              : itemErr?.title === 'required'
                              ? t('errChecklistTitle')
                              : undefined
                          }
                          className="h-9 text-xs rounded-lg"
                        />
                      </div>

                      <div className="sm:col-span-4 space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--cust-fg,#18181b)]">
                          {t('fieldChecklistDesc')}
                        </label>
                        <Input
                          value={item.description}
                          onChange={(e) =>
                            updateChecklistItem(item.tempId, (prev) => ({
                              ...prev,
                              description: e.target.value,
                            }))
                          }
                          className="h-9 text-xs rounded-lg"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--cust-fg,#18181b)]">
                          {t('fieldChecklistCategory')}
                        </label>
                        <SelectMenu
                          size="sm"
                          value={item.category}
                          onValueChange={(val) =>
                            updateChecklistItem(item.tempId, (prev) => ({
                              ...prev,
                              category: val as ChecklistCategory,
                            }))
                          }
                          options={categoryOptions}
                          buttonClassName="h-9"
                        />
                      </div>

                      <div className="sm:col-span-1 flex justify-end sm:pt-5">
                        <button
                          type="button"
                          aria-label={t('removeChecklistAria')}
                          onClick={() => removeChecklistItem(item.tempId)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--cust-muted,#52525b)] hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="pt-1 border-t border-[var(--cust-border,#e4e4e7)]/70">
                      <CheckboxControl
                        checked={item.isRequired}
                        onCheckedChange={(checked) =>
                          updateChecklistItem(item.tempId, (prev) => ({
                            ...prev,
                            isRequired: checked,
                          }))
                        }
                        label={t('fieldChecklistRequired')}
                        className="py-0"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Server Action Error */}
      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
            <span className="font-medium">{submitError.message}</span>
          </div>
          {submitError.requiresUpgrade && (
            <Link
              href="/settings/billing"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'sm' }),
                'h-8 text-xs gap-1.5 bg-white border-rose-300 text-rose-900 self-start sm:self-auto shrink-0'
              )}
            >
              <span>{tLocked('upgradeCta')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      )}

      {/* Footer Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-4 sm:p-5 shadow-[var(--cust-shadow-card)]">
        <div className="flex items-center gap-2 text-xs text-[var(--cust-muted,#52525b)] min-w-0">
          {validation.isValid ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
              <span className="font-medium text-emerald-900">{t('submitReadyHint')}</span>
            </>
          ) : (
            <>
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              <span className="font-medium text-rose-800">{t('missingBannerTitle')}</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="default"
            disabled={isSubmitting}
            onClick={onRequestRescan}
            className="gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('rescanBtn')}</span>
          </Button>

          <Button
            type="button"
            variant="brand"
            size="default"
            isLoading={isSubmitting}
            disabled={!validation.isValid || isSubmitting}
            onClick={handleCreateCampaign}
            className="gap-2"
          >
            <span>{isSubmitting ? t('creatingDraftBtn') : t('createDraftBtn')}</span>
            {!isSubmitting && <ArrowRight className="h-4 w-4 shrink-0" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
