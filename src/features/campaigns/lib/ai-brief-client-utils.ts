import {
  MAX_AI_BRIEF_FILE_BYTES,
  MAX_AI_BRIEF_TEXT_CHARS,
  aiDraftSubmitSchema,
  isValidIsoDate,
  type AiBriefBoothDraft,
  type AiBriefChecklistItemDraft,
  type AiBriefDraft,
  type AiBriefLocationDraft,
  type AiDraftSubmitInput,
} from '@/application/validation/ai-brief-schema';
import { ChecklistCategory } from '@/domain/enums';
import { z } from 'zod';

export const IMAGE_COMPRESS_THRESHOLD_BYTES = Math.round(2.5 * 1024 * 1024);
export const IMAGE_COMPRESS_TARGET_BYTES = Math.round(3.5 * 1024 * 1024);

export const ACCEPTED_AI_BRIEF_FILE_INPUT =
  '.pdf,.docx,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,image/jpeg,image/png,image/webp';

const DOCUMENT_EXTENSIONS = new Set(['.pdf', '.docx', '.txt', '.md']);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const emailCheckSchema = z.string().email();

export type BriefFileErrorKey =
  | 'errFileEmpty'
  | 'errUnsupportedFile'
  | 'errFileTooLarge'
  | 'errImageCompressFailed';

export type BriefFilePreflightResult =
  | {
      ok: true;
      kind: 'image' | 'document';
      needsCompression: boolean;
    }
  | {
      ok: false;
      errorKey: 'errFileEmpty' | 'errUnsupportedFile' | 'errFileTooLarge';
    };

export type PreparedBriefFileResult =
  | {
      ok: true;
      file: File;
      wasCompressed: boolean;
      originalSizeBytes: number;
      finalSizeBytes: number;
    }
  | {
      ok: false;
      errorKey: BriefFileErrorKey;
    };

export interface SampleScenarioMeta {
  id: 'supermarket' | 'mall' | 'roadshow';
}

export const AI_BRIEF_SAMPLE_SCENARIOS: readonly SampleScenarioMeta[] = [
  { id: 'supermarket' },
  { id: 'mall' },
  { id: 'roadshow' },
] as const;

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx < 0) return '';
  return fileName.slice(idx).toLowerCase();
}

export function buildCompressedImageFilename(originalName: string): string {
  const trimmed = originalName.trim();
  if (!trimmed) return 'brief-image.jpg';
  const dotIdx = trimmed.lastIndexOf('.');
  const base = dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed;
  return `${base}.jpg`;
}

export function validateRawBriefFilePreflight(file: {
  name: string;
  type?: string;
  size: number;
}): BriefFilePreflightResult {
  if (file.size <= 0) {
    return { ok: false, errorKey: 'errFileEmpty' };
  }

  const ext = getFileExtension(file.name || '');
  if (IMAGE_EXTENSIONS.has(ext)) {
    return {
      ok: true,
      kind: 'image',
      needsCompression: file.size > IMAGE_COMPRESS_THRESHOLD_BYTES,
    };
  }

  if (DOCUMENT_EXTENSIONS.has(ext)) {
    if (file.size > MAX_AI_BRIEF_FILE_BYTES) {
      return { ok: false, errorKey: 'errFileTooLarge' };
    }
    return {
      ok: true,
      kind: 'document',
      needsCompression: false,
    };
  }

  return { ok: false, errorKey: 'errUnsupportedFile' };
}

