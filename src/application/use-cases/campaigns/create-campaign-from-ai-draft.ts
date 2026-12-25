import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import {
  assertPlanFeature,
  getEffectiveUserPlanTierUseCase,
} from '@/application/use-cases/subscriptions/plan-entitlement';
import {
  aiDraftSubmitSchema,
  type AiDraftSubmitInput,
} from '@/application/validation/ai-brief-schema';
import { env } from '@/config/env';
import { PlanFeature } from '@/domain/entities';
import {
  CampaignStatus,
  ChecklistCategory,
  SubscriptionPlanTier,
} from '@/domain/enums';
import { AuthenticationError, AuthorizationError } from '@/domain/errors';
import { BATCH_CHUNK_SIZE, chunkArray } from '@/infrastructure/supabase/pagination';
import {
  createAdminSupabaseClient,
  createServerSupabaseClient,
} from '@/infrastructure/supabase/server';

export interface AiDraftCampaignInsertInput {
  title: string;
  brandName: string;
  description: string;
  companyName: string;
  companyTaxCode: string;
  companyAddress: string;
  companyContactName: string;
  companyContactEmail: string;
  companyContactPhone: string;
  startDate: string;
  endDate: string;
  status: CampaignStatus;
}

export interface CreateCampaignFromAiDraftDeps {
  getCurrentSession: () => Promise<{
    user: { id: string; isSystemAdmin?: boolean };
  } | null>;
  getEffectiveUserPlanTier: (userId: string) => Promise<SubscriptionPlanTier>;
  createCampaignDraft: (input: AiDraftCampaignInsertInput) => Promise<string>;
  insertLocations: (
    rows: Array<{
      campaign_id: string;
      name: string;
      address: string;
      city: string;
      deadline: null;
      default_supervisor_member_id: null;
    }>
  ) => Promise<Array<{ id: string }>>;
  insertBooths: (
    rows: Array<{
      location_id: string;
      name: string;
      code: string | null;
      description: string | null;
      deadline: null;
    }>
  ) => Promise<Array<{ id: string }>>;
  insertChecklistItems: (
    rows: Array<{
      booth_id: string;
      title: string;
      description: string | null;
      category: ChecklistCategory;
      is_required: boolean;
      order_index: number;
    }>
  ) => Promise<void>;
  updateWizardStep: (campaignId: string, step: number) => Promise<void>;
  deleteCampaignById: (campaignId: string) => Promise<void>;
}

/**
 * Validates and persists a Pro-gated AI-generated campaign draft skeleton
 * (`campaigns` DRAFT -> `locations` -> `booths` -> `checklist_items`),
 * rolling back the created campaign row on downstream insertion failures.
 */
export async function createCampaignFromAiDraftWithDeps(
  input: AiDraftSubmitInput,
  deps: CreateCampaignFromAiDraftDeps
): Promise<{ campaignId: string }> {
  const session = await deps.getCurrentSession();
  if (!session?.user?.id) {
    throw new AuthenticationError('Chưa xác thực người dùng. Vui lòng đăng nhập lại.');
  }

  if (session.user.isSystemAdmin) {
    throw new AuthorizationError(
      'Tài khoản Quản trị viên hệ thống (System Admin) không được tạo chiến dịch.'
    );
  }

  const userPlanTier = await deps.getEffectiveUserPlanTier(session.user.id);
  assertPlanFeature(
    userPlanTier,
    PlanFeature.AI_CAMPAIGN_BUILDER,
    'Tính năng Tạo nhanh chiến dịch từ Brief (AI) chỉ khả dụng cho gói Pro.'
  );

  const validated = aiDraftSubmitSchema.parse(input);

  const newCampaignId = await deps.createCampaignDraft({
    title: validated.campaign.title,
    brandName: validated.campaign.brandName,
    description: validated.campaign.description,
    companyName: validated.campaign.companyName,
    companyTaxCode: validated.campaign.companyTaxCode,
    companyAddress: validated.campaign.companyAddress,
    companyContactName: validated.campaign.companyContactName,
    companyContactEmail: validated.campaign.companyContactEmail,
    companyContactPhone: validated.campaign.companyContactPhone,
    startDate: validated.campaign.startDate,
    endDate: validated.campaign.endDate,
    status: CampaignStatus.DRAFT,
  });

  try {
    const insertedLocationIds: string[] = [];
    for (const locChunk of chunkArray(validated.locations, BATCH_CHUNK_SIZE)) {
      const insertedLocs = await deps.insertLocations(
        locChunk.map((loc) => ({
          campaign_id: newCampaignId,
          name: loc.name,
          address: loc.address,
          city: loc.city,
          deadline: null,
          default_supervisor_member_id: null,
        }))
      );

      if (insertedLocs.length !== locChunk.length) {
        throw new Error('Không thể ánh xạ đầy đủ địa điểm khi tạo chiến dịch từ AI Brief.');
      }

      for (const inserted of insertedLocs) {
        insertedLocationIds.push(inserted.id);
      }
    }

    const boothRows = validated.locations.flatMap((loc, locIndex) => {
      const locationId = insertedLocationIds[locIndex];
      return loc.booths.map((booth) => ({
        location_id: locationId,
        name: booth.name,
        code: booth.code || null,
        description: booth.description || null,
        deadline: null,
      }));
    });

    const insertedBoothIds: string[] = [];
    for (const boothChunk of chunkArray(boothRows, BATCH_CHUNK_SIZE)) {
      const insertedBooths = await deps.insertBooths(boothChunk);

      if (insertedBooths.length !== boothChunk.length) {
        throw new Error('Không thể ánh xạ đầy đủ gian hàng khi tạo chiến dịch từ AI Brief.');
      }

      for (const inserted of insertedBooths) {
        insertedBoothIds.push(inserted.id);
      }
    }

    const checklistRows = insertedBoothIds.flatMap((boothId) =>
      validated.checklistItems.map((item, index) => ({
        booth_id: boothId,
        title: item.title,
        description: item.description || null,
        category: item.category,
        is_required: item.isRequired,
        order_index: index + 1,
      }))
    );

    for (const checklistChunk of chunkArray(checklistRows, BATCH_CHUNK_SIZE)) {
      await deps.insertChecklistItems(checklistChunk);
    }
  } catch (err: unknown) {
    try {
      await deps.deleteCampaignById(newCampaignId);
    } catch (rollbackErr: unknown) {
      console.error(
        `[createCampaignFromAiDraftWithDeps] Failed to roll back draft campaign ${newCampaignId}:`,
        rollbackErr
      );
    }
    throw err;
  }

  try {
    await deps.updateWizardStep(newCampaignId, 4);
  } catch {
    // Non-fatal fallback if wizard_step column is not yet applied in remote db
  }

  return { campaignId: newCampaignId };
}

