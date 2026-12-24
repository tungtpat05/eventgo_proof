'use client';

import React, { useRef, useState } from 'react';
import { Camera, X, Loader2, MapPin, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslations } from 'next-intl';

export interface CapturedPhoto {
  id: string;
  dataUrl: string;
  fileSizeBytes: number;
  latitude?: number | null;
  longitude?: number | null;
  locationAccuracy?: number | null;
  capturedAt?: string;
}

interface CameraUploaderProps {
  photos: CapturedPhoto[];
  onPhotosChange: (photos: CapturedPhoto[]) => void;
  maxPhotos?: number;
  boothName?: string;
  locationName?: string;
  supervisorName?: string;
}

export interface GeoLocationResult {
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  errorCode?: 'NOT_SUPPORTED' | 'PERMISSION_DENIED' | 'POSITION_UNAVAILABLE' | 'TIMEOUT' | 'UNKNOWN' | null;
}

export interface WatermarkLinesInput {
  capturedDate: Date;
  geo: Pick<GeoLocationResult, 'latitude' | 'longitude' | 'accuracy'>;
  boothName?: string;
  locationName?: string;
  supervisorName?: string;
  unknownGpsLabel?: string;
}

export function buildWatermarkLines({
  capturedDate,
  geo,
  boothName,
  locationName,
  supervisorName,
  unknownGpsLabel = 'Unavailable',
}: WatermarkLinesInput): string[] {
  const timeFormatted = capturedDate.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const lines: string[] = [`🕒 ${timeFormatted} (GMT+7)`];

  if (geo.latitude !== null && geo.longitude !== null) {
    const accText = geo.accuracy ? ` (±${geo.accuracy}m)` : '';
    lines.push(`📍 GPS: ${geo.latitude.toFixed(6)}, ${geo.longitude.toFixed(6)}${accText}`);
  } else {
    lines.push(`📍 GPS: ${unknownGpsLabel}`);
  }

  const locationText = [boothName?.trim(), locationName?.trim()].filter(Boolean).join(' • ');
  if (locationText) {
    lines.push(`🏢 ${locationText}`);
  }

  const trimmedSupervisor = supervisorName?.trim();
  if (trimmedSupervisor) {
    lines.push(`👤 ${trimmedSupervisor}`);
  }

  return lines;
}

const getBrowserLocation = (): Promise<GeoLocationResult> => {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      resolve({ latitude: null, longitude: null, accuracy: null, errorCode: 'NOT_SUPPORTED' });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
          errorCode: null,
        });
      },
      (err) => {
        let code: GeoLocationResult['errorCode'] = 'UNKNOWN';
        if (err.code === 1) code = 'PERMISSION_DENIED';
        else if (err.code === 2) code = 'POSITION_UNAVAILABLE';
        else if (err.code === 3) code = 'TIMEOUT';
        resolve({ latitude: null, longitude: null, accuracy: null, errorCode: code });
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  });
};

