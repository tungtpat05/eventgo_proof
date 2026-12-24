import { createAdminSupabaseClient } from '@/infrastructure/supabase/server';
import {
  BATCH_CHUNK_SIZE,
  chunkArray,
  fetchAllChunkRows,
} from '@/infrastructure/supabase/pagination';
import { requireCampaignManager } from '@/application/authorization/campaign-access';
import { getCampaignDetailsUseCase } from './get-campaign-details';
import { validateCampaignActivationUseCase } from './validate-campaign-activation';
import { resolveEffectivePlanTier } from '@/application/use-cases/subscriptions/subscription-summary';
import { CHECKLIST_TEMPLATE_PRESETS, ChecklistTemplatePreset } from '@/domain/constants/checklist-templates';
import { Campaign, Location, Booth, ChecklistItem, CampaignMember } from '@/domain/entities';
import { CampaignRole, CampaignStatus, CampaignMemberStatus, CampaignInviteStatus, SubscriptionPlanTier } from '@/domain/enums';
import { SupabaseSubscriptionRepository } from '@/infrastructure/repositories/supabase-subscription-repository';
import type { Database } from '@/types/database.types';

type LocationRow = Database['public']['Tables']['locations']['Row'];
type BoothRow = Database['public']['Tables']['booths']['Row'];
type ChecklistItemRow = Database['public']['Tables']['checklist_items']['Row'];
type BoothWithLocationJoinRow = BoothRow & { locations?: unknown };
type DbChecklistTemplateRow = Database['public']['Tables']['checklist_templates']['Row'] & {
  items?: Database['public']['Tables']['checklist_template_items']['Row'][] | null;
};
type ProfileSummary = Pick<
  Database['public']['Tables']['profiles']['Row'],
  'id' | 'full_name' | 'email' | 'avatar_url' | 'phone'
>;
type WizardBoothItem = CampaignWizardData['locations'][number]['booths'][number];

export interface QuotaWave2Result {
  planTier: SubscriptionPlanTier;
  activeCount: number;
  failed: boolean;
}

export function buildQuotaWave2Result(
  sub: { plan?: SubscriptionPlanTier; status?: string | null; expiresAt?: Date | string | null } | null,
  activeCountRes: { count: number | null; error: { message: string } | null },
  nowMs: number = Date.now()
): QuotaWave2Result {
  const planTier = resolveEffectivePlanTier(
    sub
      ? {
          plan: sub.plan ?? null,
          status: sub.status ?? null,
          expiresAt: sub.expiresAt ?? null,
        }
      : null,
    nowMs
  );
  if (activeCountRes.error || activeCountRes.count === null) {
    return {
      planTier,
      activeCount: 0,
      failed: true,
    };
  }

  return {
    planTier,
    activeCount: activeCountRes.count,
    failed: false,
  };
}

export function computeSubscriptionQuota(params: {
  campaignStatus: CampaignStatus;
  quotaWave2: QuotaWave2Result | null;
  planConfig: { name: string; maxActiveCampaigns: number } | null;
}): SubscriptionQuota | undefined {
  const { campaignStatus, quotaWave2, planConfig } = params;
  if (!quotaWave2 || quotaWave2.failed || !planConfig) {
    return undefined;
  }

  const activeNum = quotaWave2.activeCount;
  const isAlreadyActive = campaignStatus === CampaignStatus.ACTIVE;
  const isAtQuota = !isAlreadyActive && activeNum >= planConfig.maxActiveCampaigns;

  return {
    tier: quotaWave2.planTier,
    planName: planConfig.name,
    maxActiveCampaigns: planConfig.maxActiveCampaigns,
    activeCampaignCount: activeNum,
    remainingSlots: Math.max(0, planConfig.maxActiveCampaigns - activeNum),
    isAtQuotaLimit: isAtQuota,
  };
}

