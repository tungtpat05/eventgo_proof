import { z } from 'zod';
import { ChecklistCategory } from '@/domain/enums';

export const MAX_AI_BRIEF_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_AI_BRIEF_TEXT_CHARS = 30000;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const emailValidator = z.string().email();

/**
 * Validates that a string is a real YYYY-MM-DD calendar date.
 */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

const aiBriefCampaignPreviewSchema = z.object({
  title: z.string().default(''),
  brandName: z.string().default(''),
  description: z.string().default(''),
  companyName: z.string().default(''),
  companyTaxCode: z.string().default(''),
  companyAddress: z.string().default(''),
  companyContactName: z.string().default(''),
  companyContactEmail: z.string().default(''),
  companyContactPhone: z.string().default(''),
  startDate: z.string().default(''),
  endDate: z.string().default(''),
});

const aiBriefBoothGeminiSchema = z.object({
  name: z.string().default(''),
  code: z.string().default(''),
  description: z.string().default(''),
});

const aiBriefLocationGeminiSchema = z.object({
  name: z.string().default(''),
  address: z.string().default(''),
  city: z.string().default(''),
  booths: z.array(aiBriefBoothGeminiSchema).default([]),
});

const aiBriefChecklistItemGeminiSchema = z.object({
  title: z.string().default(''),
  description: z.string().default(''),
  category: z.nativeEnum(ChecklistCategory),
  isRequired: z.boolean().default(true),
});

/**
 * Structured output schema returned by Gemini before client temporary IDs are hydrated.
 */
export const aiBriefGeminiSchema = z.object({
  isRecognizableBrief: z.boolean().default(true),
  campaign: aiBriefCampaignPreviewSchema,
  locations: z.array(aiBriefLocationGeminiSchema).default([]),
  checklistItems: z.array(aiBriefChecklistItemGeminiSchema).default([]),
  assumptions: z.array(z.string()).default([]),
  missingInfoHints: z.array(z.string()).default([]),
});

export type AiBriefGeminiInput = z.input<typeof aiBriefGeminiSchema>;
export type AiBriefGeminiOutput = z.infer<typeof aiBriefGeminiSchema>;

export const aiBriefBoothDraftSchema = aiBriefBoothGeminiSchema.extend({
  tempId: z.string().min(1),
});

export const aiBriefLocationDraftSchema = z.object({
  tempId: z.string().min(1),
  name: z.string().default(''),
  address: z.string().default(''),
  city: z.string().default(''),
  booths: z.array(aiBriefBoothDraftSchema).default([]),
});

export const aiBriefChecklistItemDraftSchema = aiBriefChecklistItemGeminiSchema.extend({
  tempId: z.string().min(1),
});

/**
 * Editable preview state schema hydrated for client UI rendering and inline completion.
 */
export const aiBriefDraftSchema = z.object({
  campaign: aiBriefCampaignPreviewSchema,
  locations: z.array(aiBriefLocationDraftSchema),
  checklistItems: z.array(aiBriefChecklistItemDraftSchema),
  assumptions: z.array(z.string()),
  missingInfoHints: z.array(z.string()),
});

export type AiBriefDraft = z.infer<typeof aiBriefDraftSchema>;
export type AiBriefLocationDraft = z.infer<typeof aiBriefLocationDraftSchema>;
export type AiBriefBoothDraft = z.infer<typeof aiBriefBoothDraftSchema>;
export type AiBriefChecklistItemDraft = z.infer<typeof aiBriefChecklistItemDraftSchema>;

