import path from 'node:path';
import { getCurrentUserSession, type CurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { getEffectiveUserPlanTierUseCase } from '@/application/use-cases/subscriptions/plan-entitlement';
import {
  MAX_AI_BRIEF_FILE_BYTES,
  MAX_AI_BRIEF_TEXT_CHARS,
  type AiBriefDraft,
} from '@/application/validation/ai-brief-schema';
import { PlanFeature, hasPlanFeature } from '@/domain/entities';
import { SubscriptionPlanTier } from '@/domain/enums';
import { ValidationError } from '@/domain/errors';
import { defaultLocale, isValidLocale, type Locale } from '@/i18n/config';
import { extractTextFromDocxBuffer } from '@/infrastructure/ai/docx-text-extractor';
import {
  AiConfigurationError,
  AiParseResponseError,
  AiRateLimitError,
  AiUnrecognizableBriefError,
  parseBriefWithGemini,
  type ParseBriefInput,
} from '@/infrastructure/ai/gemini-brief-parser';

export interface ParseBriefRouteDeps {
  getSession: () => Promise<CurrentUserSession | null>;
  getEffectivePlanTier: (userId: string) => Promise<SubscriptionPlanTier>;
  extractDocxText: (buffer: Buffer) => Promise<string>;
  parseBrief: (input: ParseBriefInput) => Promise<AiBriefDraft>;
}

const MIN_BRIEF_TEXT_CHARS = 10;
const MAX_EXTRACTED_TEXT_CHARS = MAX_AI_BRIEF_TEXT_CHARS * 2;

type FileKind = 'pdf' | 'docx' | 'text' | 'image';

interface AllowedFileSpec {
  kind: FileKind;
  canonicalMime: string;
  allowedMimes: ReadonlySet<string>;
}

const ALLOWED_FILE_EXTENSIONS: Record<string, AllowedFileSpec> = {
  '.pdf': {
    kind: 'pdf',
    canonicalMime: 'application/pdf',
    allowedMimes: new Set(['application/pdf']),
  },
  '.docx': {
    kind: 'docx',
    canonicalMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    allowedMimes: new Set([
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ]),
  },
  '.txt': {
    kind: 'text',
    canonicalMime: 'text/plain',
    allowedMimes: new Set(['text/plain']),
  },
  '.md': {
    kind: 'text',
    canonicalMime: 'text/markdown',
    allowedMimes: new Set(['text/markdown', 'text/plain']),
  },
  '.jpg': {
    kind: 'image',
    canonicalMime: 'image/jpeg',
    allowedMimes: new Set(['image/jpeg', 'image/jpg']),
  },
  '.jpeg': {
    kind: 'image',
    canonicalMime: 'image/jpeg',
    allowedMimes: new Set(['image/jpeg', 'image/jpg']),
  },
  '.png': {
    kind: 'image',
    canonicalMime: 'image/png',
    allowedMimes: new Set(['image/png']),
  },
  '.webp': {
    kind: 'image',
    canonicalMime: 'image/webp',
    allowedMimes: new Set(['image/webp']),
  },
};

type RouteMessageKey =
  | 'unauthorized'
  | 'adminForbidden'
  | 'planRequired'
  | 'invalidMultipart'
  | 'inputRequired'
  | 'textTooLong'
  | 'fileTooLarge'
  | 'emptyFile'
  | 'unsupportedFileType'
  | 'invalidFileSignature'
  | 'invalidTextEncoding'
  | 'unrecognizableBrief'
  | 'rateLimited'
  | 'parseFailed'
  | 'notConfigured'
  | 'internalError';

const ROUTE_MESSAGES: Record<Locale, Record<RouteMessageKey, string>> = {
  vi: {
    unauthorized: 'Vui lòng đăng nhập để sử dụng tính năng AI.',
    adminForbidden: 'Tài khoản Quản trị viên hệ thống không được phép tạo chiến dịch.',
    planRequired: 'Tính năng Tạo nhanh chiến dịch từ Brief (AI) chỉ khả dụng cho gói Pro.',
    invalidMultipart: 'Định dạng dữ liệu tải lên không hợp lệ.',
    inputRequired: 'Vui lòng nhập nội dung brief (tối thiểu 10 ký tự) hoặc đính kèm tệp hợp lệ.',
    textTooLong: 'Nội dung brief vượt quá giới hạn ký tự cho phép.',
    fileTooLarge: 'Dung lượng tệp vượt quá giới hạn tối đa 4 MB.',
    emptyFile: 'Tệp tải lên bị rỗng.',
    unsupportedFileType: 'Định dạng tệp không được hỗ trợ. Chỉ chấp nhận PDF, DOCX, TXT, MD, JPG, PNG, WEBP.',
    invalidFileSignature: 'Nội dung tệp không khớp với định dạng khai báo hoặc tệp đã bị hỏng.',
    invalidTextEncoding: 'Tệp văn bản phải là UTF-8 hợp lệ và không chứa dữ liệu nhị phân.',
    unrecognizableBrief: 'Nội dung chưa đủ thông tin hoặc không giống mô tả brief sự kiện. Vui lòng bổ sung chi tiết.',
    rateLimited: 'Hệ thống AI đang tạm thời quá tải lượt gọi. Vui lòng thử lại sau ít phút hoặc tạo thủ công.',
    parseFailed: 'Không thể phân tích cấu trúc từ brief này lúc này. Vui lòng thử lại.',
    notConfigured: 'Tính năng AI chưa được cấu hình khóa dịch vụ trên máy chủ.',
    internalError: 'Đã xảy ra lỗi hệ thống khi xử lý brief.',
  },
  en: {
    unauthorized: 'Please sign in to use the AI brief builder.',
    adminForbidden: 'System Admin accounts are not allowed to create campaigns.',
    planRequired: 'AI Brief-to-Campaign Builder requires an active Pro plan.',
    invalidMultipart: 'Invalid multipart form payload.',
    inputRequired: 'Please enter at least 10 characters of brief text or upload a valid file.',
    textTooLong: 'Brief text exceeds the maximum allowed character length.',
    fileTooLarge: 'Uploaded file exceeds the 4 MB maximum size limit.',
    emptyFile: 'The uploaded file is empty.',
    unsupportedFileType: 'Unsupported file type. Allowed formats: PDF, DOCX, TXT, MD, JPG, PNG, WEBP.',
    invalidFileSignature: 'File contents do not match the declared format or the file is corrupted.',
    invalidTextEncoding: 'Text brief files must be valid non-binary UTF-8 text.',
    unrecognizableBrief: 'The provided input does not appear to be an event campaign brief. Please add more detail.',
    rateLimited: 'AI service rate limit reached temporarily. Please wait a moment and retry or switch to manual setup.',
    parseFailed: 'Unable to parse structured campaign fields from this brief right now. Please try again.',
    notConfigured: 'AI brief parsing is not configured on the server yet.',
    internalError: 'An internal error occurred while processing the brief.',
  },
};

function msg(locale: Locale, key: RouteMessageKey): string {
  return ROUTE_MESSAGES[locale][key];
}

function jsonError(status: number, errorCode: string, error: string): Response {
  return Response.json({ success: false, errorCode, error }, { status });
}

function resolveLocaleFromRequest(request: Request, formLocale?: FormDataEntryValue | null): Locale {
  if (typeof formLocale === 'string' && isValidLocale(formLocale)) {
    return formLocale;
  }

  const cookieHeader = request.headers.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const [rawName, ...rest] = part.trim().split('=');
    if (rawName === 'NEXT_LOCALE') {
      try {
        const val = decodeURIComponent(rest.join('=').trim());
        if (isValidLocale(val)) {
          return val;
        }
      } catch {
        // Ignore malformed cookie percent-encoding
      }
    }
  }

  return defaultLocale;
}