function loadImageElementFromFile(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export interface CompressImageResult {
  file: File;
  compressed: boolean;
}

export interface CompressImageDeps {
  loadImage?: (file: File) => Promise<{ img: HTMLImageElement; cleanup: () => void }>;
  createCanvas?: () => HTMLCanvasElement;
}

export type BriefImageCompressFn = (
  file: File
) => Promise<File | CompressImageResult>;

/**
 * Compresses large images (> 2.5 MB) client-side via HTML5 Canvas to stay cleanly
 * under the 4 MB server ceiling (targeting <= 3.5 MB) and outputs valid JPEG bytes.
 */
export async function compressImageFileForBrief(
  file: File,
  options?: {
    thresholdBytes?: number;
    targetBytes?: number;
    maxBytes?: number;
  },
  deps?: CompressImageDeps
): Promise<CompressImageResult> {
  const thresholdBytes = options?.thresholdBytes ?? IMAGE_COMPRESS_THRESHOLD_BYTES;
  const targetBytes = options?.targetBytes ?? IMAGE_COMPRESS_TARGET_BYTES;
  const maxBytes = options?.maxBytes ?? MAX_AI_BRIEF_FILE_BYTES;

  if (file.size <= thresholdBytes) {
    return { file, compressed: false };
  }

  const loadImage = deps?.loadImage ?? loadImageElementFromFile;
  const createCanvas = deps?.createCanvas ?? (() => document.createElement('canvas'));
  const { img, cleanup } = await loadImage(file);

  try {
    const canvas = createCanvas();
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('CANVAS_COMPRESS_FAILED');
    }

    const maxDimensions = [2000, 1600, 1280, 960];
    const qualities = [0.86, 0.76, 0.65, 0.52];
    let bestBlob: Blob | null = null;

    for (const maxDim of maxDimensions) {
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;

      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.max(1, Math.round((height * maxDim) / width));
          width = maxDim;
        } else {
          width = Math.max(1, Math.round((width * maxDim) / height));
          height = maxDim;
        }
      }

      canvas.width = width;
      canvas.height = height;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      for (const quality of qualities) {
        const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
        if (!blob) continue;

        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
        }

        if (blob.size <= targetBytes) {
          if (blob.size >= file.size && file.size <= maxBytes) {
            return { file, compressed: false };
          }
          return {
            file: new File([blob], buildCompressedImageFilename(file.name), {
              type: 'image/jpeg',
              lastModified: Date.now(),
            }),
            compressed: true,
          };
        }
      }
    }

    if (!bestBlob) {
      if (file.size <= maxBytes) {
        return { file, compressed: false };
      }
      throw new Error('CANVAS_COMPRESS_FAILED');
    }

    if (bestBlob.size >= file.size && file.size <= maxBytes) {
      return { file, compressed: false };
    }

    return {
      file: new File([bestBlob], buildCompressedImageFilename(file.name), {
        type: 'image/jpeg',
        lastModified: Date.now(),
      }),
      compressed: true,
    };
  } finally {
    cleanup();
  }
}

export async function prepareBriefFileForUpload(
  file: File,
  compressFn: BriefImageCompressFn = compressImageFileForBrief
): Promise<PreparedBriefFileResult> {
  const preflight = validateRawBriefFilePreflight(file);
  if (!preflight.ok) {
    return { ok: false, errorKey: preflight.errorKey };
  }

  if (preflight.kind === 'image' && preflight.needsCompression) {
    let rawResult: File | CompressImageResult;
    try {
      rawResult = await compressFn(file);
    } catch {
      return { ok: false, errorKey: 'errImageCompressFailed' };
    }

    const outputFile = rawResult instanceof File ? rawResult : rawResult.file;
    const wasCompressed = rawResult instanceof File ? outputFile !== file : rawResult.compressed;

    if (outputFile.size <= 0) {
      return { ok: false, errorKey: 'errImageCompressFailed' };
    }
    if (outputFile.size >= file.size && file.size <= MAX_AI_BRIEF_FILE_BYTES) {
      return {
        ok: true,
        file,
        wasCompressed: false,
        originalSizeBytes: file.size,
        finalSizeBytes: file.size,
      };
    }
    if (outputFile.size > MAX_AI_BRIEF_FILE_BYTES) {
      return { ok: false, errorKey: 'errFileTooLarge' };
    }

    return {
      ok: true,
      file: outputFile,
      wasCompressed,
      originalSizeBytes: file.size,
      finalSizeBytes: outputFile.size,
    };
  }

  return {
    ok: true,
    file,
    wasCompressed: false,
    originalSizeBytes: file.size,
    finalSizeBytes: file.size,
  };
}

export type DraftMissingSummaryCode =
  | 'campaignTitle'
  | 'campaignTitleMax'
  | 'brandName'
  | 'brandNameMax'
  | 'companyName'
  | 'companyNameMax'
  | 'companyTaxCode'
  | 'companyContactName'
  | 'companyContactPhone'
  | 'startDate'
  | 'endDate'
  | 'endBeforeStart'
  | 'contactEmail'
  | 'noLocations'
  | 'locationName'
  | 'locationNameMax'
  | 'locationAddress'
  | 'locationCity'
  | 'locationCityMax'
  | 'locationNoBooths'
  | 'boothName'
  | 'boothNameMax'
  | 'boothCode'
  | 'noChecklistItems'
  | 'checklistTitle'
  | 'checklistTitleMax';

export interface DraftFieldErrors {
  campaign: {
    title?: 'minLength' | 'maxLength';
    brandName?: 'minLength' | 'maxLength';
    companyName?: 'minLength' | 'maxLength';
    companyTaxCode?: 'maxLength';
    companyContactName?: 'maxLength';
    companyContactEmail?: 'invalidEmail';
    companyContactPhone?: 'maxLength';
    startDate?: 'invalidDate';
    endDate?: 'invalidDate' | 'endBeforeStart';
  };
  noLocations: boolean;
  noChecklistItems: boolean;
  locations: Record<
    string,
    {
      name?: 'required' | 'maxLength';
      address?: 'required';
      city?: 'required' | 'maxLength';
      noBooths?: boolean;
      booths: Record<string, { name?: 'required' | 'maxLength'; code?: 'maxLength' }>;
    }
  >;
  checklistItems: Record<string, { title?: 'required' | 'maxLength' }>;
}

