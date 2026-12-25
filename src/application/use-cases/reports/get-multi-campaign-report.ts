import { PlanFeature, type Campaign } from '@/domain/entities';
import {
  CampaignRole,
  CampaignStatus,
  SubmissionStatus,
  SubscriptionPlanTier,
} from '@/domain/enums';
import { AuthenticationError } from '@/domain/errors';
import {
  assertPlanFeature,
  getEffectiveUserPlanTierUseCase,
} from '@/application/use-cases/subscriptions/plan-entitlement';
import {
  BATCH_CHUNK_SIZE,
  chunkArray,
  fetchAllChunkRows,
} from '@/infrastructure/supabase/pagination';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';

export interface MultiCampaignFilterInput {
  brandName?: string;
  status?: 'ALL' | 'ACTIVE' | 'COMPLETED';
  dateFrom?: string;
  dateTo?: string;
  campaignIds?: string[];
}

export interface MultiCampaignRow {
  campaignId: string;
  title: string;
  brandName: string;
  companyName: string;
  status: CampaignStatus;
  startDate: Date;
  endDate: Date;
  locationCount: number;
  boothCount: number;
  totalChecklists: number;
  approvedChecklists: number;
  compliancePercent: number;
}

export interface MultiCampaignLocationRow {
  campaignId: string;
  campaignTitle: string;
  brandName: string;
  locationId: string;
  locationName: string;
  city: string;
  boothCount: number;
  totalChecklists: number;
  approvedChecklists: number;
  compliancePercent: number;
}

export interface MultiCampaignReportResult {
  summary: {
    totalCampaigns: number;
    totalLocations: number;
    totalBooths: number;
    totalChecklists: number;
    approvedChecklists: number;
    compliancePercent: number;
  };
  eligibleCampaigns: Campaign[];
  selectedCampaignIds: string[];
  availableBrands: string[];
  campaignRows: MultiCampaignRow[];
  locationRows: MultiCampaignLocationRow[];
}

export interface MultiCampaignLocationInput {
  id: string;
  campaignId: string;
  name: string;
  city: string;
}

export interface MultiCampaignBoothInput {
  id: string;
  locationId: string;
}

export interface MultiCampaignChecklistItemInput {
  id: string;
  boothId: string;
}

export interface MultiCampaignSubmissionInput {
  id: string;
  boothId: string;
  checklistItemId: string;
  status: SubmissionStatus | string;
}

export interface BuildMultiCampaignAggregateInput {
  eligibleCampaigns: Campaign[];
  selectedCampaigns: Campaign[];
  locations: MultiCampaignLocationInput[];
  booths: MultiCampaignBoothInput[];
  checklistItems: MultiCampaignChecklistItemInput[];
  submissions: MultiCampaignSubmissionInput[];
}

export interface MultiCampaignReportDeps {
  getEffectiveUserPlanTier: (userId: string) => Promise<SubscriptionPlanTier>;
  fetchLocations: (campaignIds: string[]) => Promise<MultiCampaignLocationInput[]>;
  fetchBooths: (locationIds: string[]) => Promise<MultiCampaignBoothInput[]>;
  fetchChecklistItems: (boothIds: string[]) => Promise<MultiCampaignChecklistItemInput[]>;
  fetchSubmissions: (boothIds: string[]) => Promise<MultiCampaignSubmissionInput[]>;
}

interface LocationQueryRow {
  id: string;
  campaign_id: string;
  name: string;
  city: string;
}

interface BoothQueryRow {
  id: string;
  location_id: string;
}

interface ChecklistItemQueryRow {
  id: string;
  booth_id: string;
}

interface SubmissionQueryRow {
  id: string;
  booth_id: string;
  checklist_item_id: string;
  status: SubmissionStatus;
}

function parseFilterBoundaryMs(
  raw: string | undefined,
  boundary: 'start' | 'end'
): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = boundary === 'start' ? 'T00:00:00.000Z' : 'T23:59:59.999Z';
    const ms = Date.parse(`${trimmed}${suffix}`);
    return Number.isNaN(ms) ? null : ms;
  }

  const ms = Date.parse(trimmed);
  return Number.isNaN(ms) ? null : ms;
}

