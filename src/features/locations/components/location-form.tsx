'use client';

import React, { useActionState, useState } from 'react';
import Link from 'next/link';
import { createLocationAction } from '../actions/location-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectMenu } from '@/components/ui/select-menu';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { ArrowLeft, MapPin } from 'lucide-react';
import { Campaign } from '@/domain/entities';
import { useTranslations } from 'next-intl';

interface LocationFormProps {
  campaigns: Campaign[];
  defaultCampaignId?: string;
}

export function LocationForm({ campaigns, defaultCampaignId }: LocationFormProps) {
  const t = useTranslations('locations.form');
  const tErrors = useTranslations('errors');
  const [state, formAction, isPending] = useActionState(createLocationAction, null);
  const [campaignId, setCampaignId] = useState(defaultCampaignId || campaigns[0]?.id || '');

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/locations">
          <Button variant="ghost" size="sm" className="gap-1.5 text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]">
            <ArrowLeft className="h-4 w-4" />
            {t('btnBackToList')}
          </Button>
        </Link>
      </div>

      <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)]">
        <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] shrink-0">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-xl font-bold text-[var(--cust-fg,#18181b)]">
                {t('formTitle')}
              </CardTitle>
              <CardDescription className="text-xs text-[var(--cust-muted,#52525b)]">
                {t('formDesc')}
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <form action={formAction}>
          <CardContent className="space-y-4 pt-6">
            {state?.error && (
              <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 border border-rose-200 flex items-start gap-2">
                <span className="font-semibold shrink-0">{t('errorPrefix')}</span>
                <span>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {state.errorCode && tErrors.has(state.errorCode as any)
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ? tErrors(state.errorCode as any)
                    : state.error}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="campaignId">
                {t('fieldCampaign')}
              </label>
              <input type="hidden" name="campaignId" value={campaignId} />
              <SelectMenu
                id="campaignId"
                value={campaignId}
                onValueChange={setCampaignId}
                options={campaigns.map((c) => ({
                  value: c.id,
                  label: `${c.title} (${c.brandName})`,
                }))}
                buttonClassName={state?.fieldErrors?.campaignId ? 'border-rose-500' : undefined}
              />
              {state?.fieldErrors?.campaignId && (
                <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.campaignId[0]}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="name">
                {t('fieldName')}
              </label>
              <Input
                id="name"
                name="name"
                required
                placeholder={t('fieldNamePlaceholder')}
                className={state?.fieldErrors?.name ? 'border-rose-500 focus-visible:ring-rose-500' : ''}
              />
              {state?.fieldErrors?.name && (
                <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.name[0]}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="address">
                  {t('fieldAddress')}
                </label>
                <Input
                  id="address"
                  name="address"
                  required
                  placeholder={t('fieldAddressPlaceholder')}
                  className={state?.fieldErrors?.address ? 'border-rose-500 focus-visible:ring-rose-500' : ''}
                />
                {state?.fieldErrors?.address && (
                  <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.address[0]}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="city">
                  {t('fieldCity')}
                </label>
                <Input
                  id="city"
                  name="city"
                  required
                  placeholder={t('fieldCityPlaceholder')}
                  className={state?.fieldErrors?.city ? 'border-rose-500 focus-visible:ring-rose-500' : ''}
                />
                {state?.fieldErrors?.city && (
                  <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.city[0]}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="deadline">
                {t('fieldDeadline')}
              </label>
              <Input
                id="deadline"
                name="deadline"
                type="datetime-local"
                className={state?.fieldErrors?.deadline ? 'border-rose-500 focus-visible:ring-rose-500' : ''}
              />
              {state?.fieldErrors?.deadline && (
                <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.deadline[0]}</p>
              )}
            </div>
          </CardContent>

          <CardFooter className="flex justify-end gap-2.5 border-t border-[var(--cust-border,#e4e4e7)] pt-4 bg-[var(--cust-surface-2,#f1f1f3)]/35">
            <Link href="/locations">
              <Button variant="outline" type="button">{t('btnCancel')}</Button>
            </Link>
            <Button type="submit" isLoading={isPending}>
              {isPending ? t('btnSubmitting') : t('btnSubmit')}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
