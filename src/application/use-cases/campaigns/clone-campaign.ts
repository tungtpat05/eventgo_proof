import { getTranslations } from 'next-intl/server';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { requireCampaignManager } from '@/application/authorization/campaign-access';
import {
  assertPlanFeature,
  getEffectiveUserPlanTierUseCase,
} from '@/application/use-cases/subscriptions/plan-entitlement';
import { env } from '@/config/env';
import { PlanFeature, type Campaign } from '@/domain/entities';
import {
  CampaignRole,
  CampaignStatus,
  ChecklistCategory,
  SubscriptionPlanTier,
} from '@/domain/enums';
import {
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
} from '@/domain/errors';
import { SupabaseCampaignRepository } from '@/infrastructure/repositories/supabase-campaign-repository';
import {
  BATCH_CHUNK_SIZE,
  chunkArray,
  fetchAllChunkRows,
} from '@/infrastructure/supabase/pagination';
import {
  createAdminSupabaseClient,
  createServerSupabaseClient,
} from '@/infrastructure/supabase/server';

const MAX_CAMPAIGN_TITLE_LENGTH = 255;

export interface CloneCampaignLocationRow {
  id: string;
  name: string;
  address: string;
  city: string;
}

export interface CloneCampaignBoothRow {
  id: string;
  location_id: string;
  name: string;
  code: string | null;
  description: string | null;
}

export interface CloneCampaignChecklistRow {
  id: string;
  booth_id: string;
  title: string;
  description: string | null;
  category: ChecklistCategory;
  is_required: boolean;
  order_index: number;
}

