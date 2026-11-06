'use client';

import React, { useState, useMemo, useEffect } from 'react';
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
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { formatDateTime } from '@/lib/utils';
import { StatusBadge } from '@/components/shared/status-badge';

interface BoothSupervisionCardProps {
  booth: Booth;
  locationName: string;
  locationAddress: string;
  checklistItems: ChecklistItem[];
  submissions: Submission[];
  campaignId: string;
}

export function BoothSupervisionCard({
  booth,
  locationName,
  locationAddress,
  checklistItems,
  submissions,
  campaignId,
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

  // Xem chi tiết bằng chứng đã nộp
  const [mounted, setMounted] = useState(false);
  const [viewSubmission, setViewSubmission] = useState<Submission | null>(null);
  const [viewChecklistItem, setViewChecklistItem] = useState<ChecklistItem | null>(null);
  const [selectedViewRound, setSelectedViewRound] = useState<number>(1);
  const [activeZoomUrl, setActiveZoomUrl] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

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
    // Nhóm rounds để lấy round mới nhất làm mặc định
    const rSet = new Set<number>((sub.evidence || []).map((e) => e.roundNumber || 1));
    const maxR = rSet.size > 0 ? Math.max(...Array.from(rSet)) : sub.currentRound || 1;
    setSelectedViewRound(maxR);
  };

  // Nhóm danh sách ảnh của bài nộp theo round_number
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

    const res = await submitEvidenceAction(
      booth.id,
      activeItem.id,
      notes,
      JSON.stringify(photos),
      campaignId
    );

    setIsSubmitting(false);

    if (res.success) {
      setActiveItem(null);
      router.refresh();
    } else {
      setErrorMessage(res.error || t('errSubmitFailed'));
    }
  };

  return (
    <Card className="border-slate-200 shadow-xs overflow-hidden">
      {/* Lightbox phóng to ảnh chất lượng cao đưa thẳng lên document.body với z-index tuyệt đối */}
      {mounted && activeZoomUrl && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveZoomUrl(null)}
          style={{ zIndex: 99999 }}
          className="fixed inset-0 bg-black/95 flex flex-col items-center justify-center p-4 backdrop-blur-md cursor-pointer animate-in fade-in duration-200"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveZoomUrl(null);
            }}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
            title="Đóng"
          >
            <X className="h-6 w-6" />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[85vh] max-w-[95vw] flex flex-col items-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeZoomUrl}
              alt="Bằng chứng hiện trường phóng to"
              className="max-h-[80vh] max-w-[90vw] object-contain rounded-lg shadow-2xl border border-white/10"
            />
            <p className="text-center text-xs text-white/80 mt-3 font-medium">
              {t('lightboxClose')}
            </p>
          </div>
        </div>,
        document.body
      )}

      {/* Header Booth */}
      <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-3 px-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Store className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-bold text-slate-900">
                  {booth.name}
                </CardTitle>
                <Badge variant="outline" className="text-[10px] font-mono text-slate-500">
                  {booth.code}
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate max-w-sm">
                {locationName} • {locationAddress}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">
              {t('boothCardPassed', { approved: approvedCount, total: totalCount })}
            </span>
            <div className="w-20 bg-slate-200 rounded-full h-2 overflow-hidden">
              <div
                className="bg-emerald-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </CardHeader>

      {/* Danh sách tiêu chí Checklist */}
      <CardContent className="p-4 space-y-3">
        {checklistItems.length === 0 ? (
          <p className="text-xs text-slate-400 italic py-2">
            {t('boothCardEmptyChecklist')}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {checklistItems.map((item, idx) => {
              const sub = submissionByChecklist.get(item.id);
              const status = sub?.status || 'DRAFT';

              return (
                <div
                  key={item.id}
                  className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        #{idx + 1}. {item.title}
                      </span>
                      {status === 'APPROVED' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          <CheckCircle2 className="h-3 w-3" /> {t('statusApproved')}
                        </span>
                      )}
                      {status === 'SUBMITTED' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                          <Clock className="h-3 w-3" /> {t('statusSubmitted')}
                        </span>
                      )}
                      {status === 'NEEDS_REVISION' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                          <AlertCircle className="h-3 w-3" /> {t('statusNeedsRevision')}
                        </span>
                      )}
                      {status === 'DRAFT' && (
                        <span className="text-[10px] font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                          {t('statusDraft')}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-[11px] text-slate-400">{item.description}</p>
                    )}

                    {/* Hiển thị lý do yêu cầu sửa nếu có */}
                    {status === 'NEEDS_REVISION' && sub?.history?.[0]?.notes && (
                      <div className="mt-1 p-2 rounded bg-red-50 border border-red-100 text-[11px] text-red-700">
                        <strong>{t('approverNotesLabel')}</strong> {sub.history[0].notes}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {sub && sub.evidence && sub.evidence.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenView(sub, item)}
                        className="h-8 text-xs text-slate-600 hover:text-slate-900 gap-1.5 cursor-pointer bg-slate-50 hover:bg-slate-100 border border-slate-200/80"
                      >
                        <Eye className="h-3.5 w-3.5 text-blue-600" />
                        {t('btnViewEvidence', { count: sub.evidence.length })}
                      </Button>
                    )}

                    {status !== 'APPROVED' && (
                      <Button
                        size="sm"
                        onClick={() => handleOpenSubmit(item)}
                        className={`h-8 text-xs gap-1.5 cursor-pointer ${
                          status === 'NEEDS_REVISION'
                            ? 'bg-red-600 hover:bg-red-700 text-white'
                            : 'bg-blue-600 hover:bg-blue-700 text-white'
                        }`}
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
      <Dialog open={Boolean(activeItem)} onOpenChange={(open: boolean) => !open && setActiveItem(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Camera className="h-5 w-5 text-blue-600" />
              {t('modalSubmitTitle', { title: activeItem?.title || '' })}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              {t('modalSubmitDesc', { booth: booth.name, location: locationName })}
            </DialogDescription>
          </DialogHeader>

          {activeItem && (
            <form onSubmit={handleSubmit} className="space-y-4 py-2">
              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600">
                  {errorMessage}
                </div>
              )}

              {activeItem.description && (
                <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-lg text-xs text-blue-800">
                  <strong>{t('standardRequirementLabel')}</strong> {activeItem.description}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-slate-700">
                  {t('evidencePhotosLabel', { max: 5 })}
                </label>
                <CameraUploader
                  photos={photos}
                  onPhotosChange={setPhotos}
                  boothName={booth.name}
                  locationName={locationName}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-slate-700">
                  {t('fieldNotesLabel')}
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder={t('fieldNotesPlaceholder')}
                  className="flex w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-600"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveItem(null)}
                  disabled={isSubmitting}
                  className="cursor-pointer"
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
                  className="bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  {isSubmitting ? t('btnSubmitting') : t('btnConfirmSubmit')}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Nâng Cao: Xem Chi Tiết Bằng Chứng, Phân Đợt Chụp & Audit Trail */}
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
          <DialogHeader className="border-b border-slate-100 pb-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Eye className="h-5 w-5 text-blue-600" />
                {t('modalViewTitle')}
              </DialogTitle>
              {viewSubmission && (
                <StatusBadge status={viewSubmission.status} />
              )}
            </div>
            <DialogDescription className="text-xs text-slate-500">
              {t('modalViewSubtitle', {
                booth: booth.name,
                criteria: viewChecklistItem?.title || '',
              })}
            </DialogDescription>
          </DialogHeader>

          {viewSubmission && (
            <div className="space-y-5 py-2">
              {/* Bộ chọn Đợt chụp (Round Switcher Tabs) nếu có nhiều hơn 1 đợt */}
              {viewAvailableRounds.length > 1 && (
                <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-lg border border-slate-200/80 overflow-x-auto">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 px-2 uppercase tracking-wider">
                    <Layers className="h-3.5 w-3.5" />
                    Đợt:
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
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          isSelected
                            ? 'bg-white text-blue-700 shadow-xs border border-slate-200/60 font-bold'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                        }`}
                      >
                        <span>
                          {isLatest
                            ? t('roundTabLatest', { round })
                            : t('roundTabHistorical', { round })}
                        </span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isSelected ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-600'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Lưới hình ảnh bằng chứng của đợt đang chọn */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Ảnh bằng chứng thực tế ({currentRoundPhotos.length} ảnh)</span>
                  <span className="text-[11px] text-slate-400 font-normal">
                    Bấm vào ảnh để phóng to chi tiết
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {currentRoundPhotos.map((ev, idx) => (
                    <div key={ev.id} className="space-y-1.5">
                      <div
                        onClick={() => setActiveZoomUrl(ev.imageUrl)}
                        className="group relative aspect-video sm:aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer shadow-xs hover:border-blue-400 transition-all"
                        title="Bấm để phóng to"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={ev.thumbnailUrl || ev.imageUrl}
                          alt={t('photoIndex', { index: idx + 1 })}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                          <ZoomIn className="h-6 w-6" />
                        </div>
                        <span className="absolute bottom-1.5 left-1.5 bg-black/70 text-white text-[10px] px-1.5 py-0.5 rounded font-medium">
                          {t('photoIndex', { index: idx + 1 })}
                        </span>

                        {ev.latitude !== null && ev.latitude !== undefined && (
                          <span className="absolute bottom-1.5 right-1.5 bg-emerald-600/90 text-white text-[9px] px-1.5 py-0.5 rounded font-medium flex items-center gap-0.5">
                            <MapPin className="h-2.5 w-2.5" />
                            GPS
                          </span>
                        )}
                      </div>

                      {/* Tọa độ GPS & Link Google Maps */}
                      {ev.latitude !== null && ev.latitude !== undefined && (
                        <a
                          href={`https://www.google.com/maps?q=${ev.latitude},${ev.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:text-emerald-800 font-medium truncate hover:underline"
                          title={`${ev.latitude.toFixed(6)}, ${ev.longitude?.toFixed(6)}`}
                        >
                          <MapPin className="h-3 w-3 shrink-0 text-emerald-600" />
                          <span className="truncate">{tCam('viewOnMaps')}</span>
                          <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Ghi chú hiện trường của Supervisor */}
              {viewSubmission.notes && (
                <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg text-xs text-slate-700 space-y-1">
                  <div className="flex items-center gap-1 font-semibold text-slate-800">
                    <FileText className="h-3.5 w-3.5 text-slate-500" />
                    {t('notesLabel')}
                  </div>
                  <p className="text-slate-600">{viewSubmission.notes}</p>
                </div>
              )}

              {/* Immutable Audit Trail: Lịch sử thẩm định & Phản hồi */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wider">
                  <History className="h-4 w-4 text-slate-500" />
                  {t('auditTrailTitle')}
                </div>

                {!viewSubmission.history || viewSubmission.history.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-1">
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
                          className={`p-2.5 rounded-lg border text-xs space-y-1 ${
                            isApproved
                              ? 'bg-emerald-50/70 border-emerald-200/80'
                              : isRevision
                              ? 'bg-red-50/70 border-red-200/80'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded ${
                                isApproved
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : isRevision
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {isApproved ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                  {t('actionApproved')}
                                </>
                              ) : isRevision ? (
                                <>
                                  <AlertCircle className="h-3 w-3 text-red-600" />
                                  {t('actionRevision')}
                                </>
                              ) : (
                                t('actionRejected')
                              )}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {formatDateTime(h.createdAt, locale)}
                            </span>
                          </div>

                          {h.notes && (
                            <p
                              className={`text-[11px] leading-relaxed ${
                                isApproved
                                  ? 'text-emerald-900'
                                  : isRevision
                                  ? 'text-red-900'
                                  : 'text-slate-700'
                              }`}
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