function isUploadedFileEntry(entry: FormDataEntryValue | null): entry is File {
  if (!entry || typeof entry === 'string') {
    return false;
  }
  return typeof entry.arrayBuffer === 'function' && typeof entry.size === 'number';
}

function hasValidMagicSignature(ext: string, buffer: Buffer): boolean {
  switch (ext) {
    case '.pdf':
      return (
        buffer.length >= 5 &&
        buffer[0] === 0x25 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x44 &&
        buffer[3] === 0x46 &&
        buffer[4] === 0x2d
      );
    case '.docx':
      return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
    case '.jpg':
    case '.jpeg':
      return (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );
    case '.png':
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      );
    case '.webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case '.txt':
    case '.md':
      return true;
    default:
      return false;
  }
}

function decodeValidUtf8Text(buffer: Buffer): string | null {
  if (buffer.includes(0)) {
    return null;
  }
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(buffer).trim();
    return decoded || null;
  } catch {
    return null;
  }
}

/**
 * Dependency-injected handler for `POST /api/ai/parse-brief`.
 */
export async function handleParseBriefPostWithDeps(
  request: Request,
  deps: ParseBriefRouteDeps
): Promise<Response> {
  let locale: Locale = resolveLocaleFromRequest(request);

  try {
    const session = await deps.getSession();
    if (!session?.user) {
      return jsonError(401, 'ERR_UNAUTHORIZED', msg(locale, 'unauthorized'));
    }

    if (session.user.isSystemAdmin) {
      return jsonError(403, 'ERR_FORBIDDEN', msg(locale, 'adminForbidden'));
    }

    const effectiveTier = await deps.getEffectivePlanTier(session.user.id);
    if (!hasPlanFeature(effectiveTier, PlanFeature.AI_CAMPAIGN_BUILDER)) {
      return jsonError(403, 'ERR_PLAN_UPGRADE_REQUIRED', msg(locale, 'planRequired'));
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonError(400, 'ERR_INVALID_INPUT', msg(locale, 'invalidMultipart'));
    }

    locale = resolveLocaleFromRequest(request, formData.get('locale'));
    const rawBriefText = formData.get('briefText');
    const briefText = typeof rawBriefText === 'string' ? rawBriefText.trim() : '';

    if (briefText.length > MAX_AI_BRIEF_TEXT_CHARS) {
      return jsonError(400, 'ERR_BRIEF_TEXT_TOO_LONG', msg(locale, 'textTooLong'));
    }

    const rawFileEntry = formData.get('briefFile');
    const uploadedFile = isUploadedFileEntry(rawFileEntry) ? rawFileEntry : null;
    const hasNamedFile =
      uploadedFile !== null && (uploadedFile.name.length > 0 || uploadedFile.size > 0);

    if (!hasNamedFile && briefText.length < MIN_BRIEF_TEXT_CHARS) {
      return jsonError(400, 'ERR_BRIEF_INPUT_REQUIRED', msg(locale, 'inputRequired'));
    }

    let parserInput: ParseBriefInput = {
      text: briefText || undefined,
      locale,
    };

    if (hasNamedFile && uploadedFile) {
      if (uploadedFile.size > MAX_AI_BRIEF_FILE_BYTES) {
        return jsonError(413, 'ERR_FILE_TOO_LARGE', msg(locale, 'fileTooLarge'));
      }

      if (uploadedFile.size === 0) {
        return jsonError(400, 'ERR_EMPTY_FILE', msg(locale, 'emptyFile'));
      }

      const ext = path.extname(uploadedFile.name || '').toLowerCase();
      const spec = ALLOWED_FILE_EXTENSIONS[ext];
      if (!spec) {
        return jsonError(400, 'ERR_UNSUPPORTED_FILE_TYPE', msg(locale, 'unsupportedFileType'));
      }

      const declaredMime = (uploadedFile.type || '').trim().toLowerCase();
      if (
        declaredMime &&
        declaredMime !== 'application/octet-stream' &&
        !spec.allowedMimes.has(declaredMime)
      ) {
        return jsonError(400, 'ERR_UNSUPPORTED_FILE_TYPE', msg(locale, 'unsupportedFileType'));
      }

      const buffer = Buffer.from(await uploadedFile.arrayBuffer());
      if (buffer.length > MAX_AI_BRIEF_FILE_BYTES) {
        return jsonError(413, 'ERR_FILE_TOO_LARGE', msg(locale, 'fileTooLarge'));
      }

      if (buffer.length === 0) {
        return jsonError(400, 'ERR_EMPTY_FILE', msg(locale, 'emptyFile'));
      }

      if (!hasValidMagicSignature(ext, buffer)) {
        return jsonError(400, 'ERR_INVALID_FILE_SIGNATURE', msg(locale, 'invalidFileSignature'));
      }

      if (spec.kind === 'docx') {
        let extractedDocxText: string;
        try {
          extractedDocxText = await deps.extractDocxText(buffer);
        } catch (err: unknown) {
          if (err instanceof ValidationError) {
            return jsonError(400, 'ERR_INVALID_INPUT', msg(locale, 'invalidFileSignature'));
          }
          throw err;
        }

        const combinedText = [briefText, extractedDocxText].filter(Boolean).join('\n\n');
        if (combinedText.length > MAX_EXTRACTED_TEXT_CHARS) {
          return jsonError(400, 'ERR_BRIEF_TEXT_TOO_LONG', msg(locale, 'textTooLong'));
        }

        parserInput = {
          text: combinedText,
          locale,
        };
      } else if (spec.kind === 'text') {
        const decodedText = decodeValidUtf8Text(buffer);
        if (!decodedText) {
          return jsonError(400, 'ERR_INVALID_TEXT_ENCODING', msg(locale, 'invalidTextEncoding'));
        }

        const combinedText = [briefText, decodedText].filter(Boolean).join('\n\n');
        if (combinedText.length > MAX_EXTRACTED_TEXT_CHARS) {
          return jsonError(400, 'ERR_BRIEF_TEXT_TOO_LONG', msg(locale, 'textTooLong'));
        }

        parserInput = {
          text: combinedText,
          locale,
        };
      } else {
        parserInput = {
          text: briefText || undefined,
          inlineFile: {
            mimeType: spec.canonicalMime,
            base64: buffer.toString('base64'),
          },
          locale,
        };
      }
    }

    const draft = await deps.parseBrief(parserInput);
    return Response.json({ success: true, data: draft }, { status: 200 });
  } catch (err: unknown) {
    if (err instanceof ValidationError) {
      return jsonError(400, 'ERR_INVALID_INPUT', msg(locale, 'inputRequired'));
    }
    if (err instanceof AiUnrecognizableBriefError) {
      return jsonError(422, err.errorCode, msg(locale, 'unrecognizableBrief'));
    }
    if (err instanceof AiRateLimitError) {
      return jsonError(429, err.errorCode, msg(locale, 'rateLimited'));
    }
    if (err instanceof AiParseResponseError) {
      return jsonError(502, err.errorCode, msg(locale, 'parseFailed'));
    }
    if (err instanceof AiConfigurationError) {
      return jsonError(503, err.errorCode, msg(locale, 'notConfigured'));
    }

    return jsonError(500, 'ERR_INTERNAL', msg(locale, 'internalError'));
  }
}

export async function POST(request: Request): Promise<Response> {
  return handleParseBriefPostWithDeps(request, {
    getSession: getCurrentUserSession,
    getEffectivePlanTier: getEffectiveUserPlanTierUseCase,
    extractDocxText: extractTextFromDocxBuffer,
    parseBrief: parseBriefWithGemini,
  });
}