function isEligibleCampaignRecord(campaign: Campaign): boolean {
  const isManager =
    !campaign.currentUserRole || campaign.currentUserRole === CampaignRole.MANAGER;
  const isEligibleStatus =
    campaign.status === CampaignStatus.ACTIVE ||
    campaign.status === CampaignStatus.COMPLETED;
  return isManager && isEligibleStatus;
}

/**
 * Filters a user's managed campaigns to the Multi-Campaign eligible pool
 * (ACTIVE + COMPLETED, excluding DRAFT/ARCHIVED) and applies optional UI filters.
 */
export function filterEligibleMultiCampaigns(
  managedCampaigns: Campaign[],
  filters?: MultiCampaignFilterInput
): Campaign[] {
  let result = managedCampaigns.filter(isEligibleCampaignRecord);

  if (!filters) {
    return result;
  }

  const brandFilter = filters.brandName?.trim();
  if (brandFilter && brandFilter.toUpperCase() !== 'ALL') {
    const normalizedBrand = brandFilter.toLowerCase();
    result = result.filter(
      (c) => c.brandName.trim().toLowerCase() === normalizedBrand
    );
  }

  if (filters.status === 'ACTIVE') {
    result = result.filter((c) => c.status === CampaignStatus.ACTIVE);
  } else if (filters.status === 'COMPLETED') {
    result = result.filter((c) => c.status === CampaignStatus.COMPLETED);
  }

  const fromMs = parseFilterBoundaryMs(filters.dateFrom, 'start');
  const toMs = parseFilterBoundaryMs(filters.dateTo, 'end');

  if (fromMs !== null && toMs !== null && fromMs > toMs) {
    return [];
  }

  if (fromMs !== null || toMs !== null) {
    result = result.filter((c) => {
      const startMs = new Date(c.startDate).getTime();
      const endMs = new Date(c.endDate).getTime();
      if (Number.isNaN(startMs) || Number.isNaN(endMs)) return false;
      if (fromMs !== null && endMs < fromMs) return false;
      if (toMs !== null && startMs > toMs) return false;
      return true;
    });
  }

  if (filters.campaignIds && filters.campaignIds.length > 0) {
    const requestedSet = new Set(filters.campaignIds);
    result = result.filter((c) => requestedSet.has(c.id));
  }

  return result;
}

function computeCompliancePercent(approved: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((approved / total) * 100);
}

/**
 * Pure deterministic Mức A aggregator computing campaign rows, location rollup rows,
 * available brands, and top-level KPI summary across selected campaigns.
 */
