'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CameraUploader, CapturedPhoto } from '@/features/evidence/components/camera-uploader';
import { submitEvidenceAction } from '../actions/submission-actions';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { SelectMenu } from '@/components/ui/select-menu';
import { ArrowLeft, CheckCircle2, AlertCircle, Send, Loader2 } from 'lucide-react';
import { ChecklistItem, Location } from '@/domain/entities';
import { useTranslations } from 'next-intl';

interface SupervisorSubmitFormProps {
  location: Location;
  checklistItems: ChecklistItem[];
}

export function SupervisorSubmitForm({ location, checklistItems }: SupervisorSubmitFormProps) {
  const router = useRouter();
  const tOps = useTranslations('operations');
  const [selectedItemId, setSelectedItemId] = useState(checklistItems[0]?.id || '');
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const selectedItem = checklistItems.find((i) => i.id === selectedItemId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (photos.length === 0) {
      setMessage({ text: 'Vui lòng đính kèm ít nhất 1 ảnh bằng chứng trước khi nộp.', isError: true });
      return;
    }

    if (photos.some((p) => p.latitude === null || p.latitude === undefined || p.longitude === null || p.longitude === undefined)) {
      setMessage({ text: 'Tất cả ảnh bằng chứng bắt buộc phải có tọa độ GPS hợp lệ.', isError: true });
      return;
    }

    setIsSubmitting(true);
    setMessage(null);

    const res = await submitEvidenceAction(
      location.id,
      selectedItemId,
      notes,
      JSON.stringify(photos)
    );

    setIsSubmitting(false);

    if (res.error) {
      setMessage({ text: res.error, isError: true });
    } else {
      setMessage({ text: 'Đã nộp bằng chứng thành công! Đang chuyển hướng...' });
      setTimeout(() => {
        router.push(`/locations/${location.id}`);
      }, 1200);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-4 pb-12">
      <div className="flex items-center gap-2">
        <Link href={`/locations/${location.id}`}>
          <Button variant="ghost" size="sm" className="gap-1.5 text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]">
            <ArrowLeft className="h-4 w-4" />
            Quay lại chi tiết địa điểm
          </Button>
        </Link>
      </div>

      <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)] overflow-hidden">
        <CardHeader className="bg-[var(--cust-surface-2,#f1f1f3)]/65 border-b border-[var(--cust-border,#e4e4e7)] pb-4">
          <span className="inline-flex w-fit items-center rounded-full bg-[var(--cust-brand-tile,#e2f051)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--cust-brand-ink,#18181b)] uppercase tracking-wider">
            {location.city} — Hiện Trường
          </span>
          <CardTitle className="text-lg font-bold text-[var(--cust-fg,#18181b)] mt-1">
            {location.name}
          </CardTitle>
          <CardDescription className="text-xs text-[var(--cust-muted,#52525b)]">
            Chọn tiêu chí nghiệm thu và chụp ảnh thực tế tại gian hàng để nộp duyệt.
          </CardDescription>
        </CardHeader>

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
                Tiêu chí cần nộp bằng chứng *
              </label>
              <SelectMenu
                size="lg"
                value={selectedItemId}
                onValueChange={(val) => {
                  setSelectedItemId(val);
                  setPhotos([]);
                  setNotes('');
                }}
                options={checklistItems.map((item, idx) => ({
                  value: item.id,
                  label: `#${idx + 1}. ${item.title}`,
                }))}
              />
            </div>

            {selectedItem?.description && (
              <div className="rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] p-3 text-xs text-[var(--cust-fg,#18181b)] border border-[var(--cust-border,#e4e4e7)]">
                <strong>Yêu cầu tiêu chuẩn:</strong> {selectedItem.description}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
                Ảnh bằng chứng thực tế * (Tối đa 5 ảnh)
              </label>
              <CameraUploader
                photos={photos}
                onPhotosChange={setPhotos}
                locationName={location.name}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
                Ghi chú của Giám sát (Tùy chọn)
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
              disabled={isSubmitting || photos.length === 0}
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
          </CardContent>
        </form>
      </Card>
    </div>
  );
}