export interface CloneCampaignDraftInput {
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

export interface CloneCampaignDeps {
  getCurrentSession: () => Promise<{
    user: { id: string; isSystemAdmin?: boolean };
  } | null>;
  findSourceCampaignById: (campaignId: string) => Promise<Campaign | null>;
  requireManager: (campaignId: string) => Promise<void>;
  getEffectiveOwnerPlanTier: (ownerId: string) => Promise<SubscriptionPlanTier>;
  createCampaignDraft: (input: CloneCampaignDraftInput) => Promise<string>;
  fetchSourceLocations: (sourceCampaignId: string) => Promise<CloneCampaignLocationRow[]>;
  fetchSourceBooths: (sourceLocationIds: string[]) => Promise<CloneCampaignBoothRow[]>;
  fetchSourceChecklistItems: (sourceBoothIds: string[]) => Promise<CloneCampaignChecklistRow[]>;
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
  deleteCampaignById: (campaignId: string) => Promise<void>;
}

/**
 * Formats a cloned campaign title with the copy suffix while strictly enforcing
 * Postgres VARCHAR(255) bounds.
 */
export function buildClonedCampaignTitle(sourceTitle: string, copySuffix: string): string {
  const normalizedTitle = sourceTitle.trim();
  const normalizedSuffix = copySuffix.trim();

  if (!normalizedSuffix) {
    return normalizedTitle.slice(0, MAX_CAMPAIGN_TITLE_LENGTH);
  }

  if (!normalizedTitle) {
    return normalizedSuffix.slice(0, MAX_CAMPAIGN_TITLE_LENGTH);
  }

  const suffixWithSpace = ` ${normalizedSuffix}`;
  const maxBaseLength = MAX_CAMPAIGN_TITLE_LENGTH - suffixWithSpace.length;

  if (maxBaseLength <= 0) {
    return normalizedSuffix.slice(0, MAX_CAMPAIGN_TITLE_LENGTH);
  }

  if (normalizedTitle.length <= maxBaseLength) {
    return `${normalizedTitle}${suffixWithSpace}`;
  }

  const truncatedBase = normalizedTitle.slice(0, maxBaseLength).trimEnd();
  return `${truncatedBase}${suffixWithSpace}`;
}

function toIsoDateOnly(value: Date): string {
  return value.toISOString().split('T')[0];
}

export async function cloneCampaignWithDeps(
  input: { sourceCampaignId: string; copySuffix?: string },
  deps: CloneCampaignDeps
): Promise<{ clonedCampaignId: string }> {
  const session = await deps.getCurrentSession();
  if (!session?.user?.id) {
    throw new AuthenticationError('Chưa xác thực người dùng. Vui lòng đăng nhập lại.');
  }

  if (session.user.isSystemAdmin) {
    throw new AuthorizationError(
      'Tài khoản Quản trị viên hệ thống (System Admin) không được sao chép chiến dịch.'
    );
  }

  await deps.requireManager(input.sourceCampaignId);

  const sourceCampaign = await deps.findSourceCampaignById(input.sourceCampaignId);
  if (!sourceCampaign) {
    throw new NotFoundError('Chiến dịch', input.sourceCampaignId);
  }

  if (sourceCampaign.currentUserRole !== CampaignRole.MANAGER) {
    throw new AuthorizationError('Chỉ Manager của chiến dịch mới được sao chép chiến dịch.');
  }

  const ownerPlanTier = await deps.getEffectiveOwnerPlanTier(sourceCampaign.createdBy);
  assertPlanFeature(
    ownerPlanTier,
    PlanFeature.CLONE_CAMPAIGN,
    'Chủ sở hữu chiến dịch cần nâng cấp lên gói Starter trở lên để sao chép chiến dịch.'
  );

  const copySuffix = input.copySuffix ?? '(Bản sao)';
  const clonedTitle = buildClonedCampaignTitle(sourceCampaign.title, copySuffix);

  // Read full source skeleton before inserting any draft row so source read errors abort cleanly.
  const sourceLocations = await deps.fetchSourceLocations(sourceCampaign.id);
  const sourceBooths =
    sourceLocations.length > 0
      ? await deps.fetchSourceBooths(sourceLocations.map((loc) => loc.id))
      : [];
  const sourceChecklistItems =
    sourceBooths.length > 0
      ? await deps.fetchSourceChecklistItems(sourceBooths.map((booth) => booth.id))
      : [];

  const newCampaignId = await deps.createCampaignDraft({
    title: clonedTitle,
    brandName: sourceCampaign.brandName,
    description: sourceCampaign.description || '',
    companyName: sourceCampaign.companyName,
    companyTaxCode: sourceCampaign.companyTaxCode || '',
    companyAddress: sourceCampaign.companyAddress || '',
    companyContactName: sourceCampaign.companyContactName || '',
    companyContactEmail: sourceCampaign.companyContactEmail || '',
    companyContactPhone: sourceCampaign.companyContactPhone || '',
    startDate: toIsoDateOnly(sourceCampaign.startDate),
    endDate: toIsoDateOnly(sourceCampaign.endDate),
    status: CampaignStatus.DRAFT,
  });

  if (sourceLocations.length === 0) {
    return { clonedCampaignId: newCampaignId };
  }

  try {
    const locationIdMap = new Map<string, string>();
    for (const locChunk of chunkArray(sourceLocations, BATCH_CHUNK_SIZE)) {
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
        throw new Error('Không thể ánh xạ đầy đủ địa điểm khi sao chép chiến dịch.');
      }

      for (let i = 0; i < locChunk.length; i++) {
        locationIdMap.set(locChunk[i].id, insertedLocs[i].id);
      }
    }

    const mappedBoothEntries = sourceBooths.flatMap((booth) => {
      const newLocationId = locationIdMap.get(booth.location_id);
      if (!newLocationId) return [];
      return [
        {
          sourceId: booth.id,
          row: {
            location_id: newLocationId,
            name: booth.name,
            code: booth.code,
            description: booth.description,
            deadline: null,
          },
        },
      ];
    });

    if (mappedBoothEntries.length === 0) {
      return { clonedCampaignId: newCampaignId };
    }

    const boothIdMap = new Map<string, string>();
    for (const boothChunk of chunkArray(mappedBoothEntries, BATCH_CHUNK_SIZE)) {
      const insertedBooths = await deps.insertBooths(
        boothChunk.map((entry) => entry.row)
      );

      if (insertedBooths.length !== boothChunk.length) {
        throw new Error('Không thể ánh xạ đầy đủ gian hàng khi sao chép chiến dịch.');
      }

      for (let i = 0; i < boothChunk.length; i++) {
        boothIdMap.set(boothChunk[i].sourceId, insertedBooths[i].id);
      }
    }

    const checklistRows = sourceChecklistItems.flatMap((item) => {
      const newBoothId = boothIdMap.get(item.booth_id);
      if (!newBoothId) return [];
      return [
        {
          booth_id: newBoothId,
          title: item.title,
          description: item.description,
          category: item.category,
          is_required: item.is_required,
          order_index: item.order_index,
        },
      ];
    });

    for (const checklistChunk of chunkArray(checklistRows, BATCH_CHUNK_SIZE)) {
      await deps.insertChecklistItems(checklistChunk);
    }

    return { clonedCampaignId: newCampaignId };
  } catch (err: unknown) {
    try {
      await deps.deleteCampaignById(newCampaignId);
    } catch (rollbackErr: unknown) {
      console.error(
        `[cloneCampaignWithDeps] Failed to roll back draft campaign ${newCampaignId}:`,
        rollbackErr
      );
    }
    throw err;
  }
}