export function buildMultiCampaignAggregateData(
  input: BuildMultiCampaignAggregateInput
): MultiCampaignReportResult {
  const brandSet = new Set<string>();
  for (const camp of input.eligibleCampaigns) {
    const trimmed = camp.brandName.trim();
    if (trimmed) {
      brandSet.add(trimmed);
    }
  }
  const availableBrands = Array.from(brandSet).sort((a, b) => a.localeCompare(b));

  const locationsByCampaign = new Map<string, MultiCampaignLocationInput[]>();
  for (const loc of input.locations) {
    const existing = locationsByCampaign.get(loc.campaignId);
    if (existing) {
      existing.push(loc);
    } else {
      locationsByCampaign.set(loc.campaignId, [loc]);
    }
  }

  const boothsByLocation = new Map<string, MultiCampaignBoothInput[]>();
  for (const booth of input.booths) {
    const existing = boothsByLocation.get(booth.locationId);
    if (existing) {
      existing.push(booth);
    } else {
      boothsByLocation.set(booth.locationId, [booth]);
    }
  }

  const checklistsByBooth = new Map<string, MultiCampaignChecklistItemInput[]>();
  for (const item of input.checklistItems) {
    const existing = checklistsByBooth.get(item.boothId);
    if (existing) {
      existing.push(item);
    } else {
      checklistsByBooth.set(item.boothId, [item]);
    }
  }

  const submissionByKey = new Map<string, MultiCampaignSubmissionInput>();
  for (const sub of input.submissions) {
    submissionByKey.set(`${sub.boothId}::${sub.checklistItemId}`, sub);
  }

  const campaignRows: MultiCampaignRow[] = [];
  const locationRows: MultiCampaignLocationRow[] = [];

  let totalLocations = 0;
  let totalBooths = 0;
  let totalChecklists = 0;
  let approvedChecklists = 0;

  for (const camp of input.selectedCampaigns) {
    const campLocations = [...(locationsByCampaign.get(camp.id) ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    let campBooths = 0;
    let campChecklists = 0;
    let campApproved = 0;

    for (const loc of campLocations) {
      const locBooths = boothsByLocation.get(loc.id) ?? [];
      let locChecklists = 0;
      let locApproved = 0;

      for (const booth of locBooths) {
        const items = checklistsByBooth.get(booth.id) ?? [];
        locChecklists += items.length;

        for (const item of items) {
          const submission = submissionByKey.get(`${booth.id}::${item.id}`);
          if (submission && submission.status === SubmissionStatus.APPROVED) {
            locApproved += 1;
          }
        }
      }

      campBooths += locBooths.length;
      campChecklists += locChecklists;
      campApproved += locApproved;

      locationRows.push({
        campaignId: camp.id,
        campaignTitle: camp.title,
        brandName: camp.brandName,
        locationId: loc.id,
        locationName: loc.name,
        city: loc.city,
        boothCount: locBooths.length,
        totalChecklists: locChecklists,
        approvedChecklists: locApproved,
        compliancePercent: computeCompliancePercent(locApproved, locChecklists),
      });
    }

    totalLocations += campLocations.length;
    totalBooths += campBooths;
    totalChecklists += campChecklists;
    approvedChecklists += campApproved;

    campaignRows.push({
      campaignId: camp.id,
      title: camp.title,
      brandName: camp.brandName,
      companyName: camp.companyName,
      status: camp.status,
      startDate: camp.startDate,
      endDate: camp.endDate,
      locationCount: campLocations.length,
      boothCount: campBooths,
      totalChecklists: campChecklists,
      approvedChecklists: campApproved,
      compliancePercent: computeCompliancePercent(campApproved, campChecklists),
    });
  }

  return {
    summary: {
      totalCampaigns: campaignRows.length,
      totalLocations,
      totalBooths,
      totalChecklists,
      approvedChecklists,
      compliancePercent: computeCompliancePercent(approvedChecklists, totalChecklists),
    },
    eligibleCampaigns: input.eligibleCampaigns,
    selectedCampaignIds: input.selectedCampaigns.map((c) => c.id),
    availableBrands,
    campaignRows,
    locationRows,
  };
}

function createDefaultMultiCampaignDeps(): MultiCampaignReportDeps {
  return {
    getEffectiveUserPlanTier: (userId) => getEffectiveUserPlanTierUseCase(userId),
    fetchLocations: async (campaignIds) => {
      if (campaignIds.length === 0) return [];
      const supabase = await createServerSupabaseClient();
      const chunks = await Promise.all(
        chunkArray(campaignIds, BATCH_CHUNK_SIZE).map((chunkIds) =>
          fetchAllChunkRows<LocationQueryRow>('locations', (from, to) =>
            supabase
              .from('locations')
              .select('id, campaign_id, name, city', { count: 'exact' })
              .in('campaign_id', chunkIds)
              .order('id', { ascending: true })
              .range(from, to)
          )
        )
      );
      return chunks.flat().map((row) => ({
        id: row.id,
        campaignId: row.campaign_id,
        name: row.name,
        city: row.city,
      }));
    },
    fetchBooths: async (locationIds) => {
      if (locationIds.length === 0) return [];
      const supabase = await createServerSupabaseClient();
      const chunks = await Promise.all(
        chunkArray(locationIds, BATCH_CHUNK_SIZE).map((chunkIds) =>
          fetchAllChunkRows<BoothQueryRow>('booths', (from, to) =>
            supabase
              .from('booths')
              .select('id, location_id', { count: 'exact' })
              .in('location_id', chunkIds)
              .order('id', { ascending: true })
              .range(from, to)
          )
        )
      );
      return chunks.flat().map((row) => ({
        id: row.id,
        locationId: row.location_id,
      }));
    },
    fetchChecklistItems: async (boothIds) => {
      if (boothIds.length === 0) return [];
      const supabase = await createServerSupabaseClient();
      const chunks = await Promise.all(
        chunkArray(boothIds, BATCH_CHUNK_SIZE).map((chunkIds) =>
          fetchAllChunkRows<ChecklistItemQueryRow>('checklist_items', (from, to) =>
            supabase
              .from('checklist_items')
              .select('id, booth_id', { count: 'exact' })
              .in('booth_id', chunkIds)
              .order('id', { ascending: true })
              .range(from, to)
          )
        )
      );
      return chunks.flat().map((row) => ({
        id: row.id,
        boothId: row.booth_id,
      }));
    },
    fetchSubmissions: async (boothIds) => {
      if (boothIds.length === 0) return [];
      const supabase = await createServerSupabaseClient();
      const chunks = await Promise.all(
        chunkArray(boothIds, BATCH_CHUNK_SIZE).map((chunkIds) =>
          fetchAllChunkRows<SubmissionQueryRow>('submissions', (from, to) =>
            supabase
              .from('submissions')
              .select('id, booth_id, checklist_item_id, status', { count: 'exact' })
              .in('booth_id', chunkIds)
              .order('id', { ascending: true })
              .range(from, to)
          )
        )
      );
      return chunks.flat().map((row) => ({
        id: row.id,
        boothId: row.booth_id,
        checklistItemId: row.checklist_item_id,
        status: row.status,
      }));
    },
  };
}

/**
 * Dependency-injected implementation of the PRO Mức A Multi-Campaign aggregation loader.
 */
export async function getMultiCampaignReportWithDeps(
  userId: string,
  managedCampaigns: Campaign[],
  filters: MultiCampaignFilterInput | undefined,
  deps: MultiCampaignReportDeps
): Promise<MultiCampaignReportResult> {
  if (!userId) {
    throw new AuthenticationError();
  }

  const userPlanTier = await deps.getEffectiveUserPlanTier(userId);
  assertPlanFeature(
    userPlanTier,
    PlanFeature.MULTI_CAMPAIGN_REPORT,
    'Báo cáo tổng hợp đa chiến dịch yêu cầu gói Pro.'
  );

  const eligibleCampaigns = filterEligibleMultiCampaigns(managedCampaigns);
  const selectedCampaigns = filterEligibleMultiCampaigns(managedCampaigns, filters);

  if (selectedCampaigns.length === 0) {
    return buildMultiCampaignAggregateData({
      eligibleCampaigns,
      selectedCampaigns: [],
      locations: [],
      booths: [],
      checklistItems: [],
      submissions: [],
    });
  }

  const selectedIds = selectedCampaigns.map((c) => c.id);
  const locations = await deps.fetchLocations(selectedIds);

  let booths: MultiCampaignBoothInput[] = [];
  let checklistItems: MultiCampaignChecklistItemInput[] = [];
  let submissions: MultiCampaignSubmissionInput[] = [];

  if (locations.length > 0) {
    const locationIds = locations.map((l) => l.id);
    booths = await deps.fetchBooths(locationIds);

    if (booths.length > 0) {
      const boothIds = booths.map((b) => b.id);
      [checklistItems, submissions] = await Promise.all([
        deps.fetchChecklistItems(boothIds),
        deps.fetchSubmissions(boothIds),
      ]);
    }
  }

  return buildMultiCampaignAggregateData({
    eligibleCampaigns,
    selectedCampaigns,
    locations,
    booths,
    checklistItems,
    submissions,
  });
}

/**
 * Loads PRO Mức A Multi-Campaign aggregates across eligible ACTIVE/COMPLETED managed campaigns.
 */
export async function getMultiCampaignReportUseCase(
  userId: string,
  managedCampaigns: Campaign[],
  filters?: MultiCampaignFilterInput
): Promise<MultiCampaignReportResult> {
  return getMultiCampaignReportWithDeps(
    userId,
    managedCampaigns,
    filters,
    createDefaultMultiCampaignDeps()
  );
}
