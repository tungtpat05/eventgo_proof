'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Booth, ChecklistItem, Evidence, Submission } from '@/domain/entities';
import { ApprovalAction } from '@/domain/enums';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Store,
  Camera,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  ZoomIn,
  ExternalLink,
  MapPin,
  History,
  X,
  Layers,
  FileText,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { CameraUploader, CapturedPhoto } from '@/features/evidence/components/camera-uploader';
import { submitEvidenceAction } from '@/features/submissions/actions/submission-actions';
import {
  QueuedEvidenceDraft,
  saveOfflineDraft,
  listOfflineDraftsByBooth,
  flushBoothDrafts,
  isNetworkSubmitFailure,
} from '@/lib/offline/evidence-queue';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { formatDateTime, cn } from '@/lib/utils';
import { StatusBadge } from '@/components/shared/status-badge';

const emptySubscribe = () => () => {};

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

interface BoothSupervisionCardProps {
  booth: Booth;
  locationName: string;
  locationAddress: string;
  checklistItems: ChecklistItem[];
  submissions: Submission[];
  campaignId: string;
  supervisorName?: string;
}

export function BoothSupervisionCard({
  booth,
  locationName,
  locationAddress,
  checklistItems,
  submissions,
  campaignId,
  supervisorName,
}: BoothSupervisionCardProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('operations.supervision');
  const tCam = useTranslations('operations.camera');

  const [activeItem, setActiveItem] = useState<ChecklistItem | null>(null);
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    () => (typeof navigator !== 'undefined' ? navigator.onLine : true),
    () => true
  );
  const [offlineDrafts, setOfflineDrafts] = useState<QueuedEvidenceDraft[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(null);
  const isSyncingRef = useRef(false);

  const [viewSubmission, setViewSubmission] = useState<Submission | null>(null);
  const [viewChecklistItem, setViewChecklistItem] = useState<ChecklistItem | null>(null);
  const [selectedViewRound, setSelectedViewRound] = useState<number>(1);
  const [activeZoomUrl, setActiveZoomUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadDrafts() {
      try {
        const drafts = await listOfflineDraftsByBooth(booth.id);
        if (!cancelled) {
          setOfflineDrafts(drafts);
        }
      } catch {
        if (!cancelled) {
          setSyncErrorMessage(t('errSaveOfflineFailed'));
        }
      }
    }
    void loadDrafts();
    return () => {
      cancelled = true;
    };
  }, [booth.id, t]);

  const syncBoothDrafts = useCallback(async () => {
    if (isSyncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    isSyncingRef.current = true;
    setIsSyncing(true);
    setSyncErrorMessage(null);
    try {
      const res = await flushBoothDrafts(booth.id, (draft) =>
        submitEvidenceAction(
          draft.boothId,
          draft.checklistItemId,
          draft.notes,
          JSON.stringify(draft.photos),
          draft.campaignId
        )
      );
      setOfflineDrafts(res.remainingDrafts);
      if (res.syncedCount > 0) {
        router.refresh();
      }
    } catch (err) {
      setSyncErrorMessage(err instanceof Error && err.message ? err.message : t('errSaveOfflineFailed'));
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [booth.id, router, t]);

  useEffect(() => {
    const handleOnline = () => {
      void syncBoothDrafts();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [syncBoothDrafts]);

  const submissionByChecklist = new Map(
    submissions.map((s) => [s.checklistItemId, s])
  );

  const approvedCount = submissions.filter((s) => s.status === 'APPROVED').length;
  const totalCount = checklistItems.length;
  const progressPercent = totalCount > 0 ? Math.round((approvedCount / totalCount) * 100) : 0;

  const handleOpenSubmit = (item: ChecklistItem) => {
    setActiveItem(item);
    setPhotos([]);
    setNotes('');
    setErrorMessage(null);
  };

  const handleOpenView = (sub: Submission, item: ChecklistItem) => {
    setViewSubmission(sub);
    setViewChecklistItem(item);
    const rSet = new Set<number>((sub.evidence || []).map((e) => e.roundNumber || 1));
    const maxR = rSet.size > 0 ? Math.max(...Array.from(rSet)) : sub.currentRound || 1;
    setSelectedViewRound(maxR);
  };

  const viewRoundsMap = useMemo(() => {
    const map = new Map<number, Evidence[]>();
    (viewSubmission?.evidence || []).forEach((evi) => {
      const r = evi.roundNumber || 1;
      if (!map.has(r)) map.set(r, []);
      map.get(r)!.push(evi);
    });
    return map;
  }, [viewSubmission]);

  const viewAvailableRounds = useMemo(() => {
    const sorted = Array.from(viewRoundsMap.keys()).sort((a, b) => b - a);
    return sorted.length > 0 ? sorted : [1];
  }, [viewRoundsMap]);

  const currentRoundPhotos = viewRoundsMap.get(selectedViewRound) || [];

  const enqueueActiveDraft = async (item: ChecklistItem) => {
    const draftId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      await saveOfflineDraft({
        id: draftId,
        campaignId,
        boothId: booth.id,
        checklistItemId: item.id,
        checklistTitle: item.title,
        notes,
        photos,
        createdAt: new Date().toISOString(),
        status: 'PENDING_SYNC',
      });

      const updated = await listOfflineDraftsByBooth(booth.id);
      setOfflineDrafts(updated);
      setActiveItem(null);
      setPhotos([]);
      setNotes('');
      setErrorMessage(null);
      setSyncErrorMessage(null);
    } catch {
      setErrorMessage(t('errSaveOfflineFailed'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    if (photos.length === 0) {
      setErrorMessage(t('errNeedAtLeastOnePhoto'));
      return;
    }
    const hasMissingGps = photos.some(
      (p) => p.latitude === null || p.latitude === undefined || p.longitude === null || p.longitude === undefined
    );
    if (hasMissingGps) {
      setErrorMessage(tCam('gpsMissingPhotosError'));
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await enqueueActiveDraft(activeItem);
        return;
      }

      const res = await submitEvidenceAction(
        booth.id,
        activeItem.id,
        notes,
        JSON.stringify(photos),
        campaignId
      );

      if (res.success) {
        setActiveItem(null);
        setPhotos([]);
        setNotes('');
        router.refresh();
      } else if (isNetworkSubmitFailure(res)) {
        await enqueueActiveDraft(activeItem);
      } else {
        setErrorMessage(res.error || t('errSubmitFailed'));
      }
    } catch (err) {
      if (isNetworkSubmitFailure(err)) {
        await enqueueActiveDraft(activeItem);
      } else {
        setErrorMessage(err instanceof Error ? err.message : t('errSubmitFailed'));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)] overflow-hidden">
      {mounted && activeZoomUrl && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveZoomUrl(null)}
          style={{ zIndex: 99999 }}
          className="fixed inset-0 bg-black/92 flex flex-col items-center justify-center p-4 backdrop-blur-xs cursor-pointer"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveZoomUrl(null);
            }}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
            title={t('btnClose')}
          >
            <X className="h-5 w-5" />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[85vh] max-w-[95vw] flex flex-col items-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeZoomUrl}
              alt={t('lightboxImageAlt')}
              className="max-h-[80vh] max-w-[90vw] object-contain rounded-xl shadow-2xl border border-white/15"
            />
            <p className="text-center text-xs text-white/85 mt-3 font-medium">
              {t('lightboxClose')}
            </p>
          </div>
        </div>,
        document.body
      )}

      {/* Header Booth */}
      <CardHeader className="bg-[var(--cust-surface-2,#f1f1f3)]/65 border-b border-[var(--cust-border,#e4e4e7)] py-3.5 px-4 sm:px-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8.5 w-8.5 rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] flex items-center justify-center shrink-0">
              <Store className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-sm font-bold text-[var(--cust-fg,#18181b)] truncate">
                  {booth.name}
                </CardTitle>
                <Badge variant="outline" className="text-[10px] font-mono">
                  {booth.code}
                </Badge>
              </div>
              <p className="text-xs text-[var(--cust-muted,#52525b)] truncate mt-0.5">
                {locationName} • {locationAddress}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-[var(--cust-fg,#18181b)] tabular-nums">
              {t('boothCardPassed', { approved: approvedCount, total: totalCount })}
            </span>
            <div className="w-20 bg-[var(--cust-surface,#ffffff)] border border-[var(--cust-border,#e4e4e7)] rounded-full h-2 overflow-hidden">
              <div
                className="bg-emerald-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </CardHeader>

      {/* Checklist Items */}
      <CardContent className="p-4 sm:p-5 space-y-3">
        {syncErrorMessage && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{syncErrorMessage}</span>
          </div>
        )}

        {offlineDrafts.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-2">
                <WifiOff className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-amber-950">
                    {t('offlineBannerTitle', { count: offlineDrafts.length })}
                  </p>
                  <p className="text-amber-800 leading-relaxed">
                    {isOnline ? t('offlineBannerDesc') : t('offlineWaitingNetwork')}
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
                {isSyncing ? t('offlineSyncing') : t('offlineSyncNow')}
              </Button>
            </div>
            {offlineDrafts
              .filter((d) => d.status === 'FAILED' && d.errorMessage)
              .map((d) => (
                <div
                  key={d.id}
                  className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px]"
                >
                  <strong>{d.checklistTitle}:</strong>{' '}
                  {t('offlineSyncFailedReason', { reason: d.errorMessage || '' })}
                </div>
              ))}
          </div>
        )}

        {checklistItems.length === 0 ? (
          <p className="text-xs text-[var(--cust-muted,#52525b)] italic py-2">
            {t('boothCardEmptyChecklist')}
          </p>
        ) : (
          <div className="divide-y divide-[var(--cust-border,#e4e4e7)]">
            {checklistItems.map((item, idx) => {
              const sub = submissionByChecklist.get(item.id);
              const status = sub?.status || 'DRAFT';
              const itemOfflineDrafts = offlineDrafts.filter((d) => d.checklistItemId === item.id);
              const hasOfflineDraft = itemOfflineDrafts.length > 0;
              const failedDraft = itemOfflineDrafts.find((d) => d.status === 'FAILED');

              return (
                <div
                  key={item.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-[13px] font-semibold text-[var(--cust-fg,#18181b)]">
                        #{idx + 1}. {item.title}
                      </span>
                      {hasOfflineDraft && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                          <WifiOff className="h-3 w-3" /> {t('offlineItemBadge')}
                        </span>
                      )}
                      {status === 'APPROVED' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 className="h-3 w-3" /> {t('statusApproved')}
                        </span>
                      )}
                      {status === 'SUBMITTED' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          <Clock className="h-3 w-3" /> {t('statusSubmitted')}
                        </span>
                      )}
                      {status === 'NEEDS_REVISION' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-800 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                          <AlertCircle className="h-3 w-3" /> {t('statusNeedsRevision')}
                        </span>
                      )}
                      {status === 'DRAFT' && (
                        <span className="text-[10px] font-medium text-[var(--cust-muted,#52525b)] bg-[var(--cust-surface-2,#f1f1f3)] px-2 py-0.5 rounded-full">
                          {t('statusDraft')}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-xs text-[var(--cust-muted,#52525b)] leading-relaxed">{item.description}</p>
                    )}

                    {failedDraft?.errorMessage && (
                      <div className="mt-1.5 p-2 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                        {t('offlineSyncFailedReason', { reason: failedDraft.errorMessage })}
                      </div>
                    )}

                    {status === 'NEEDS_REVISION' && sub?.history?.[0]?.notes && (
                      <div className="mt-1.5 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                        <strong>{t('approverNotesLabel')}</strong> {sub.history[0].notes}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {sub && sub.evidence && sub.evidence.length > 0 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenView(sub, item)}
                        className="h-8.5 text-xs gap-1.5"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {t('btnViewEvidence', { count: sub.evidence.length })}
                      </Button>
                    )}

                    {status !== 'APPROVED' && (
                      <Button
                        size="sm"
                        variant={status === 'NEEDS_REVISION' ? 'destructive' : 'default'}
                        onClick={() => handleOpenSubmit(item)}
                        className="h-8.5 text-xs gap-1.5"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        {status === 'DRAFT' ? t('btnCapture') : t('btnRecapture')}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* Modal Nộp / Chụp lại Evidence */}
      <Dialog
        open={Boolean(activeItem)}
        onOpenChange={(open: boolean) => {
          if (!open && !isSubmitting) {
            setActiveItem(null);
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-[var(--cust-fg,#18181b)] flex items-center gap-2">
              <Camera className="h-5 w-5" />
              {t('modalSubmitTitle', { title: activeItem?.title || '' })}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--cust-muted,#52525b)]">
              {t('modalSubmitDesc', { booth: booth.name, location: locationName })}
            </DialogDescription>
          </DialogHeader>

          {activeItem && (
            <form onSubmit={handleSubmit} className="space-y-4 py-2">
              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
                  {errorMessage}
                </div>
              )}

              {activeItem.description && (
                <div className="p-3 bg-[var(--cust-surface-2,#f1f1f3)] border border-[var(--cust-border,#e4e4e7)] rounded-xl text-xs text-[var(--cust-fg,#18181b)]">
                  <strong>{t('standardRequirementLabel')}</strong> {activeItem.description}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
                  {t('evidencePhotosLabel', { max: 5 })}
                </label>
                <CameraUploader
                  photos={photos}
                  onPhotosChange={setPhotos}
                  boothName={booth.name}
                  locationName={locationName}
                  supervisorName={supervisorName}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
                  {t('fieldNotesLabel')}
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder={t('fieldNotesPlaceholder')}
                  className="flex w-full rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-3 py-2 text-xs text-[var(--cust-fg,#18181b)] placeholder:text-[var(--cust-muted,#52525b)]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cust-fg,#18181b)]/15"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveItem(null)}
                  disabled={isSubmitting}
                >
                  {t('btnCancel')}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    isSubmitting ||
                    photos.length === 0 ||
                    photos.some((p) => p.latitude === null || p.latitude === undefined || p.longitude === null || p.longitude === undefined)
                  }
                >
                  {isSubmitting ? t('btnSubmitting') : t('btnConfirmSubmit')}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Xem Chi Tiết Bằng Chứng */}
      <Dialog
        open={Boolean(viewSubmission)}
        onOpenChange={(open: boolean) => {
          if (!open) {
            setViewSubmission(null);
            setViewChecklistItem(null);
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="border-b border-[var(--cust-border,#e4e4e7)] pb-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <DialogTitle className="text-base font-bold text-[var(--cust-fg,#18181b)] flex items-center gap-2">
                <Eye className="h-5 w-5" />
                {t('modalViewTitle')}
              </DialogTitle>
              {viewSubmission && <StatusBadge status={viewSubmission.status} />}
            </div>
            <DialogDescription className="text-xs text-[var(--cust-muted,#52525b)]">
              {t('modalViewSubtitle', {
                booth: booth.name,
                criteria: viewChecklistItem?.title || '',
              })}
            </DialogDescription>
          </DialogHeader>

          {viewSubmission && (
            <div className="space-y-5 py-2">
              {viewAvailableRounds.length > 1 && (
                <div className="flex items-center gap-1.5 p-1 bg-[var(--cust-surface-2,#f1f1f3)] rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-x-auto">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-[var(--cust-muted,#52525b)] px-2 uppercase tracking-wider shrink-0">
                    <Layers className="h-3.5 w-3.5" />
                    {t('roundLabel')}
                  </div>
                  {viewAvailableRounds.map((round) => {
                    const count = (viewRoundsMap.get(round) || []).length;
                    const isLatest = round === viewAvailableRounds[0];
                    const isSelected = selectedViewRound === round;
                    return (
                      <button
                        key={round}
                        type="button"
                        onClick={() => setSelectedViewRound(round)}
                        className={cn(
                          'flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                          isSelected
                            ? 'bg-[var(--cust-surface,#ffffff)] text-[var(--cust-fg,#18181b)] shadow-2xs font-semibold'
                            : 'text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]'
                        )}
                      >
                        <span>
                          {isLatest
                            ? t('roundTabLatest', { round })
                            : t('roundTabHistorical', { round })}
                        </span>
                        <span
                          className={cn(
                            'text-[10px] px-1.5 py-0.5 rounded-full leading-none tabular-nums',
                            isSelected
                              ? 'bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] font-semibold'
                              : 'bg-zinc-200 text-zinc-700'
                          )}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                  <span>{t('actualPhotosHeading', { count: currentRoundPhotos.length })}</span>
                  <span className="text-[11px] text-[var(--cust-muted,#52525b)] font-normal">
                    {t('clickPhotoToZoomHint')}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {currentRoundPhotos.map((ev, idx) => (
                    <div key={ev.id} className="space-y-1.5">
                      <div
                        onClick={() => setActiveZoomUrl(ev.imageUrl)}
                        className="group relative aspect-video sm:aspect-square rounded-xl overflow-hidden border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)] cursor-pointer hover:border-[var(--cust-fg,#18181b)]/40 transition-colors"
                        title={t('clickToZoomTitle')}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={ev.thumbnailUrl || ev.imageUrl}
                          alt={t('photoIndex', { index: idx + 1 })}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                          <ZoomIn className="h-6 w-6" />
                        </div>
                        <span className="absolute bottom-1.5 left-1.5 bg-black/80 text-white text-[10px] px-1.5 py-0.5 rounded-md font-medium">
                          {t('photoIndex', { index: idx + 1 })}
                        </span>

                        {ev.latitude !== null && ev.latitude !== undefined && (
                          <span className="absolute bottom-1.5 right-1.5 bg-emerald-700/95 text-white text-[9px] px-1.5 py-0.5 rounded-md font-medium flex items-center gap-0.5">
                            <MapPin className="h-2.5 w-2.5" />
                            GPS
                          </span>
                        )}
                      </div>

                      {ev.latitude !== null && ev.latitude !== undefined && (
                        <a
                          href={`https://www.google.com/maps?q=${ev.latitude},${ev.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:text-emerald-800 font-medium truncate hover:underline"
                          title={`${ev.latitude.toFixed(6)}, ${ev.longitude?.toFixed(6)}`}
                        >
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate">{tCam('viewOnMaps')}</span>
                          <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {viewSubmission.notes && (
                <div className="p-3 bg-[var(--cust-surface-2,#f1f1f3)] border border-[var(--cust-border,#e4e4e7)] rounded-xl text-xs text-[var(--cust-fg,#18181b)] space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <FileText className="h-3.5 w-3.5 text-[var(--cust-muted,#52525b)]" />
                    {t('notesLabel')}
                  </div>
                  <p className="text-[var(--cust-muted,#52525b)]">{viewSubmission.notes}</p>
                </div>
              )}

              <div className="space-y-2.5 pt-3 border-t border-[var(--cust-border,#e4e4e7)]">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--cust-fg,#18181b)] uppercase tracking-wider">
                  <History className="h-4 w-4 text-[var(--cust-muted,#52525b)]" />
                  {t('auditTrailTitle')}
                </div>

                {!viewSubmission.history || viewSubmission.history.length === 0 ? (
                  <p className="text-xs text-[var(--cust-muted,#52525b)] italic py-1">
                    {t('noHistory')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {viewSubmission.history.map((h) => {
                      const isApproved = h.action === ApprovalAction.APPROVE;
                      const isRevision = h.action === ApprovalAction.REQUEST_REVISION;

                      return (
                        <div
                          key={h.id}
                          className={cn(
                            'p-3 rounded-xl border text-xs space-y-1',
                            isApproved
                              ? 'bg-emerald-50/75 border-emerald-200'
                              : isRevision
                                ? 'bg-rose-50/75 border-rose-200'
                                : 'bg-[var(--cust-surface-2,#f1f1f3)] border-[var(--cust-border,#e4e4e7)]'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full',
                                isApproved
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : isRevision
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-zinc-200 text-zinc-700'
                              )}
                            >
                              {isApproved ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" />
                                  {t('actionApproved')}
                                </>
                              ) : isRevision ? (
                                <>
                                  <AlertCircle className="h-3 w-3" />
                                  {t('actionRevision')}
                                </>
                              ) : (
                                t('actionRejected')
                              )}
                            </span>
                            <span className="text-[11px] text-[var(--cust-muted,#52525b)] font-mono">
                              {formatDateTime(h.createdAt, locale)}
                            </span>
                          </div>

                          {h.notes && (
                            <p
                              className={cn(
                                'text-xs leading-relaxed',
                                isApproved
                                  ? 'text-emerald-950'
                                  : isRevision
                                    ? 'text-rose-950'
                                    : 'text-[var(--cust-fg,#18181b)]'
                              )}
                            >
                              {h.notes}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
