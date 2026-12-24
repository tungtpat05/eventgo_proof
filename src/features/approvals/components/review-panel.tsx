'use client';

import React, { useState, useMemo } from 'react';
import { Submission, Location, ChecklistItem, Evidence } from '@/domain/entities';
import { ApprovalAction } from '@/domain/enums';
import { reviewSubmissionAction } from '@/features/submissions/actions/submission-actions';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { formatDateTime, cn } from '@/lib/utils';
import {
  CheckCircle2,
  AlertTriangle,
  History,
  MessageSquare,
  ZoomIn,
  Store,
  MapPin,
  ExternalLink,
  Split,
  Layers,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';

interface ReviewPanelProps {
  submission: Submission;
  location?: Location | null;
  checklistItem?: ChecklistItem | null;
  boothName?: string | null;
  campaignId?: string;
}

function PhotoCard({
  evi,
  onZoom,
  tPhoto,
  tCamera,
}: {
  evi: Evidence;
  onZoom: (url: string) => void;
  tPhoto: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tCamera: any;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div
        onClick={() => onZoom(evi.imageUrl)}
        className="relative aspect-video sm:aspect-square rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-hidden bg-[var(--cust-surface-2,#f1f1f3)] cursor-pointer group hover:border-[var(--cust-fg,#18181b)]/40 transition-colors"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={evi.thumbnailUrl || evi.imageUrl}
          loading="lazy"
          decoding="async"
          alt={tPhoto}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
        />
        <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
          <ZoomIn className="h-6 w-6" />
        </div>
        <span className="absolute bottom-1.5 left-1.5 bg-black/80 text-white text-[10px] px-1.5 py-0.5 rounded-md font-medium">
          {tPhoto}
        </span>

        {evi.latitude !== null && evi.latitude !== undefined && (
          <span className="absolute bottom-1.5 right-1.5 bg-emerald-700/95 text-white text-[9px] px-1.5 py-0.5 rounded-md font-medium flex items-center gap-0.5">
            <MapPin className="h-2.5 w-2.5" />
            {tCamera('gpsBadge')}
          </span>
        )}
      </div>

      {evi.latitude !== null && evi.latitude !== undefined && (
        <a
          href={`https://www.google.com/maps?q=${evi.latitude},${evi.longitude}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:text-emerald-800 font-medium truncate hover:underline"
          title={`${evi.latitude.toFixed(6)}, ${evi.longitude?.toFixed(6)}`}
        >
          <MapPin className="h-3 w-3 shrink-0" />
          <span className="truncate">{tCamera('viewOnMaps')}</span>
          <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
        </a>
      )}
    </div>
  );
}

export function ReviewPanel({ submission, location, checklistItem, boothName, campaignId }: ReviewPanelProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('operations.approvals');
  const tCamera = useTranslations('operations.camera');
  const tErrors = useTranslations('errors');
  const [activePhoto, setActivePhoto] = useState<string | null>(null);
  const [revisionNotes, setRevisionNotes] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const roundsMap = useMemo(() => {
    const map = new Map<number, Evidence[]>();
    (submission.evidence || []).forEach((evi) => {
      const r = evi.roundNumber || 1;
      if (!map.has(r)) map.set(r, []);
      map.get(r)!.push(evi);
    });
    return map;
  }, [submission.evidence]);

  const availableRounds = useMemo(() => {
    const sorted = Array.from(roundsMap.keys()).sort((a, b) => b - a);
    return sorted.length > 0 ? sorted : [1];
  }, [roundsMap]);

  const latestRound = availableRounds[0];
  const previousRound = availableRounds[1] || null;

  const [roundOverride, setRoundOverride] = useState<{
    latest: number;
    round: number;
  } | null>(null);
  const [isCompareMode, setIsCompareMode] = useState<boolean>(false);

  const selectedRound =
    roundOverride && roundOverride.latest === latestRound
      ? roundOverride.round
      : latestRound;

  const handleReview = async (action: ApprovalAction) => {
    if (action === ApprovalAction.REQUEST_REVISION && (!revisionNotes || revisionNotes.trim().length === 0)) {
      setErrorMsg(t('errRevisionNotesRequired'));
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await reviewSubmissionAction(
      submission.id,
      action,
      action === ApprovalAction.REQUEST_REVISION ? revisionNotes : t('defaultApprovalNote'),
      campaignId
    );

    setIsProcessing(false);

    if (res.error) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (res.errorCode && tErrors.has(res.errorCode as any)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setErrorMsg(tErrors(res.errorCode as any, res.params as any));
      } else {
        setErrorMsg(res.error);
      }
    } else {
      setSuccessMsg(
        action === ApprovalAction.APPROVE
          ? t('toastApproved')
          : t('toastRevisionSent')
      );
      setRevisionNotes('');
      router.refresh();
    }
  };

  return (
    <div className="space-y-6">
      {activePhoto && (() => {
        const activeEvi = submission.evidence?.find((e) => e.imageUrl === activePhoto);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
            onClick={() => setActivePhoto(null)}
          >
            <div className="relative max-w-4xl max-h-[92vh] flex flex-col items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhoto}
                alt={t('galleryHeading', { count: 1 })}
                className="max-h-[80vh] w-auto rounded-xl shadow-2xl object-contain"
              />

              {activeEvi?.latitude !== null && activeEvi?.latitude !== undefined && (
                <div className="mt-3 flex items-center justify-center gap-2">
                  <a
                    href={`https://www.google.com/maps?q=${activeEvi.latitude},${activeEvi.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-md transition-colors"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {tCamera('viewOnMaps')} ({activeEvi.latitude.toFixed(6)}, {activeEvi.longitude?.toFixed(6)})
                    <ExternalLink className="h-3 w-3 opacity-80" />
                  </a>
                </div>
              )}

              <p className="text-center text-xs text-white/85 mt-2">{t('lightboxClose')}</p>
            </div>
          </div>
        );
      })()}

      <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[var(--cust-border,#e4e4e7)]">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cust-brand-ink,#18181b)] bg-[var(--cust-brand-tile,#e2f051)] px-2.5 py-0.5 rounded-full">
                <Store className="h-3 w-3" />
                {boothName || location?.name || t('defaultBoothName')}
              </span>
              {location && (
                <span className="text-xs text-[var(--cust-muted,#52525b)]">
                  {t('locationAt', { name: location.name, city: location.city })}
                </span>
              )}
              <StatusBadge status={submission.status} />
            </div>
            <CardTitle className="text-base sm:text-lg font-bold text-[var(--cust-fg,#18181b)]">
              {checklistItem?.title || t('defaultChecklistTitle')}
            </CardTitle>
          </div>

          <div className="text-xs text-[var(--cust-muted,#52525b)] shrink-0">
            {t('submittedAt', { time: formatDateTime(submission.submittedAt, locale) })}
          </div>
        </CardHeader>

        <CardContent className="space-y-6 pt-5">
          {errorMsg && (
            <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800 border border-rose-200">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 border border-emerald-200 flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              {successMsg}
            </div>
          )}

          {availableRounds.length > 1 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2 rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] border border-[var(--cust-border,#e4e4e7)]">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-[var(--cust-muted,#52525b)] uppercase tracking-wider flex items-center gap-1 px-1.5">
                  <Layers className="h-3.5 w-3.5" />
                  <span>{t('roundBadge', { round: '' }).trim()}:</span>
                </span>
                {availableRounds.map((round) => {
                  const isLatest = round === latestRound;
                  const count = roundsMap.get(round)?.length || 0;
                  const isSelected = !isCompareMode && selectedRound === round;
                  return (
                    <button
                      key={round}
                      type="button"
                      onClick={() => {
                        setIsCompareMode(false);
                        setRoundOverride({ latest: latestRound, round });
                      }}
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer',
                        isSelected
                          ? 'bg-[var(--cust-surface,#ffffff)] text-[var(--cust-fg,#18181b)] font-semibold shadow-2xs'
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

              {previousRound && (
                <Button
                  type="button"
                  variant={isCompareMode ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setIsCompareMode(!isCompareMode)}
                  className="h-8 text-xs gap-1.5 shrink-0"
                >
                  <Split className="h-3.5 w-3.5" />
                  {isCompareMode ? t('btnExitCompare') : t('btnCompareMode')}
                </Button>
              )}
            </div>
          )}

          {isCompareMode && previousRound ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-rose-200/70 pb-2">
                  <span className="text-xs font-bold text-rose-800 uppercase tracking-wide">
                    {t('comparePreviousTitle', { round: previousRound })}
                  </span>
                  <span className="bg-rose-100 text-rose-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                    {t('auditNeedsRevision')}
                  </span>
                </div>

                {(() => {
                  const revEvent = submission.history?.find((h) => h.action === ApprovalAction.REQUEST_REVISION);
                  return revEvent?.notes ? (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                      <strong>{t('compareRevisionReason')}</strong> {revEvent.notes}
                    </div>
                  ) : null;
                })()}

                <div className="grid grid-cols-2 gap-2.5">
                  {(roundsMap.get(previousRound) || []).map((evi, idx) => (
                    <PhotoCard
                      key={evi.id}
                      evi={evi}
                      onZoom={setActivePhoto}
                      tPhoto={t('photoBadge', { index: idx + 1 })}
                      tCamera={tCamera}
                    />
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[var(--cust-border,#e4e4e7)] pb-2">
                  <span className="text-xs font-bold text-[var(--cust-fg,#18181b)] uppercase tracking-wide">
                    {t('compareCurrentTitle', { round: latestRound })}
                  </span>
                  <StatusBadge status={submission.status} />
                </div>

                {submission.notes ? (
                  <div className="p-2.5 rounded-xl bg-[var(--cust-surface,#ffffff)] border border-[var(--cust-border,#e4e4e7)] text-xs text-[var(--cust-fg,#18181b)]">
                    <strong>{t('compareFieldNotes')}</strong> {submission.notes}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2.5">
                  {(roundsMap.get(latestRound) || []).map((evi, idx) => (
                    <PhotoCard
                      key={evi.id}
                      evi={evi}
                      onZoom={setActivePhoto}
                      tPhoto={t('photoBadge', { index: idx + 1 })}
                      tCamera={tCamera}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--cust-muted,#52525b)]">
                  {t('galleryHeading', { count: (roundsMap.get(selectedRound) || []).length })}
                  {availableRounds.length > 1 && (
                    <span className="ml-2 font-normal">
                      ({selectedRound === latestRound ? t('roundTabLatest', { round: selectedRound }) : t('roundTabHistorical', { round: selectedRound })})
                    </span>
                  )}
                </h4>
              </div>

              {selectedRound < latestRound && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{t('historicalRoundWarning')}</span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {(roundsMap.get(selectedRound) || []).map((evi, idx) => (
                  <PhotoCard
                    key={evi.id}
                    evi={evi}
                    onZoom={setActivePhoto}
                    tPhoto={t('photoBadge', { index: idx + 1 })}
                    tCamera={tCamera}
                  />
                ))}
              </div>

              {selectedRound === latestRound && submission.notes && (
                <div className="rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] p-3.5 border border-[var(--cust-border,#e4e4e7)] text-xs space-y-1">
                  <span className="font-semibold text-[var(--cust-fg,#18181b)] flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5 text-[var(--cust-muted,#52525b)]" />
                    {t('notesFromField')}
                  </span>
                  <p className="text-[var(--cust-muted,#52525b)] pl-5">{submission.notes}</p>
                </div>
              )}
            </div>
          )}

          {submission.status !== 'APPROVED' && (
            <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/60 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase text-[var(--cust-fg,#18181b)]">
                {t('decisionHeading')}
              </h4>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--cust-muted,#52525b)]">
                  {t('decisionLabel')}
                </label>
                <textarea
                  value={revisionNotes}
                  onChange={(e) => setRevisionNotes(e.target.value)}
                  rows={2}
                  placeholder={t('decisionPlaceholder')}
                  className="flex w-full rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-3 py-2 text-xs text-[var(--cust-fg,#18181b)] placeholder:text-[var(--cust-muted,#52525b)]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cust-fg,#18181b)]/15"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <Button
                  type="button"
                  onClick={() => handleReview(ApprovalAction.APPROVE)}
                  disabled={isProcessing}
                  className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white gap-2 text-xs h-9.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {t('approveAction')}
                </Button>

                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => handleReview(ApprovalAction.REQUEST_REVISION)}
                  disabled={isProcessing}
                  className="flex-1 gap-2 text-xs h-9.5"
                >
                  <AlertTriangle className="h-4 w-4" />
                  {t('rejectAction')}
                </Button>
              </div>
            </div>
          )}

          {submission.history && submission.history.length > 0 && (
            <div className="space-y-2.5 pt-1">
              <h4 className="text-xs font-bold uppercase text-[var(--cust-muted,#52525b)] flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" />
                {t('auditHeading')}
              </h4>
              <div className="divide-y divide-[var(--cust-border,#e4e4e7)] rounded-xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden text-xs">
                {submission.history.map((h) => (
                  <div key={h.id} className="p-3 flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'font-semibold',
                            h.action === ApprovalAction.APPROVE ? 'text-emerald-700' : 'text-rose-700'
                          )}
                        >
                          {h.action === ApprovalAction.APPROVE ? t('auditApproved') : t('auditNeedsRevision')}
                        </span>
                        <span className="text-[11px] text-[var(--cust-muted,#52525b)] font-mono">
                          {formatDateTime(h.createdAt, locale)}
                        </span>
                      </div>
                      {h.notes && <p className="text-[var(--cust-muted,#52525b)]">{h.notes}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
