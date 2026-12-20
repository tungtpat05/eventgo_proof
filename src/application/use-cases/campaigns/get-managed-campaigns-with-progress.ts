import { CampaignStatus } from '@/domain/enums';
import { Campaign } from '@/domain/entities';
import { getManagedCampaignsUseCase } from './get-managed-campaigns';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';

const BATCH_CHUNK_SIZE = 200;
const POSTGREST_PAGE_SIZE = 1000;

export interface CampaignWithProgress extends Campaign {
  locationCount: number;
  boothCount: number;
  setupProgress: number; // 0 - 100
  isFullyConfigured: boolean;
}

export interface LocationSummary {
  id: string;
  campaign_id: string;
}

export interface BoothSummary {
  id: string;
  location_id: string;
}

type PaginatedResult<T> = {
  data: T[] | null;
  count: number | null;
  error: { message: string } | null;
};

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function fetchAllRows<T>(
  tableLabel: string,
  fetchPage: (from: number, to: number) => PromiseLike<PaginatedResult<T>>,
  pageSize = POSTGREST_PAGE_SIZE
): Promise<T[]> {
  const allRows: T[] = [];
  let offset = 0;

  while (true) {
    const { data, count, error } = await fetchPage(offset, offset + pageSize - 1);
    if (error) throw new Error(error.message);

    const page = data ?? [];
    allRows.push(...page);
    offset += page.length;

    if (count != null) {
      if (allRows.length >= count) {
        return allRows;
      }
      if (page.length === 0) {
        throw new Error(
          `Incomplete paginated result for ${tableLabel}: received ${allRows.length} of ${count} rows`
        );
      }
    } else if (page.length < pageSize) {
      return allRows;
    }
  }
}

export function collectDraftBoothIds(
  campaigns: Campaign[],
  locations: LocationSummary[],
  booths: BoothSummary[]
): string[] {
  const draftCampaignIds = new Set(
    campaigns
      .filter((c) => c.status === CampaignStatus.DRAFT)
      .map((c) => c.id)
  );
  if (draftCampaignIds.size === 0) return [];

  const draftLocationIds = new Set(
    locations
      .filter((l) => draftCampaignIds.has(l.campaign_id))
      .map((l) => l.id)
  );
  if (draftLocationIds.size === 0) return [];

  return booths
    .filter((b) => draftLocationIds.has(b.location_id))
    .map((b) => b.id);
}

export function buildManagedCampaignsWithProgress(params: {
  campaigns: Campaign[];
  locations: LocationSummary[];
  booths: BoothSummary[];
  checklistCountsByBooth: Map<string, number>;
  supervisorAssignments: Set<string>;
  approverAssignments: Set<string>;
}): CampaignWithProgress[] {
  const {
    campaigns,
    locations,
    booths,
    checklistCountsByBooth,
    supervisorAssignments,
    approverAssignments,
  } = params;

  const locationsByCampaign = new Map<string, LocationSummary[]>();
  for (const loc of locations) {
    const arr = locationsByCampaign.get(loc.campaign_id) || [];
    arr.push(loc);
    locationsByCampaign.set(loc.campaign_id, arr);
  }

  const boothsByLocation = new Map<string, BoothSummary[]>();
  for (const b of booths) {
    const arr = boothsByLocation.get(b.location_id) || [];
    arr.push(b);
    boothsByLocation.set(b.location_id, arr);
  }

  return campaigns.map((campaign) => {
    const campLocs = locationsByCampaign.get(campaign.id) || [];

    if (campaign.status === CampaignStatus.ACTIVE || campaign.status === CampaignStatus.COMPLETED) {
      let totalBooths = 0;
      for (const l of campLocs) {
        totalBooths += (boothsByLocation.get(l.id) || []).length;
      }

      return {
        ...campaign,
        locationCount: campLocs.length,
        boothCount: totalBooths,
        setupProgress: 100,
        isFullyConfigured: true,
      };
    }

    // Calculate progress for DRAFT
    let progress = 0;

    // Weight 1: Info (20%)
    if (campaign.title && campaign.companyName && campaign.brandName && campaign.startDate && campaign.endDate) {
      progress += 20;
    }

    const campBooths: BoothSummary[] = [];
    let emptyLocations = 0;

    for (const loc of campLocs) {
      const bList = boothsByLocation.get(loc.id) || [];
      if (bList.length === 0) emptyLocations++;
      campBooths.push(...bList);
    }

    const locationCount = campLocs.length;
    const boothCount = campBooths.length;

    // Weight 2: Structure (25%)
    if (locationCount > 0 && emptyLocations === 0 && boothCount > 0) {
      progress += 25;
    } else if (locationCount > 0) {
      progress += 10;
    }

    // Weight 3: Checklist (25%)
    if (boothCount > 0) {
      const boothsWithChecklist = campBooths.filter(
        (b) => (checklistCountsByBooth.get(b.id) || 0) > 0
      ).length;
      progress += Math.round((boothsWithChecklist / boothCount) * 25);
    }

    // Weight 4: Personnel (30%)
    if (boothCount > 0) {
      const boothsFullyStaffed = campBooths.filter(
        (b) => supervisorAssignments.has(b.id) && approverAssignments.has(b.id)
      ).length;
      progress += Math.round((boothsFullyStaffed / boothCount) * 30);
    }

    const finalProgress = Math.min(progress, 100);

    return {
      ...campaign,
      locationCount,
      boothCount,
      setupProgress: finalProgress,
      isFullyConfigured: finalProgress === 100,
    };
  });
}

