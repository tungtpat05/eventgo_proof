'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Submission, Location, ChecklistItem, Evidence } from '@/domain/entities';
import { ApprovalAction } from '@/domain/enums';
import { reviewSubmissionAction } from '@/features/submissions/actions/submission-actions';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { formatDateTime } from '@/lib/utils';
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
  index,
  roundNumber,
  onZoom,
  tPhoto,
  tCamera,
}: {
  evi: Evidence;
  index: number;
  roundNumber: number;
  onZoom: (url: string) => void;
  tPhoto: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tCamera: any;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div
        onClick={() => onZoom(evi.imageUrl)}
        className="relative aspect-video sm:aspect-square rounded-lg border border-slate-200 overflow-hidden bg-slate-100 cursor-pointer group shadow-xs hover:border-blue-400 transition-colors"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={evi.thumbnailUrl || evi.imageUrl}
          loading="lazy"
          decoding="async"
          alt={tPhoto}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
        />
        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
          <ZoomIn className="h-6 w-6" />
        </div>
        <span className="absolute bottom-1 left-1 bg-black/60 text-white text-[10px] px-1 rounded font-medium">
          {tPhoto}
        </span>

        {evi.latitude !== null && evi.latitude !== undefined && (
          <span className="absolute bottom-1 right-1 bg-emerald-600/90 text-white text-[9px] px-1 rounded font-medium flex items-center gap-0.5">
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
          <MapPin className="h-3 w-3 shrink-0 text-emerald-600" />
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

  // Nhóm danh sách bằng chứng theo từng đợt chụp (round_number)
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

  const [selectedRound, setSelectedRound] = useState<number>(latestRound);
  const [isCompareMode, setIsCompareMode] = useState<boolean>(false);

  useEffect(() => {
    setSelectedRound(latestRound);
  }, [latestRound]);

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
      if (res.errorCode && tErrors.has(res.errorCode as any)) {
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
      {/* Lightbox / High-res photo zoom */}
      {activePhoto && (() => {
        const activeEvi = submission.evidence?.find((e) => e.imageUrl === activePhoto);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
            onClick={() => setActivePhoto(null)}
          >
            <div className="relative max-w-4xl max-h-[92vh] flex flex-col items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activePhoto}
                alt={t('galleryHeading', { count: 1 })}
                className="max-h-[80vh] w-auto rounded-lg shadow-2xl object-contain"
              />

              {activeEvi?.latitude !== null && activeEvi?.latitude !== undefined && (
                <div className="mt-3 flex items-center justify-center gap-2">
                  <a
                    href={`https://www.google.com/maps?q=${activeEvi.latitude},${activeEvi.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-md transition-colors"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {tCamera('viewOnMaps')} ({activeEvi.latitude.toFixed(6)}, {activeEvi.longitude?.toFixed(6)})
                    <ExternalLink className="h-3 w-3 opacity-80" />
                  </a>
                </div>
              )}

              <p className="text-center text-xs text-white/80 mt-2">{t('lightboxClose')}</p>
            </div>
          </div>
        );
      })()}

      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded flex items-center gap-1">
                <Store className="h-3 w-3" />
                {boothName || location?.name || t('defaultBoothName')}
              </span>
              {location && (
                <span className="text-xs text-slate-500">
                  {t('locationAt', { name: location.name, city: location.city })}
                </span>
              )}
              <StatusBadge status={submission.status} />
            </div>
            <CardTitle className="text-lg font-bold text-slate-900">
              {checklistItem?.title || t('defaultChecklistTitle')}
            </CardTitle>
          </div>

          <div className="text-xs text-slate-500">
            {t('submittedAt', { time: formatDateTime(submission.submittedAt, locale) })}
          </div>
        </CardHeader>

        <CardContent className="space-y-6 pt-5">
          {errorMsg && (
            <div className="rounded-lg bg-red-50 p-3 text-xs text-red-600 border border-red-200">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700 border border-emerald-200 flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              {successMsg}
            </div>
          )}

          {/* Thanh chuyển đổi đợt nộp & chế độ so sánh Trước / Sau */}
          {availableRounds.length > 1 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-100/80 border border-slate-200">
              {/* Tabs chọn vòng chụp */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1 mr-1">
                  <Layers className="h-3.5 w-3.5 text-slate-400" />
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
                        setSelectedRound(round);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-white text-blue-700 shadow-2xs border border-blue-200'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                    >
                      <span>
                        {isLatest
                          ? t('roundTabLatest', { round })
                          : t('roundTabHistorical', { round })}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                          isSelected ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Nút bật/tắt chế độ so sánh Đối chiếu */}
              {previousRound && (
                <Button
                  type="button"
                  variant={isCompareMode ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setIsCompareMode(!isCompareMode)}
                  className={`h-7.5 text-xs gap-1.5 cursor-pointer font-semibold shrink-0 ${
                    isCompareMode
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      : 'border-indigo-200 text-indigo-700 hover:bg-indigo-50'
                  }`}
                >
                  <Split className="h-3.5 w-3.5" />
                  {isCompareMode ? t('btnExitCompare') : t('btnCompareMode')}
                </Button>
              )}
            </div>
          )}

          {/* CHẾ ĐỘ 1: SO SÁNH TRƯỚC / SAU (SIDE-BY-SIDE DIFF) */}
          {isCompareMode && previousRound ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Cột Trái: Đợt chụp trước bị từ chối */}
              <div className="rounded-xl border border-red-200 bg-red-50/20 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-red-100 pb-2">
                  <span className="text-xs font-bold text-red-700 uppercase tracking-wide">
                    {t('comparePreviousTitle', { round: previousRound })}
                  </span>
                  <span className="bg-red-100 text-red-700 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                    {t('auditNeedsRevision')}
                  </span>
                </div>

                {/* Lý do từ chối tương ứng của lần này trong history */}
                {(() => {
                  const revEvent = submission.history?.find((h) => h.action === ApprovalAction.REQUEST_REVISION);
                  return revEvent?.notes ? (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      <strong>{t('compareRevisionReason')}</strong> {revEvent.notes}
                    </div>
                  ) : null;
                })()}

                <div className="grid grid-cols-2 gap-2.5">
                  {(roundsMap.get(previousRound) || []).map((evi, idx) => (
                    <PhotoCard
                      key={evi.id}
                      evi={evi}
                      index={idx}
                      roundNumber={previousRound}
                      onZoom={setActivePhoto}
                      tPhoto={t('photoBadge', { index: idx + 1 })}
                      tCamera={tCamera}
                    />
                  ))}
                </div>
              </div>

              {/* Cột Phải: Đợt nộp mới nhất */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/20 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-blue-100 pb-2">
                  <span className="text-xs font-bold text-blue-700 uppercase tracking-wide">
                    {t('compareCurrentTitle', { round: latestRound })}
                  </span>
                  <StatusBadge status={submission.status} />
                </div>

                {submission.notes ? (
                  <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800">
                    <strong>{t('compareFieldNotes')}</strong> {submission.notes}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2.5">
                  {(roundsMap.get(latestRound) || []).map((evi, idx) => (
                    <PhotoCard
                      key={evi.id}
                      evi={evi}
                      index={idx}
                      roundNumber={latestRound}
                      onZoom={setActivePhoto}
                      tPhoto={t('photoBadge', { index: idx + 1 })}
                      tCamera={tCamera}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* CHẾ ĐỘ 2: XEM GALLERY BÌNH THƯỜNG THEO ĐỢT ĐƯỢC CHỌN */
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  {t('galleryHeading', { count: (roundsMap.get(selectedRound) || []).length })}
                  {availableRounds.length > 1 && (
                    <span className="ml-2 text-slate-500 font-normal">
                      ({selectedRound === latestRound ? t('roundTabLatest', { round: selectedRound }) : t('roundTabHistorical', { round: selectedRound })})
                    </span>
                  )}
                </h4>
              </div>

              {/* Cảnh báo nếu đang xem lại ảnh cũ đã bị từ chối */}
              {selectedRound < latestRound && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>{t('historicalRoundWarning')}</span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {(roundsMap.get(selectedRound) || []).map((evi, idx) => (
                  <PhotoCard
                    key={evi.id}
                    evi={evi}
                    index={idx}
                    roundNumber={selectedRound}
                    onZoom={setActivePhoto}
                    tPhoto={t('photoBadge', { index: idx + 1 })}
                    tCamera={tCamera}
                  />
                ))}
              </div>

              {/* Supervisor Notes cho đợt mới nhất */}
              {selectedRound === latestRound && submission.notes && (
                <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-200 text-xs space-y-1">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
                    {t('notesFromField')}
                  </span>
                  <p className="text-slate-600 pl-5">{submission.notes}</p>
                </div>
              )}
            </div>
          )}

          {/* Review Actions Panel */}
          {submission.status !== 'APPROVED' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase text-slate-800">
                {t('decisionHeading')}
              </h4>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">
                  {t('decisionLabel')}
                </label>
                <textarea
                  value={revisionNotes}
                  onChange={(e) => setRevisionNotes(e.target.value)}
                  rows={2}
                  placeholder={t('decisionPlaceholder')}
                  className="flex w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Button
                  type="button"
                  onClick={() => handleReview(ApprovalAction.APPROVE)}
                  disabled={isProcessing}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-2 text-xs h-9"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {t('approveAction')}
                </Button>

                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => handleReview(ApprovalAction.REQUEST_REVISION)}
                  disabled={isProcessing}
                  className="flex-1 flex items-center justify-center gap-2 text-xs h-9"
                >
                  <AlertTriangle className="h-4 w-4" />
                  {t('rejectAction')}
                </Button>
              </div>
            </div>
          )}

          {/* Immutable Audit History Timeline */}
          {submission.history && submission.history.length > 0 && (
            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold uppercase text-slate-700 flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-slate-400" />
                {t('auditHeading')}
              </h4>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white overflow-hidden text-xs">
                {submission.history.map((h) => (
                  <div key={h.id} className="p-3 flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold ${
                            h.action === ApprovalAction.APPROVE ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {h.action === ApprovalAction.APPROVE ? t('auditApproved') : t('auditNeedsRevision')}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(h.createdAt, locale)}
                        </span>
                      </div>
                      {h.notes && <p className="text-slate-600">{h.notes}</p>}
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