export interface DraftValidationResult {
  isValid: boolean;
  hasMissingCompanyDetails: boolean;
  errors: DraftFieldErrors;
  missingSummaryCodes: DraftMissingSummaryCode[];
  zodResult: ReturnType<typeof aiDraftSubmitSchema.safeParse>;
}

export function validateDraftForSubmission(draft: AiBriefDraft): DraftValidationResult {
  const summarySet = new Set<DraftMissingSummaryCode>();
  const errors: DraftFieldErrors = {
    campaign: {},
    noLocations: false,
    noChecklistItems: false,
    locations: {},
    checklistItems: {},
  };

  const title = draft.campaign.title.trim();
  const brandName = draft.campaign.brandName.trim();
  const companyName = draft.campaign.companyName.trim();
  const companyTaxCode = draft.campaign.companyTaxCode.trim();
  const companyContactName = draft.campaign.companyContactName.trim();
  const companyContactPhone = draft.campaign.companyContactPhone.trim();
  const startDate = draft.campaign.startDate.trim();
  const endDate = draft.campaign.endDate.trim();
  const contactEmail = draft.campaign.companyContactEmail.trim();

  if (title.length < 3) {
    errors.campaign.title = 'minLength';
    summarySet.add('campaignTitle');
  } else if (title.length > 255) {
    errors.campaign.title = 'maxLength';
    summarySet.add('campaignTitleMax');
  }
  if (brandName.length < 2) {
    errors.campaign.brandName = 'minLength';
    summarySet.add('brandName');
  } else if (brandName.length > 255) {
    errors.campaign.brandName = 'maxLength';
    summarySet.add('brandNameMax');
  }
  if (companyName.length < 2) {
    errors.campaign.companyName = 'minLength';
    summarySet.add('companyName');
  } else if (companyName.length > 255) {
    errors.campaign.companyName = 'maxLength';
    summarySet.add('companyNameMax');
  }
  if (!isValidIsoDate(startDate)) {
    errors.campaign.startDate = 'invalidDate';
    summarySet.add('startDate');
  }
  if (!isValidIsoDate(endDate)) {
    errors.campaign.endDate = 'invalidDate';
    summarySet.add('endDate');
  } else if (isValidIsoDate(startDate) && endDate < startDate) {
    errors.campaign.endDate = 'endBeforeStart';
    summarySet.add('endBeforeStart');
  }

  let hasMissingCompanyDetails = false;
  if (companyTaxCode.length > 100) {
    errors.campaign.companyTaxCode = 'maxLength';
    summarySet.add('companyTaxCode');
    hasMissingCompanyDetails = true;
  }
  if (companyContactName.length > 255) {
    errors.campaign.companyContactName = 'maxLength';
    summarySet.add('companyContactName');
    hasMissingCompanyDetails = true;
  }
  if (
    contactEmail.length > 255 ||
    (contactEmail !== '' && !emailCheckSchema.safeParse(contactEmail).success)
  ) {
    errors.campaign.companyContactEmail = 'invalidEmail';
    summarySet.add('contactEmail');
    hasMissingCompanyDetails = true;
  }
  if (companyContactPhone.length > 50) {
    errors.campaign.companyContactPhone = 'maxLength';
    summarySet.add('companyContactPhone');
    hasMissingCompanyDetails = true;
  }

  if (draft.locations.length === 0) {
    errors.noLocations = true;
    summarySet.add('noLocations');
  } else {
    for (const loc of draft.locations) {
      const locErr: DraftFieldErrors['locations'][string] = { booths: {} };
      const locName = loc.name.trim();
      const locCity = loc.city.trim();

      if (locName.length < 1) {
        locErr.name = 'required';
        summarySet.add('locationName');
      } else if (locName.length > 255) {
        locErr.name = 'maxLength';
        summarySet.add('locationNameMax');
      }
      if (loc.address.trim().length < 1) {
        locErr.address = 'required';
        summarySet.add('locationAddress');
      }
      if (locCity.length < 1) {
        locErr.city = 'required';
        summarySet.add('locationCity');
      } else if (locCity.length > 100) {
        locErr.city = 'maxLength';
        summarySet.add('locationCityMax');
      }
      if (loc.booths.length === 0) {
        locErr.noBooths = true;
        summarySet.add('locationNoBooths');
      } else {
        for (const booth of loc.booths) {
          const boothErr: { name?: 'required' | 'maxLength'; code?: 'maxLength' } = {};
          const boothName = booth.name.trim();

          if (boothName.length < 1) {
            boothErr.name = 'required';
            summarySet.add('boothName');
          } else if (boothName.length > 255) {
            boothErr.name = 'maxLength';
            summarySet.add('boothNameMax');
          }
          if (booth.code.trim().length > 100) {
            boothErr.code = 'maxLength';
            summarySet.add('boothCode');
          }
          if (boothErr.name || boothErr.code) {
            locErr.booths[booth.tempId] = boothErr;
          }
        }
      }
      errors.locations[loc.tempId] = locErr;
    }
  }

  if (draft.checklistItems.length === 0) {
    errors.noChecklistItems = true;
    summarySet.add('noChecklistItems');
  } else {
    for (const item of draft.checklistItems) {
      const itemTitle = item.title.trim();
      if (itemTitle.length < 1) {
        errors.checklistItems[item.tempId] = { title: 'required' };
        summarySet.add('checklistTitle');
      } else if (itemTitle.length > 255) {
        errors.checklistItems[item.tempId] = { title: 'maxLength' };
        summarySet.add('checklistTitleMax');
      }
    }
  }

  const zodResult = aiDraftSubmitSchema.safeParse(draft);
  const missingSummaryCodes = Array.from(summarySet);
  const isValid = missingSummaryCodes.length === 0 && zodResult.success;

  return {
    isValid,
    hasMissingCompanyDetails,
    errors,
    missingSummaryCodes,
    zodResult,
  };
}