async function fetchActiveChecklistTemplates(
  supabase: ReturnType<typeof createAdminSupabaseClient>
): Promise<ChecklistTemplatePreset[]> {
  try {
    const { data: dbTemplates } = await supabase
      .from('checklist_templates')
      .select('*, items:checklist_template_items(*)')
      .eq('is_active', true);

    if (dbTemplates && dbTemplates.length > 0) {
      return (dbTemplates as unknown as DbChecklistTemplateRow[]).map((t) => ({
        id: t.id,
        code: t.code,
        name: t.name,
        description: t.description || '',
        items: (t.items || []).map((it) => ({
          title: it.title,
          description: it.description || '',
          category: it.category,
          isRequired: it.is_required,
          orderIndex: it.order_index,
        })),
      }));
    }
  } catch {
    // Non-blocking fallback to static presets
  }
  return CHECKLIST_TEMPLATE_PRESETS;
}

async function settleRows<T>(
  promise: Promise<T[]>
): Promise<{ rows: T[]; error: Error | null }> {
  try {
    return { rows: await promise, error: null };
  } catch (err: unknown) {
    return { rows: [], error: err instanceof Error ? err : new Error(String(err)) };
  }
}

export interface SubscriptionQuota {
  tier: SubscriptionPlanTier;
  planName: string;
  maxActiveCampaigns: number;
  activeCampaignCount: number;
  remainingSlots: number;
  isAtQuotaLimit: boolean;
}

export interface WizardPersonnelOption extends CampaignMember {
  isPending?: boolean;
  inviteId?: string;
}

export interface CampaignPersonnelItem {
  id: string; // memberId hoặc `invite_${inviteId}`
  rawId: string; // UUID gốc
  isPending: boolean;
  role: CampaignRole;
  status: 'ACTIVE' | 'PENDING' | 'REVOKED';
  email: string;
  fullName: string;
  avatarUrl: string | null;
  createdAt: Date;
  assignedBooths: {
    boothId: string;
    boothName: string;
    boothCode?: string | null;
    locationId: string;
    locationName: string;
    role: 'SUPERVISOR' | 'APPROVER';
  }[];
}

export interface PersonnelStaffingStats {
  totalBoothsCount: number;
  fullyStaffedActiveCount: number;
  pendingStaffedCount: number;
  missingStaffCount: number;
  totalPersonnelCount: number;
  activePersonnelCount: number;
  pendingPersonnelCount: number;
}

export interface CampaignWizardData {
  campaign: Campaign;
  locations: (Location & {
    booths: (Booth & {
      checklistItems: ChecklistItem[];
      isInheritedSupervisor?: boolean;
      isSupervisorPending?: boolean;
      isApproverPending?: boolean;
    })[];
  })[];
  allBooths: {
    id: string;
    name: string;
    code?: string | null;
    locationId: string;
    locationName: string;
    checklistCount: number;
    supervisorName?: string | null;
    approverName?: string | null;
    supervisorMemberId?: string | null;
    approverMemberId?: string | null;
    isSupervisorPending?: boolean;
    isApproverPending?: boolean;
  }[];
  supervisors: WizardPersonnelOption[];
  approvers: WizardPersonnelOption[];
  personnelList: CampaignPersonnelItem[];
  staffingStats: PersonnelStaffingStats;
  templates: ChecklistTemplatePreset[];
  readiness: {
    canActivate: boolean;
    errors: string[];
    warnings: string[];
    stats: {
      totalLocations: number;
      totalBooths: number;
      boothsWithChecklist: number;
      boothsWithSupervisor: number;
      boothsWithApprover: number;
      boothsFullyStaffed: number;
      boothsWithPendingStaff: number;
    };
  };
  subscriptionQuota?: SubscriptionQuota;
}