export async function getManagedCampaignsWithProgressUseCase(): Promise<CampaignWithProgress[]> {
  const campaigns = await getManagedCampaignsUseCase();
  if (campaigns.length === 0) return [];

  const supabase = await createServerSupabaseClient();
  const campaignIds = campaigns.map((c) => c.id);
  const campaignChunks = chunkArray(campaignIds, BATCH_CHUNK_SIZE);

  // 1. Fetch locations and booths in parallel via inner join on locations.campaign_id
  const [locationChunks, boothChunks] = await Promise.all([
    Promise.all(
      campaignChunks.map((chunkIds) =>
        fetchAllRows<LocationSummary>('locations', (from, to) =>
          supabase
            .from('locations')
            .select('id, campaign_id', { count: 'exact' })
            .in('campaign_id', chunkIds)
            .order('id', { ascending: true })
            .range(from, to)
        )
      )
    ),
    Promise.all(
      campaignChunks.map((chunkIds) =>
        fetchAllRows<BoothSummary>('booths', (from, to) =>
          supabase
            .from('booths')
            .select('id, location_id, locations!inner(campaign_id)', { count: 'exact' })
            .in('locations.campaign_id', chunkIds)
            .order('id', { ascending: true })
            .range(from, to)
        )
      )
    ),
  ]);

  const locations = locationChunks.flat();
  const booths: BoothSummary[] = boothChunks.flat().map((b) => ({
    id: b.id,
    location_id: b.location_id,
  }));

  // 2. Fetch checklist items and assignments only for booths belonging to DRAFT campaigns
  const draftBoothIds = collectDraftBoothIds(campaigns, locations, booths);
  const checklistCountsByBooth = new Map<string, number>();
  const supervisorAssignments = new Set<string>();
  const approverAssignments = new Set<string>();

  if (draftBoothIds.length > 0) {
    const draftBoothChunks = chunkArray(draftBoothIds, BATCH_CHUNK_SIZE);
    const [checklistChunks, supResults, appResults] = await Promise.all([
      Promise.all(
        draftBoothChunks.map((chunkIds) =>
          fetchAllRows<{ booth_id: string }>('checklist_items', (from, to) =>
            supabase
              .from('checklist_items')
              .select('booth_id', { count: 'exact' })
              .in('booth_id', chunkIds)
              .order('id', { ascending: true })
              .range(from, to)
          )
        )
      ),
      Promise.all(
        draftBoothChunks.map((chunkIds) =>
          supabase.from('booth_supervisor_assignments').select('booth_id').in('booth_id', chunkIds)
        )
      ),
      Promise.all(
        draftBoothChunks.map((chunkIds) =>
          supabase.from('booth_approver_assignments').select('booth_id').in('booth_id', chunkIds)
        )
      ),
    ]);

    for (const item of checklistChunks.flat()) {
      checklistCountsByBooth.set(item.booth_id, (checklistCountsByBooth.get(item.booth_id) || 0) + 1);
    }

    for (const { data: supData, error: supErr } of supResults) {
      if (supErr) throw new Error(supErr.message);
      for (const s of supData ?? []) {
        supervisorAssignments.add(s.booth_id);
      }
    }

    for (const { data: appData, error: appErr } of appResults) {
      if (appErr) throw new Error(appErr.message);
      for (const a of appData ?? []) {
        approverAssignments.add(a.booth_id);
      }
    }
  }

  return buildManagedCampaignsWithProgress({
    campaigns,
    locations,
    booths,
    checklistCountsByBooth,
    supervisorAssignments,
    approverAssignments,
  });
}