/**
 * Production use case wiring Supabase SSR client for RLS-enforced draft persistence
 * and Admin client strictly for rollback cleanup on partial write failure.
 */
export async function createCampaignFromAiDraftUseCase(
  input: AiDraftSubmitInput
): Promise<{ campaignId: string }> {
  const userClient = await createServerSupabaseClient();

  return createCampaignFromAiDraftWithDeps(input, {
    getCurrentSession: getCurrentUserSession,
    getEffectiveUserPlanTier: (userId) => getEffectiveUserPlanTierUseCase(userId),
    createCampaignDraft: async (draft) => {
      const { data: campaignId, error } = await userClient.rpc(
        'create_campaign_with_manager',
        {
          p_title: draft.title,
          p_brand_name: draft.brandName,
          p_description: draft.description,
          p_company_name: draft.companyName,
          p_company_tax_code: draft.companyTaxCode,
          p_company_address: draft.companyAddress,
          p_company_contact_name: draft.companyContactName,
          p_company_contact_email: draft.companyContactEmail,
          p_company_contact_phone: draft.companyContactPhone,
          p_start_date: draft.startDate,
          p_end_date: draft.endDate,
          p_status: draft.status,
        }
      );

      if (error || !campaignId) {
        throw new Error(error?.message || 'Lỗi khi khởi tạo chiến dịch từ AI Brief.');
      }

      return campaignId;
    },
    insertLocations: async (rows) => {
      const { data, error } = await userClient
        .from('locations')
        .insert(rows)
        .select('id');

      if (error || !data) {
        throw new Error(error?.message || 'Lỗi khi lưu danh sách địa điểm.');
      }

      return data;
    },
    insertBooths: async (rows) => {
      const { data, error } = await userClient
        .from('booths')
        .insert(rows)
        .select('id');

      if (error || !data) {
        throw new Error(error?.message || 'Lỗi khi lưu danh sách gian hàng.');
      }

      return data;
    },
    insertChecklistItems: async (rows) => {
      const { error } = await userClient.from('checklist_items').insert(rows);
      if (error) {
        throw new Error(error.message);
      }
    },
    updateWizardStep: async (campaignId, step) => {
      const { error } = await userClient
        .from('campaigns')
        .update({
          wizard_step: step,
          updated_at: new Date().toISOString(),
        })
        .eq('id', campaignId);

      if (error) {
        throw new Error(error.message);
      }
    },
    deleteCampaignById: async (campaignId) => {
      const rollbackClient = env.SUPABASE_SERVICE_ROLE_KEY
        ? createAdminSupabaseClient()
        : userClient;
      const { error } = await rollbackClient
        .from('campaigns')
        .delete()
        .eq('id', campaignId);

      if (error) {
        throw new Error(error.message);
      }
    },
  });
}