export async function getCampaignWizardDataUseCase(campaignId: string): Promise<CampaignWizardData | null> {
  // Wave 1: Authorize manager and load campaign details concurrently
  const [, campaign] = await Promise.all([
    requireCampaignManager(campaignId),
    getCampaignDetailsUseCase(campaignId),
  ]);
  if (!campaign) return null;

  const supabase = createAdminSupabaseClient();
  const ownerId = campaign.createdBy;
  const subRepo = ownerId ? new SupabaseSubscriptionRepository() : null;

  // Wave 2: Load all campaign-scoped collections, templates, readiness, and subscription state concurrently
  const [
    locationsRes,
    boothsRes,
    membersRes,
    invitesRes,
    templates,
    readinessResult,
    quotaWave2,
  ] = await Promise.all([
    settleRows(
      fetchAllChunkRows<LocationRow>('locations', (from, to) =>
        supabase
          .from('locations')
          .select('*', { count: 'exact' })
          .eq('campaign_id', campaignId)
          .order('name', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
      )
    ),
    settleRows(
      fetchAllChunkRows<BoothWithLocationJoinRow>('booths', (from, to) =>
        supabase
          .from('booths')
          .select('*, locations!inner(campaign_id)', { count: 'exact' })
          .eq('locations.campaign_id', campaignId)
          .order('name', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
      )
    ),
    supabase
      .from('campaign_members')
      .select('*')
      .eq('campaign_id', campaignId)
      .eq('status', CampaignMemberStatus.ACTIVE),
    supabase
      .from('campaign_invites')
      .select('*')
      .eq('campaign_id', campaignId)
      .eq('status', CampaignInviteStatus.PENDING),
    fetchActiveChecklistTemplates(supabase),
    validateCampaignActivationUseCase(campaignId).catch((err: unknown) => ({
      canActivate: false,
      errors: [err instanceof Error ? err.message : 'Chưa thể kích hoạt'],
    })),
    ownerId && subRepo
      ? Promise.all([
          subRepo.getByUserId(ownerId),
          supabase
            .from('campaigns')
            .select('*', { count: 'exact', head: true })
            .eq('created_by', ownerId)
            .eq('status', CampaignStatus.ACTIVE),
        ])
          .then(([sub, activeCountRes]): QuotaWave2Result =>
            buildQuotaWave2Result(sub, activeCountRes)
          )
          .catch((): QuotaWave2Result => ({
            planTier: SubscriptionPlanTier.FREE,
            activeCount: 0,
            failed: true,
          }))
      : Promise.resolve(null),
  ]);

  if (locationsRes.error) throw new Error(`Lỗi tải danh sách địa điểm: ${locationsRes.error.message}`);
  if (boothsRes.error) throw new Error(`Lỗi tải danh sách gian hàng: ${boothsRes.error.message}`);
  if (membersRes.error) throw new Error(`Lỗi tải danh sách thành viên: ${membersRes.error.message}`);
  if (invitesRes.error) throw new Error(`Lỗi tải danh sách lời mời: ${invitesRes.error.message}`);

  const locRows = locationsRes.rows;
  const boothRows: BoothRow[] = boothsRes.rows.map((row) => {
    const boothCopy: BoothWithLocationJoinRow = { ...row };
    delete boothCopy.locations;
    return boothCopy;
  });
  const boothIds = boothRows.map((b) => b.id);
  const rawMembers = membersRes.data || [];
  const invitesData = invitesRes.data || [];
  const userIds = Array.from(new Set(rawMembers.map((m) => m.user_id).filter(Boolean)));

  const boothChunks = chunkArray(boothIds, BATCH_CHUNK_SIZE);
  const userChunks = chunkArray(userIds, BATCH_CHUNK_SIZE);
  const planTier = quotaWave2 && !quotaWave2.failed ? quotaWave2.planTier : null;

  // Wave 3: Load chunked/paginated booth details, profiles, and plan config concurrently
  const [checklistRes, supResults, appResults, profileResults, planConfig] = await Promise.all([
    boothChunks.length > 0
      ? settleRows(
          Promise.all(
            boothChunks.map((chunkIds) =>
              fetchAllChunkRows<ChecklistItemRow>('checklist_items', (from, to) =>
                supabase
                  .from('checklist_items')
                  .select('*', { count: 'exact' })
                  .in('booth_id', chunkIds)
                  .order('order_index', { ascending: true })
                  .order('id', { ascending: true })
                  .range(from, to)
              )
            )
          ).then((chunks) => chunks.flat())
        )
      : Promise.resolve({ rows: [] as ChecklistItemRow[], error: null as Error | null }),
    boothChunks.length > 0
      ? Promise.all(
          boothChunks.map((chunkIds) =>
            supabase.from('booth_supervisor_assignments').select('*').in('booth_id', chunkIds)
          )
        )
      : Promise.resolve([]),
    boothChunks.length > 0
      ? Promise.all(
          boothChunks.map((chunkIds) =>
            supabase.from('booth_approver_assignments').select('*').in('booth_id', chunkIds)
          )
        )
      : Promise.resolve([]),
    userChunks.length > 0
      ? Promise.all(
          userChunks.map((chunkIds) =>
            supabase
              .from('profiles')
              .select('id, full_name, email, avatar_url, phone')
              .in('id', chunkIds)
          )
        )
      : Promise.resolve([]),
    planTier && subRepo
      ? subRepo.getPlanConfigByTier(planTier).catch(() => null)
      : Promise.resolve(null),
  ]);

  if (checklistRes.error) throw new Error(`Lỗi tải danh sách checklist: ${checklistRes.error.message}`);
  for (const res of supResults) {
    if (res.error) throw new Error(`Lỗi tải phân công giám sát viên: ${res.error.message}`);
  }
  for (const res of appResults) {
    if (res.error) throw new Error(`Lỗi tải phân công người duyệt: ${res.error.message}`);
  }
  for (const res of profileResults) {
    if (res.error) throw new Error(`Lỗi tải thông tin thành viên: ${res.error.message}`);
  }

  const checklistRows = checklistRes.rows;
  const supAssignments = supResults.flatMap((res) => res.data || []);
  const appAssignments = appResults.flatMap((res) => res.data || []);

  const profileMap = new Map<string, ProfileSummary>();
  profileResults.forEach((res) => {
    (res.data || []).forEach((p) => profileMap.set(p.id, p));
  });

  const activeMembers: WizardPersonnelOption[] = rawMembers.map((m) => {
    const profile = profileMap.get(m.user_id);
    return {
      id: m.id,
      campaignId: m.campaign_id,
      userId: m.user_id,
      role: m.role as CampaignRole,
      status: m.status,
      isPending: false,
      fullName: profile?.full_name || 'Thành viên',
      email: profile?.email || '',
      avatarUrl: profile?.avatar_url || null,
      createdAt: new Date(m.created_at),
      updatedAt: new Date(m.updated_at),
    };
  });

  const pendingMembers: WizardPersonnelOption[] = invitesData.map((inv) => ({
    id: `invite_${inv.id}`,
    inviteId: inv.id,
    campaignId: inv.campaign_id,
    userId: '',
    role: inv.role as CampaignRole,
    status: CampaignMemberStatus.ACTIVE,
    isPending: true,
    fullName: inv.email,
    email: inv.email,
    avatarUrl: null,
    createdAt: new Date(inv.created_at),
    updatedAt: new Date(inv.created_at),
  }));

  const allPersonnel = [...activeMembers, ...pendingMembers];
  const personnelMap = new Map<string, WizardPersonnelOption>();
  allPersonnel.forEach((m) => personnelMap.set(m.id, m));

  const supervisors = allPersonnel.filter((m) => m.role === CampaignRole.SUPERVISOR);
  const approvers = allPersonnel.filter((m) => m.role === CampaignRole.APPROVER);

  // Map checklists to booths
  const checklistsByBooth = new Map<string, ChecklistItem[]>();
  checklistRows.forEach((c) => {
    const list = checklistsByBooth.get(c.booth_id) || [];
    list.push({
      id: c.id,
      boothId: c.booth_id,
      title: c.title,
      description: c.description,
      category: c.category,
      isRequired: c.is_required,
      orderIndex: c.order_index,
      createdAt: new Date(c.created_at),
      updatedAt: new Date(c.updated_at),
    });
    checklistsByBooth.set(c.booth_id, list);
  });

  // Map assignments to booths (Hỗ trợ cả member_id và invite_id)
  const supByBooth = new Map<string, string>();
  supAssignments.forEach((s) => {
    const key = s.supervisor_member_id || (s.supervisor_invite_id ? `invite_${s.supervisor_invite_id}` : null);
    if (key) supByBooth.set(s.booth_id, key);
  });

  const appByBooth = new Map<string, string>();
  appAssignments.forEach((a) => {
    const key = a.approver_member_id || (a.approver_invite_id ? `invite_${a.approver_invite_id}` : null);
    if (key) appByBooth.set(a.booth_id, key);
  });

  // Map booths to locations
  const boothsByLocation = new Map<string, WizardBoothItem[]>();
  const allBoothsFormatted: CampaignWizardData['allBooths'] = [];

  const locMap = new Map<string, string>();
  locRows.forEach((l) => locMap.set(l.id, l.name));

  boothRows.forEach((b) => {
    const items = checklistsByBooth.get(b.id) || [];
    const supKey = supByBooth.get(b.id) || null;
    const supMember = supKey ? personnelMap.get(supKey) : null;
    const appKey = appByBooth.get(b.id) || null;
    const appMember = appKey ? personnelMap.get(appKey) : null;

    const parentLoc = locRows.find((l) => l.id === b.location_id);
    const locDefaultSupId = parentLoc?.default_supervisor_member_id ?? null;
    const isInherited = Boolean(locDefaultSupId && supKey === locDefaultSupId);

    const boothObj: WizardBoothItem = {
      id: b.id,
      locationId: b.location_id,
      name: b.name,
      code: b.code,
      description: b.description,
      deadline: b.deadline ? new Date(b.deadline) : null,
      supervisorMemberId: supKey,
      supervisorName: supMember ? supMember.fullName : null,
      isSupervisorPending: supMember?.isPending || false,
      isInheritedSupervisor: isInherited,
      approverMemberId: appKey,
      approverName: appMember ? appMember.fullName : null,
      isApproverPending: appMember?.isPending || false,
      checklistCount: items.length,
      checklistItems: items,
      createdAt: new Date(b.created_at),
      updatedAt: new Date(b.updated_at),
    };

    const locList = boothsByLocation.get(b.location_id) || [];
    locList.push(boothObj);
    boothsByLocation.set(b.location_id, locList);

    allBoothsFormatted.push({
      id: b.id,
      name: b.name,
      code: b.code,
      locationId: b.location_id,
      locationName: locMap.get(b.location_id) || 'Không rõ',
      checklistCount: items.length,
      supervisorMemberId: supKey,
      supervisorName: supMember ? supMember.fullName : null,
      isSupervisorPending: supMember?.isPending || false,
      approverMemberId: appKey,
      approverName: appMember ? appMember.fullName : null,
      isApproverPending: appMember?.isPending || false,
    });
  });

  // Construct structured locations
  const structuredLocations = locRows.map((l) => {
    const childBooths = boothsByLocation.get(l.id) || [];
    const defaultSupId = l.default_supervisor_member_id || null;
    const defaultSup = defaultSupId ? personnelMap.get(defaultSupId) : null;

    return {
      id: l.id,
      campaignId: l.campaign_id,
      name: l.name,
      address: l.address,
      city: l.city,
      deadline: l.deadline ? new Date(l.deadline) : null,
      defaultSupervisorMemberId: defaultSupId,
      defaultSupervisorName: defaultSup ? defaultSup.fullName : null,
      booths: childBooths,
      createdAt: new Date(l.created_at),
      updatedAt: new Date(l.updated_at),
    };
  });

  // Readiness stats & Warnings
  let boothsWithChecklist = 0;
  let boothsWithSupervisor = 0;
  let boothsWithApprover = 0;
  let boothsFullyStaffed = 0;
  let boothsWithPendingStaff = 0;

  allBoothsFormatted.forEach((b) => {
    if (b.checklistCount > 0) boothsWithChecklist++;
    if (b.supervisorName) boothsWithSupervisor++;
    if (b.approverName) boothsWithApprover++;
    if (b.supervisorName && b.approverName) boothsFullyStaffed++;
    if (b.isSupervisorPending || b.isApproverPending) boothsWithPendingStaff++;
  });

  const warnings: string[] = [];
  if (boothsWithPendingStaff > 0) {
    warnings.push(
      `Có ${boothsWithPendingStaff} gian hàng đang được phân công cho nhân sự chưa kích hoạt tài khoản Google. Các gian hàng này sẽ tạm khóa tính năng nộp bằng chứng cho đến khi nhân sự đăng nhập chấp nhận lời mời.`
    );
  }

  // Subscription Quota Calculation
  const subscriptionQuota = computeSubscriptionQuota({
    campaignStatus: campaign.status,
    quotaWave2,
    planConfig,
  });

  // 6. Build bi-directional personnelList and truthful staffingStats
  const personnelList: CampaignPersonnelItem[] = allPersonnel.map((p) => {
    const rawId = p.inviteId || p.id;
    const assignedBooths: CampaignPersonnelItem['assignedBooths'] = [];

    allBoothsFormatted.forEach((b) => {
      if (b.supervisorMemberId === p.id) {
        assignedBooths.push({
          boothId: b.id,
          boothName: b.name,
          boothCode: b.code,
          locationId: b.locationId,
          locationName: b.locationName,
          role: 'SUPERVISOR',
        });
      }
      if (b.approverMemberId === p.id) {
        assignedBooths.push({
          boothId: b.id,
          boothName: b.name,
          boothCode: b.code,
          locationId: b.locationId,
          locationName: b.locationName,
          role: 'APPROVER',
        });
      }
    });

    return {
      id: p.id,
      rawId,
      isPending: p.isPending || false,
      role: p.role,
      status: p.isPending ? 'PENDING' : 'ACTIVE',
      email: p.email,
      fullName: p.fullName,
      avatarUrl: p.avatarUrl || null,
      createdAt: p.createdAt,
      assignedBooths,
    };
  });


  let fullyStaffedActiveCount = 0;
  let pendingStaffedCount = 0;
  let missingStaffCount = 0;

  allBoothsFormatted.forEach((b) => {
    const hasSup = Boolean(b.supervisorMemberId);
    const hasApp = Boolean(b.approverMemberId);

    if (hasSup && hasApp) {
      if (b.isSupervisorPending || b.isApproverPending) {
        pendingStaffedCount++;
      } else {
        fullyStaffedActiveCount++;
      }
    } else {
      missingStaffCount++;
    }
  });

  const staffingStats: PersonnelStaffingStats = {
    totalBoothsCount: allBoothsFormatted.length,
    fullyStaffedActiveCount,
    pendingStaffedCount,
    missingStaffCount,
    totalPersonnelCount: personnelList.length,
    activePersonnelCount: personnelList.filter((p) => !p.isPending).length,
    pendingPersonnelCount: personnelList.filter((p) => p.isPending).length,
  };

  return {
    campaign,
    locations: structuredLocations,
    allBooths: allBoothsFormatted,
    supervisors,
    approvers,
    personnelList,
    staffingStats,
    templates,
    readiness: {
      canActivate: readinessResult.canActivate,
      errors: readinessResult.errors,
      warnings,
      stats: {
        totalLocations: structuredLocations.length,
        totalBooths: allBoothsFormatted.length,
        boothsWithChecklist,
        boothsWithSupervisor,
        boothsWithApprover,
        boothsFullyStaffed,
        boothsWithPendingStaff,
      },
    },
    subscriptionQuota,
  };
}