export function CameraUploader({
  photos,
  onPhotosChange,
  maxPhotos = 5,
  boothName,
  locationName,
  supervisorName,
}: CameraUploaderProps) {
  const t = useTranslations('operations.camera');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const cachedGeoRef = useRef<GeoLocationResult | null>(null);

  // Gating check: Bắt buộc định vị GPS trước khi mở máy ảnh/hộp thoại chọn tệp
  const handleInitiateCapture = async () => {
    setGpsError(null);
    setIsLocating(true);
    const geo = await getBrowserLocation();
    setIsLocating(false);

    if (geo.latitude === null || geo.longitude === null) {
      let msg = t('gpsRequiredDesc');
      if (geo.errorCode === 'PERMISSION_DENIED') {
        msg = t('gpsDenied');
      } else if (geo.errorCode === 'POSITION_UNAVAILABLE') {
        msg = t('gpsUnavailable');
      } else if (geo.errorCode === 'TIMEOUT') {
        msg = t('gpsTimeout');
      }
      setGpsError(msg);
      return;
    }

    cachedGeoRef.current = geo;
    fileInputRef.current?.click();
  };

  // Compress image and burn watermarked metadata (Time + GPS + Booth) directly on Canvas
  const compressAndWatermarkImage = (
    file: File,
    geo: GeoLocationResult,
    capturedDate: Date
  ): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const maxDim = 1600;

          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(event.target?.result as string);
            return;
          }

          // 1. Draw original compressed image
          ctx.drawImage(img, 0, 0, width, height);

          // 2. Draw semi-transparent watermark banner at the bottom
          const lines = buildWatermarkLines({
            capturedDate,
            geo,
            boothName,
            locationName,
            supervisorName,
            unknownGpsLabel: t('gpsUnknownWatermark'),
          });
          const lineCount = lines.length;
          const fontSize = Math.max(13, Math.min(22, Math.round(height * 0.022)));
          const lineHeight = Math.round(fontSize * 1.4);
          const padY = Math.max(12, Math.round(fontSize * 0.7));
          const barHeight = Math.max(76, padY * 2 + lineCount * lineHeight);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)'; // Slate-900 with opacity
          ctx.fillRect(0, height - barHeight, width, barHeight);

          // 3. Render watermark text
          const padX = Math.max(16, Math.round(width * 0.025));
          const maxTextWidth = Math.max(100, width - padX * 2);
          let currentY = height - barHeight + padY + fontSize;

          ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;

          for (const line of lines) {
            if (line.startsWith('🕒')) {
              ctx.fillStyle = '#FFFFFF';
            } else if (line.startsWith('📍')) {
              ctx.fillStyle = geo.latitude !== null && geo.longitude !== null ? '#34D399' : '#F87171';
            } else if (line.startsWith('🏢')) {
              ctx.fillStyle = '#E2E8F0';
            } else {
              ctx.fillStyle = '#FDE68A';
            }
            ctx.fillText(line, padX, currentY, maxTextWidth);
            currentY += lineHeight;
          }

          // 4. Export as compressed JPEG
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
          resolve(compressedDataUrl);
        };
        img.onerror = reject;
        img.src = event.target?.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsCompressing(true);
    setGpsError(null);

    // Sử dụng GPS đã xác thực hoặc lấy lại nếu chưa có
    let geo = cachedGeoRef.current;
    if (!geo || geo.latitude === null || geo.longitude === null) {
      geo = await getBrowserLocation();
    }

    if (geo.latitude === null || geo.longitude === null) {
      setGpsError(t('gpsMissingPhotosError'));
      setIsCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const newPhotos: CapturedPhoto[] = [];

    for (let i = 0; i < files.length; i++) {
      if (photos.length + newPhotos.length >= maxPhotos) break;
      const file = files[i];
      const captureTime = new Date();
      try {
        const compressedUrl = await compressAndWatermarkImage(file, geo, captureTime);
        newPhotos.push({
          id: `photo-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          dataUrl: compressedUrl,
          fileSizeBytes: Math.round((compressedUrl.length * 3) / 4),
          latitude: geo.latitude,
          longitude: geo.longitude,
          locationAccuracy: geo.accuracy,
          capturedAt: captureTime.toISOString(),
        });
      } catch (err) {
        console.error(t('compressError'), err);
      }
    }

    onPhotosChange([...photos, ...newPhotos]);
    setIsCompressing(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemovePhoto = (id: string) => {
    onPhotosChange(photos.filter((p) => p.id !== id));
  };

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        capture="environment"
        onChange={handleFilesSelected}
        className="hidden"
      />

      {/* Banner cảnh báo GPS nếu bị chặn hoặc chưa bật */}
      {gpsError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-rose-900">{t('gpsRequiredTitle')}</p>
              <p className="text-xs leading-relaxed text-rose-700">{gpsError}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleInitiateCapture}
            disabled={isLocating}
            className="h-8 text-xs border-rose-200 text-rose-800 hover:bg-rose-100 shrink-0 self-end sm:self-auto"
          >
            {isLocating ? (
              <Loader2 className="h-3 w-3 animate-spin mr-1" />
            ) : (
              <RefreshCw className="h-3 w-3 mr-1" />
            )}
            {t('retryGps')}
          </Button>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-2">
        <Button
          type="button"
          onClick={handleInitiateCapture}
          disabled={isLocating || isCompressing || photos.length >= maxPhotos}
          className="flex-1 bg-[var(--cust-brand-tile,#e2f051)] hover:bg-[#d5e342] text-[var(--cust-brand-ink,#18181b)] gap-2 h-11 text-sm font-semibold shadow-2xs"
        >
          {isLocating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('gpsAcquiring')}
            </>
          ) : isCompressing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('optimizing')}
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" />
              {t('captureButton', { count: photos.length, max: maxPhotos })}
            </>
          )}
        </Button>
      </div>

      {/* Preview Grid */}
      {photos.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-2">
          {photos.map((photo, index) => (
            <div
              key={photo.id}
              className="relative aspect-square rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-hidden bg-[var(--cust-surface-2,#f1f1f3)] group"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.dataUrl}
                alt={t('photoAlt', { index: index + 1 })}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1 left-1 bg-black/80 text-white text-[10px] px-1.5 py-0.5 rounded-md font-medium">
                #{index + 1}
              </span>

              {photo.latitude !== undefined && photo.latitude !== null && (
                <span className="absolute bottom-1 right-1 bg-emerald-700/95 text-white text-[9px] px-1.5 py-0.5 rounded-md font-semibold flex items-center gap-0.5">
                  <MapPin className="h-2.5 w-2.5" />
                  {t('gpsBadge')}
                </span>
              )}

              <button
                type="button"
                onClick={() => handleRemovePhoto(photo.id)}
                className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