export interface AiBriefDraftSubmitResult {
  success: boolean;
  data?: { id?: string } | null;
  error?: string;
  errorCode?: string;
}

/**
 * Executes AI draft campaign creation and preserves `isSubmitting=true` on redirect
 * to prevent duplicate submissions while Next.js navigates to the wizard.
 */
export async function submitAiBriefDraft(params: {
  data: AiDraftSubmitInput;
  submitDraft: (data: AiDraftSubmitInput) => Promise<AiBriefDraftSubmitResult>;
  onSuccessRedirect: (campaignId: string) => void;
  setIsSubmitting: (value: boolean) => void;
  setSubmitError: (error: { message: string; requiresUpgrade: boolean } | null) => void;
  fallbackErrorMessage: string;
}): Promise<void> {
  params.setIsSubmitting(true);
  params.setSubmitError(null);

  try {
    const res = await params.submitDraft(params.data);
    if (res.success && res.data?.id) {
      params.onSuccessRedirect(res.data.id);
      return;
    }

    params.setSubmitError({
      message: res.error || params.fallbackErrorMessage,
      requiresUpgrade: res.errorCode === 'ERR_PLAN_UPGRADE_REQUIRED',
    });
    params.setIsSubmitting(false);
  } catch {
    params.setSubmitError({
      message: params.fallbackErrorMessage,
      requiresUpgrade: false,
    });
    params.setIsSubmitting(false);
  }
}

const COMPANY_HINT_PATTERN =
  /tax|mst|mã số thuế|contact|liên hệ|email|phone|điện thoại|invoice|hóa đơn|company address|địa chỉ công ty|pháp nhân/i;

export function shouldAutoExpandCompanyDetails(draft: AiBriefDraft): boolean {
  const c = draft.campaign;
  if (
    c.companyTaxCode.trim() ||
    c.companyAddress.trim() ||
    c.companyContactName.trim() ||
    c.companyContactEmail.trim() ||
    c.companyContactPhone.trim()
  ) {
    return true;
  }

  if (draft.missingInfoHints.some((hint) => COMPANY_HINT_PATTERN.test(hint))) {
    return true;
  }

  return false;
}

export function createClientTempId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyBoothDraft(): AiBriefBoothDraft {
  return {
    tempId: createClientTempId(),
    name: '',
    code: '',
    description: '',
  };
}

export function createEmptyLocationDraft(): AiBriefLocationDraft {
  return {
    tempId: createClientTempId(),
    name: '',
    address: '',
    city: '',
    booths: [createEmptyBoothDraft()],
  };
}

export function createEmptyChecklistItemDraft(): AiBriefChecklistItemDraft {
  return {
    tempId: createClientTempId(),
    title: '',
    description: '',
    category: ChecklistCategory.OTHER,
    isRequired: true,
  };
}

export function formatMegabytes(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(2);
}

export { MAX_AI_BRIEF_FILE_BYTES, MAX_AI_BRIEF_TEXT_CHARS };