export async function cloneCampaignUseCase(
  sourceCampaignId: string,
  copySuffix?: string
): Promise<{ clonedCampaignId: string }> {
  const userClient = await createServerSupabaseClient();
  const dbClient = env.SUPABASE_SERVICE_ROLE_KEY
    ? createAdminSupabaseClient()
    : userClient;

  let resolvedSuffix = copySuffix;
  if (resolvedSuffix === undefined) {
    const t = await getTranslations('campaigns.clone');
    resolvedSuffix = t('copySuffix');
  }

  return cloneCampaignWithDeps(
    { sourceCampaignId, copySuffix: resolvedSuffix },
    {
      getCurrentSession: getCurrentUserSession,
      findSourceCampaignById: async (id) => {
        const repo = new SupabaseCampaignRepository();
        return repo.findById(id);
      },
      requireManager: requireCampaignManager,
      getEffectiveOwnerPlanTier: (ownerId) => getEffectiveUserPlanTierUseCase(ownerId),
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
          throw new Error(error?.message || 'Lỗi khi khởi tạo bản nháp chiến dịch sao chép.');
        }

        return campaignId;
      },
      fetchSourceLocations: async (campaignId) =>
        fetchAllChunkRows<CloneCampaignLocationRow>('locations', (from, to) =>
          dbClient
            .from('locations')
            .select('id, name, address, city', { count: 'exact' })
            .eq('campaign_id', campaignId)
            .order('created_at', { ascending: true })
            .order('id', { ascending: true })
            .range(from, to)
        ),
      fetchSourceBooths: async (locationIds) => {
        if (locationIds.length === 0) return [];
        const chunks = await Promise.all(
          chunkArray(locationIds, BATCH_CHUNK_SIZE).map((locChunk) =>
            fetchAllChunkRows<CloneCampaignBoothRow>('booths', (from, to) =>
              dbClient
                .from('booths')
                .select('id, location_id, name, code, description', { count: 'exact' })
                .in('location_id', locChunk)
                .order('created_at', { ascending: true })
                .order('id', { ascending: true })
                .range(from, to)
            )
          )
        );
        return chunks.flat();
      },
      fetchSourceChecklistItems: async (boothIds) => {
        if (boothIds.length === 0) return [];
        const chunks = await Promise.all(
          chunkArray(boothIds, BATCH_CHUNK_SIZE).map((boothChunk) =>
            fetchAllChunkRows<CloneCampaignChecklistRow>('checklist_items', (from, to) =>
              dbClient
                .from('checklist_items')
                .select(
                  'id, booth_id, title, description, category, is_required, order_index',
                  { count: 'exact' }
                )
                .in('booth_id', boothChunk)
                .order('order_index', { ascending: true })
                .order('id', { ascending: true })
                .range(from, to)
            )
          )
        );
        return chunks.flat();
      },
      insertLocations: async (rows) => {
        const { data, error } = await dbClient
          .from('locations')
          .insert(rows)
          .select('id');

        if (error || !data) {
          throw new Error(error?.message || 'Lỗi khi sao chép danh sách địa điểm.');
        }

        return data;
      },
      insertBooths: async (rows) => {
        const { data, error } = await dbClient
          .from('booths')
          .insert(rows)
          .select('id');

        if (error || !data) {
          throw new Error(error?.message || 'Lỗi khi sao chép danh sách gian hàng.');
        }

        return data;
      },
      insertChecklistItems: async (rows) => {
        const { error } = await dbClient.from('checklist_items').insert(rows);
        if (error) {
          throw new Error(error.message);
        }
      },
      deleteCampaignById: async (campaignId) => {
        const { error } = await dbClient
          .from('campaigns')
          .delete()
          .eq('id', campaignId);
        if (error) {
          throw new Error(error.message);
        }
      },
    }
  );
}
