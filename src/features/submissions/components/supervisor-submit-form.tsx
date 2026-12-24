'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CameraUploader, CapturedPhoto } from '@/features/evidence/components/camera-uploader';
import { submitEvidenceAction } from '../actions/submission-actions';
import {
  buildSubmitEvidencePayload,
  resolveEffectiveChecklistItemId,
} from '../lib/location-submit-helpers';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { SelectMenu } from '@/components/ui/select-menu';
import { ArrowLeft, CheckCircle2, AlertCircle, Send, Loader2, Store } from 'lucide-react';
import { Booth, ChecklistItem, Location } from '@/domain/entities';
import { useTranslations } from 'next-intl';

interface SupervisorSubmitFormProps {
  location: Location;
  assignedBooths: Booth[];
  checklistsByBooth: Record<string, ChecklistItem[]>;
}

export function SupervisorSubmitForm({
  location,
  assignedBooths,
  checklistsByBooth,
}: SupervisorSubmitFormProps) {
  const router = useRouter();
  const tOps = useTranslations('operations');
  const [selectedBoothId, setSelectedBoothId] = useState(assignedBooths[0]?.id || '');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const selectedBooth =
    assignedBooths.find((b) => b.id === selectedBoothId) || assignedBooths[0];
  const effectiveBoothId = selectedBooth?.id || '';
  const boothChecklistItems = effectiveBoothId
    ? checklistsByBooth[effectiveBoothId] || []
    : [];
  const effectiveItemId = resolveEffectiveChecklistItemId(
    boothChecklistItems,
    selectedItemId
  );
  const selectedItem = boothChecklistItems.find((i) => i.id === effectiveItemId);

  const handleBoothChange = (nextBoothId: string) => {
    setSelectedBoothId(nextBoothId);
    const nextItems = checklistsByBooth[nextBoothId] || [];
    setSelectedItemId(nextItems[0]?.id || '');
    setPhotos([]);
    setNotes('');
    setMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveBoothId || !effectiveItemId) {
      setMessage({ text: tOps('submissions.errSelectBoothAndItem'), isError: true });
      return;
    }

    if (photos.length === 0) {
      setMessage({ text: tOps('submissions.errNeedPhoto'), isError: true });
      return;
    }

    if (
      photos.some(
        (p) =>
          p.latitude === null ||
          p.latitude === undefined ||
          p.longitude === null ||
          p.longitude === undefined
      )
    ) {
      setMessage({ text: tOps('submissions.errGpsRequired'), isError: true });
      return;
    }

    setIsSubmitting(true);
    setMessage(null);

    const payload = buildSubmitEvidencePayload({
      boothId: effectiveBoothId,
      checklistItemId: effectiveItemId,
      notes,
      photos,
      campaignId: location.campaignId,
    });

    const res = await submitEvidenceAction(
      payload.boothId,
      payload.checklistItemId,
      payload.notes,
      payload.photosJson,
      payload.campaignId
    );

    setIsSubmitting(false);

    if (res.error) {
      setMessage({ text: res.error, isError: true });
    } else {
      setMessage({ text: tOps('submissions.submitSuccessRedirect') });
      setTimeout(() => {
        router.push(`/locations/${location.id}`);
      }, 1200);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-4 pb-12">
      <div className="flex items-center gap-2">
        <Link href={`/locations/${location.id}`}>
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]"
          >
            <ArrowLeft className="h-4 w-4" />
            {tOps('submissions.backToLocation')}
          </Button>
        </Link>
      </div>

      <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)] overflow-hidden">
        <CardHeader className="bg-[var(--cust-surface-2,#f1f1f3)]/65 border-b border-[var(--cust-border,#e4e4e7)] pb-4">
          <span className="inline-flex w-fit items-center rounded-full bg-[var(--cust-brand-tile,#e2f051)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--cust-brand-ink,#18181b)] uppercase tracking-wider">
            {tOps('submissions.fieldBadge', { city: location.city })}
          </span>
          <CardTitle className="text-lg font-bold text-[var(--cust-fg,#18181b)] mt-1">
            {location.name}
          </CardTitle>
          <CardDescription className="text-xs text-[var(--cust-muted,#52525b)]">
            {tOps('submissions.formDescription')}
          </CardDescription>
        </CardHeader>

        {assignedBooths.length === 0 ? (
          <CardContent className="py-10 text-center space-y-4">
            <Store className="h-10 w-10 text-[var(--cust-muted,#52525b)]/40 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">
                {tOps('submissions.unassignedTitle')}
              </h3>
              <p className="text-xs text-[var(--cust-muted,#52525b)] max-w-sm mx-auto">
                {tOps('submissions.unassignedDesc')}
              </p>
            </div>
            <Link href={`/campaigns/supervision/${location.campaignId}`}>
              <Button variant="outline" size="sm" className="gap-1.5">
                <ArrowLeft className="h-4 w-4" />
                {tOps('submissions.backToSupervision')}
              </Button>
            </Link>
          </CardContent>
        ) : (
          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-5 pt-5">
              {message && (
                <div
                  className={`rounded-xl p-3 text-xs flex items-center gap-2 border ${
                    message.isError
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}
                >
                  {message.isError ? (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                  <span>{message.text}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
                  {tOps('submissions.boothLabel')}
                </label>
                {assignedBooths.length === 1 && selectedBooth ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/65 px-3.5 py-2.5 text-sm font-medium text-[var(--cust-fg,#18181b)]">
                    <span className="inline-flex items-center gap-2 truncate">
                      <Store className="h-4 w-4 shrink-0 text-[var(--cust-muted,#52525b)]" />
                      <span className="truncate">{selectedBooth.name}</span>
                      {selectedBooth.code && (
                        <span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-mono text-[var(--cust-muted,#52525b)] border border-[var(--cust-border,#e4e4e7)]">
                          {selectedBooth.code}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 rounded-full bg-[var(--cust-brand-tile,#e2f051)] px-2 py-0.5 text-[11px] font-semibold text-[var(--cust-brand-ink,#18181b)]">
                      {tOps('submissions.assignedBoothTag')}
                    </span>
                  </div>
                ) : (
                  <SelectMenu
                    size="lg"
                    value={effectiveBoothId}
                    onValueChange={handleBoothChange}
                    options={assignedBooths.map((booth) => ({
                      value: booth.id,
                      label: booth.code ? `${booth.name} (${booth.code})` : booth.name,
                    }))}
                  />
                )}
              </div>

              {boothChecklistItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/40 p-4 text-xs text-[var(--cust-muted,#52525b)] text-center">
                  {tOps('submissions.emptyBoothChecklist')}
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
                      {tOps('submissions.criteriaLabel')}
                    </label>
                    <SelectMenu
                      size="lg"
                      value={effectiveItemId}
                      onValueChange={(val) => {
                        setSelectedItemId(val);
                        setPhotos([]);
                        setNotes('');
                        setMessage(null);
                      }}
                      options={boothChecklistItems.map((item, idx) => ({
                        value: item.id,
                        label: `#${idx + 1}. ${item.title}`,
                      }))}
                    />
                  </div>

                  {selectedItem?.description && (
                    <div className="rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] p-3 text-xs text-[var(--cust-fg,#18181b)] border border-[var(--cust-border,#e4e4e7)]">
                      <strong>{tOps('submissions.standardRequirement')}</strong>{' '}
                      {selectedItem.description}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
                      {tOps('submissions.evidencePhotosLabel')}
                    </label>
                    <CameraUploader
                      photos={photos}
                      onPhotosChange={setPhotos}
                      boothName={selectedBooth?.name}
                      locationName={location.name}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
                      {tOps('submissions.notesLabel')}
                    </label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={3}
                      placeholder={tOps('submissions.notesPlaceholder')}
                      className="flex w-full rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-3 py-2 text-sm text-[var(--cust-fg,#18181b)] placeholder:text-[var(--cust-muted,#52525b)]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cust-fg,#18181b)]/15"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={
                      isSubmitting ||
                      photos.length === 0 ||
                      !effectiveBoothId ||
                      !effectiveItemId
                    }
                    className="w-full h-11 gap-2 mt-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {tOps('submissions.submitting')}
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        {tOps('submissions.submitButton')} ({photos.length})
                      </>
                    )}
                  </Button>
                </>
              )}
            </CardContent>
          </form>
        )}
      </Card>
    </div>
  );
}
