'use client';

import React, { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CameraUploader, CapturedPhoto } from '@/features/evidence/components/camera-uploader';
import { submitEvidenceAction } from '../actions/submission-actions';
import {
  buildSubmitEvidencePayload,
  resolveEffectiveChecklistItemId,
} from '../lib/location-submit-helpers';
import {
  QueuedEvidenceDraft,
  saveOfflineDraft,
  listOfflineDraftsByBooth,
  flushBoothDrafts,
  isNetworkSubmitFailure,
} from '@/lib/offline/evidence-queue';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { SelectMenu } from '@/components/ui/select-menu';
import { ArrowLeft, CheckCircle2, AlertCircle, Send, Loader2, Store, WifiOff, RefreshCw } from 'lucide-react';
import { Booth, ChecklistItem, Location } from '@/domain/entities';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

interface SupervisorSubmitFormProps {
  location: Location;
  assignedBooths: Booth[];
  checklistsByBooth: Record<string, ChecklistItem[]>;
  supervisorName?: string;
}

export function SupervisorSubmitForm({
  location,
  assignedBooths,
  checklistsByBooth,
  supervisorName,
}: SupervisorSubmitFormProps) {
  const router = useRouter();
  const tOps = useTranslations('operations');
  const [selectedBoothId, setSelectedBoothId] = useState(assignedBooths[0]?.id || '');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [offlineDrafts, setOfflineDrafts] = useState<QueuedEvidenceDraft[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const isSyncingRef = useRef(false);

  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    () => (typeof navigator !== 'undefined' ? navigator.onLine : true),
    () => true
  );

  const selectedBooth =
    assignedBooths.find((b) => b.id === selectedBoothId) || assignedBooths[0];
  const effectiveBoothId = selectedBooth?.id || '';
  const activeBoothIdRef = useRef(effectiveBoothId);
  useEffect(() => {
    activeBoothIdRef.current = effectiveBoothId;
  }, [effectiveBoothId]);

  const boothChecklistItems = effectiveBoothId
    ? checklistsByBooth[effectiveBoothId] || []
    : [];
  const effectiveItemId = resolveEffectiveChecklistItemId(
    boothChecklistItems,
    selectedItemId
  );
  const selectedItem = boothChecklistItems.find((i) => i.id === effectiveItemId);

  useEffect(() => {
    let cancelled = false;
    const targetBoothId = effectiveBoothId;
    async function loadDrafts() {
      if (!targetBoothId) {
        if (!cancelled) setOfflineDrafts([]);
        return;
      }
      try {
        const drafts = await listOfflineDraftsByBooth(targetBoothId);
        if (!cancelled && activeBoothIdRef.current === targetBoothId) {
          setOfflineDrafts(drafts);
        }
      } catch {
        if (!cancelled && activeBoothIdRef.current === targetBoothId) {
          setMessage({ text: tOps('submissions.errSaveOfflineFailed'), isError: true });
        }
      }
    }
    void loadDrafts();
    return () => {
      cancelled = true;
    };
  }, [effectiveBoothId, tOps]);

  const syncBoothDrafts = useCallback(async () => {
    const targetBoothId = effectiveBoothId;
    if (!targetBoothId || isSyncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    isSyncingRef.current = true;
    setIsSyncing(true);
    try {
      const res = await flushBoothDrafts(targetBoothId, (draft) =>
        submitEvidenceAction(
          draft.boothId,
          draft.checklistItemId,
          draft.notes,
          JSON.stringify(draft.photos),
          draft.campaignId
        )
      );
      if (activeBoothIdRef.current === targetBoothId) {
        setOfflineDrafts(res.remainingDrafts);
      }
      if (res.syncedCount > 0) {
        router.refresh();
      }
    } catch {
      if (activeBoothIdRef.current === targetBoothId) {
        setMessage({ text: tOps('submissions.errSaveOfflineFailed'), isError: true });
      }
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [effectiveBoothId, router, tOps]);

  useEffect(() => {
    const handleOnline = () => {
      void syncBoothDrafts();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [syncBoothDrafts]);

  const handleBoothChange = (nextBoothId: string) => {
    activeBoothIdRef.current = nextBoothId;
    setSelectedBoothId(nextBoothId);
    const nextItems = checklistsByBooth[nextBoothId] || [];
    setSelectedItemId(nextItems[0]?.id || '');
    setPhotos([]);
    setNotes('');
    setMessage(null);
  };

  const enqueueCurrentDraft = async (target: {
    boothId: string;
    checklistItemId: string;
    checklistTitle: string;
    notes: string;
    photos: CapturedPhoto[];
  }) => {
    const draftId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      await saveOfflineDraft({
        id: draftId,
        campaignId: location.campaignId,
        boothId: target.boothId,
        checklistItemId: target.checklistItemId,
        checklistTitle: target.checklistTitle,
        notes: target.notes,
        photos: target.photos,
        createdAt: new Date().toISOString(),
        status: 'PENDING_SYNC',
      });

      const updated = await listOfflineDraftsByBooth(target.boothId);
      if (activeBoothIdRef.current === target.boothId) {
        setOfflineDrafts(updated);
        setPhotos([]);
        setNotes('');
        setMessage({ text: tOps('submissions.savedOfflineNotice') });
      }
    } catch {
      if (activeBoothIdRef.current === target.boothId) {
        setMessage({ text: tOps('submissions.errSaveOfflineFailed'), isError: true });
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBoothId = effectiveBoothId;
    const targetItemId = effectiveItemId;
    const targetItemTitle = selectedItem?.title || targetItemId;
    const targetNotes = notes;
    const targetPhotos = photos;

    if (!targetBoothId || !targetItemId) {
      setMessage({ text: tOps('submissions.errSelectBoothAndItem'), isError: true });
      return;
    }

    if (targetPhotos.length === 0) {
      setMessage({ text: tOps('submissions.errNeedPhoto'), isError: true });
      return;
    }

    if (
      targetPhotos.some(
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

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await enqueueCurrentDraft({
          boothId: targetBoothId,
          checklistItemId: targetItemId,
          checklistTitle: targetItemTitle,
          notes: targetNotes,
          photos: targetPhotos,
        });
        return;
      }

      const payload = buildSubmitEvidencePayload({
        boothId: targetBoothId,
        checklistItemId: targetItemId,
        notes: targetNotes,
        photos: targetPhotos,
        campaignId: location.campaignId,
      });

      const res = await submitEvidenceAction(
        payload.boothId,
        payload.checklistItemId,
        payload.notes,
        payload.photosJson,
        payload.campaignId
      );

      if (res.success) {
        if (activeBoothIdRef.current === targetBoothId) {
          setMessage({ text: tOps('submissions.submitSuccessRedirect') });
          setTimeout(() => {
            router.push(`/locations/${location.id}`);
          }, 1200);
        }
      } else if (isNetworkSubmitFailure(res)) {
        await enqueueCurrentDraft({
          boothId: targetBoothId,
          checklistItemId: targetItemId,
          checklistTitle: targetItemTitle,
          notes: targetNotes,
          photos: targetPhotos,
        });
      } else if (activeBoothIdRef.current === targetBoothId) {
        setMessage({
          text: res.error || tOps('supervision.errSubmitFailed'),
          isError: true,
        });
      }
    } catch (err) {
      if (isNetworkSubmitFailure(err)) {
        await enqueueCurrentDraft({
          boothId: targetBoothId,
          checklistItemId: targetItemId,
          checklistTitle: targetItemTitle,
          notes: targetNotes,
          photos: targetPhotos,
        });
      } else if (activeBoothIdRef.current === targetBoothId) {
        setMessage({
          text: err instanceof Error ? err.message : tOps('supervision.errSubmitFailed'),
          isError: true,
        });
      }
    } finally {
      setIsSubmitting(false);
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
              {offlineDrafts.length > 0 && (
                <div className="rounded-xl p-3 bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <WifiOff className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="font-semibold text-amber-950">
                          {tOps('submissions.offlineBannerTitle', { count: offlineDrafts.length })}
                        </p>
                        <p className="text-amber-800 leading-relaxed">
                          {tOps('submissions.offlineBannerDesc')}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void syncBoothDrafts()}
                      disabled={isSyncing || !isOnline}
                      className="h-8 text-xs border-amber-300 bg-white text-amber-900 hover:bg-amber-100 shrink-0 gap-1.5 self-end sm:self-auto"
                    >
                      <RefreshCw className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin')} />
                      {isSyncing
                        ? tOps('submissions.offlineSyncing')
                        : tOps('submissions.offlineSyncNow')}
                    </Button>
                  </div>
                  <div className="space-y-1.5">
                    {offlineDrafts.map((draft) => (
                      <div
                        key={draft.id}
                        className="flex flex-col gap-1 rounded-lg bg-white/80 border border-amber-200 px-2.5 py-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-medium text-amber-950 truncate">
                            {draft.checklistTitle}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                            <WifiOff className="h-3 w-3" />
                            {tOps('submissions.offlineStatusBadge')}
                          </span>
                        </div>
                        {draft.status === 'FAILED' && draft.errorMessage && (
                          <p className="text-[11px] text-rose-700">
                            {tOps('submissions.offlineSyncFailedReason', {
                              reason: draft.errorMessage,
                            })}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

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
                      supervisorName={supervisorName}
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