function defaultGenerateId(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * Assigns stable client temporary IDs to Gemini output and strips recognition metadata.
 */
export function hydrateAiBriefDraft(
  raw: AiBriefGeminiInput,
  generateId: () => string = defaultGenerateId
): AiBriefDraft {
  const normalized = aiBriefGeminiSchema.parse(raw);

  return aiBriefDraftSchema.parse({
    campaign: normalized.campaign,
    locations: normalized.locations.map((loc) => ({
      tempId: generateId(),
      name: loc.name,
      address: loc.address,
      city: loc.city,
      booths: loc.booths.map((booth) => ({
        tempId: generateId(),
        name: booth.name,
        code: booth.code,
        description: booth.description,
      })),
    })),
    checklistItems: normalized.checklistItems.map((item) => ({
      tempId: generateId(),
      title: item.title,
      description: item.description,
      category: item.category,
      isRequired: item.isRequired,
    })),
    assumptions: normalized.assumptions,
    missingInfoHints: normalized.missingInfoHints,
  });
}

/**
 * Strict persistence gate enforced before writing a DRAFT campaign skeleton to Postgres.
 */
export const aiDraftSubmitSchema = z.object({
  campaign: z
    .object({
      title: z
        .string()
        .trim()
        .min(3, 'Campaign title must be at least 3 characters')
        .max(255, 'Campaign title must be at most 255 characters'),
      brandName: z
        .string()
        .trim()
        .min(2, 'Brand name must be at least 2 characters')
        .max(255, 'Brand name must be at most 255 characters'),
      description: z.string().trim().default(''),
      companyName: z
        .string()
        .trim()
        .min(2, 'Company name must be at least 2 characters')
        .max(255, 'Company name must be at most 255 characters'),
      companyTaxCode: z
        .string()
        .trim()
        .max(100, 'Company tax code must be at most 100 characters')
        .default(''),
      companyAddress: z.string().trim().default(''),
      companyContactName: z
        .string()
        .trim()
        .max(255, 'Contact name must be at most 255 characters')
        .default(''),
      companyContactEmail: z
        .string()
        .trim()
        .max(255, 'Contact email must be at most 255 characters')
        .refine((val) => val === '' || emailValidator.safeParse(val).success, {
          message: 'Invalid contact email format',
        })
        .default(''),
      companyContactPhone: z
        .string()
        .trim()
        .max(50, 'Contact phone must be at most 50 characters')
        .default(''),
      startDate: z.string().trim().refine(isValidIsoDate, {
        message: 'Start date must be a valid YYYY-MM-DD date',
      }),
      endDate: z.string().trim().refine(isValidIsoDate, {
        message: 'End date must be a valid YYYY-MM-DD date',
      }),
    })
    .refine((data) => data.endDate >= data.startDate, {
      message: 'End date must be on or after start date',
      path: ['endDate'],
    }),
  locations: z
    .array(
      z.object({
        tempId: z.string().optional(),
        name: z
          .string()
          .trim()
          .min(1, 'Location name is required')
          .max(255, 'Location name must be at most 255 characters'),
        address: z.string().trim().min(1, 'Location address is required'),
        city: z
          .string()
          .trim()
          .min(1, 'Location city is required')
          .max(100, 'Location city must be at most 100 characters'),
        booths: z
          .array(
            z.object({
              tempId: z.string().optional(),
              name: z
                .string()
                .trim()
                .min(1, 'Booth name is required')
                .max(255, 'Booth name must be at most 255 characters'),
              code: z
                .string()
                .trim()
                .max(100, 'Booth code must be at most 100 characters')
                .default(''),
              description: z.string().trim().default(''),
            })
          )
          .min(1, 'Each location must contain at least one booth'),
      })
    )
    .min(1, 'At least one location is required'),
  checklistItems: z
    .array(
      z.object({
        tempId: z.string().optional(),
        title: z
          .string()
          .trim()
          .min(1, 'Checklist item title is required')
          .max(255, 'Checklist item title must be at most 255 characters'),
        description: z.string().trim().default(''),
        category: z.nativeEnum(ChecklistCategory),
        isRequired: z.boolean().default(true),
      })
    )
    .min(1, 'At least one checklist item is required'),
});

export type AiDraftSubmitInput = z.infer<typeof aiDraftSubmitSchema>;
