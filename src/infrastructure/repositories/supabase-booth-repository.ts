import { Booth } from '@/domain/entities';
import { BoothRepository, BoothWriteInput } from '@/domain/repositories/booth-repository';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';
import {
  BATCH_CHUNK_SIZE,
  chunkArray,
  fetchAllChunkRows,
} from '@/infrastructure/supabase/pagination';
import { SubmissionStatus } from '@/domain/enums';

export type BoothRow = {
  id: string;
  location_id: string;
  name: string;
  code: string | null;
  description: string | null;
  deadline: string | null;
  created_at: string;
  updated_at: string;
};

type SupabaseServerClient = Awaited<ReturnType<typeof createServerSupabaseClient>>;

interface EnrichedBoothQueryRow extends BoothRow {
  booth_supervisor_assignments?: Array<{
    supervisor_member_id: string | null;
    campaign_members?: {
      profiles?: { full_name: string | null } | null;
    } | null;
  }> | null;
  booth_approver_assignments?: Array<{
    approver_member_id: string | null;
    campaign_members?: {
      profiles?: { full_name: string | null } | null;
    } | null;
  }> | null;
}

function incrementCount(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function mapBasicBooth(row: BoothRow): Booth {
  return {
    id: row.id,
    locationId: row.location_id,
    name: row.name,
    code: row.code,
    description: row.description,
    deadline: row.deadline ? new Date(row.deadline) : null,
    supervisorMemberId: null,
    supervisorName: null,
    isSupervisorPending: false,
    approverMemberId: null,
    approverName: null,
    isApproverPending: false,
    checklistCount: 0,
    completedChecklistCount: 0,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

/**
 * Fetches booth rows across arbitrarily many location IDs using chunked PostgREST `in()` queries.
 */
export async function fetchBoothRowsByLocationIds(
  supabase: SupabaseServerClient,
  locationIds: string[]
): Promise<BoothRow[]> {
  if (locationIds.length === 0) return [];

  const rows: BoothRow[] = [];
  for (const locChunk of chunkArray(locationIds, BATCH_CHUNK_SIZE)) {
    const { data: chunkRows, error } = await supabase
      .from('booths')
      .select('*')
      .in('location_id', locChunk)
      .order('created_at', { ascending: true });

    if (error) throw new Error(error.message);
    if (chunkRows && chunkRows.length > 0) {
      rows.push(...chunkRows);
    }
  }

  rows.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  return rows;
}

/**
 * Batch-inserts new booths in chunks of BATCH_CHUNK_SIZE without per-booth enrichment queries.
 */
export async function bulkInsertBooths(
  supabase: SupabaseServerClient,
  booths: BoothWriteInput[]
): Promise<Booth[]> {
  if (booths.length === 0) return [];

  const insertedRows: BoothRow[] = [];
  for (const chunk of chunkArray(booths, BATCH_CHUNK_SIZE)) {
    const { data, error } = await supabase
      .from('booths')
      .insert(
        chunk.map((booth) => ({
          location_id: booth.locationId,
          name: booth.name,
          code: booth.code || null,
          description: booth.description || null,
          deadline: booth.deadline ? booth.deadline.toISOString() : null,
        }))
      )
      .select('*');

    if (error) throw new Error(error.message);
    if (data && data.length > 0) {
      insertedRows.push(...data);
    }
  }

  return insertedRows.map(mapBasicBooth);
}

/**
 * Hydrates raw booth rows with assigned personnel and checklist/submission counts
 * using chunked batch queries (max 200 IDs per PostgREST `in()` filter).
 */
export async function enrichBoothsBatch(
  supabase: SupabaseServerClient,
  rows: BoothRow[]
): Promise<Booth[]> {
  if (rows.length === 0) return [];

  const boothIds = rows.map((row) => row.id);
  const supervisorMap = new Map<string, string>();
  const supervisorPendingSet = new Set<string>();
  const approverMap = new Map<string, string>();
  const approverPendingSet = new Set<string>();
  const memberIds = new Set<string>();
  const checklistCountMap = new Map<string, number>();
  const completedCountMap = new Map<string, number>();

  for (const chunkIds of chunkArray(boothIds, BATCH_CHUNK_SIZE)) {
    const [
      { data: supRows, error: supErr },
      { data: appRows, error: appErr },
      checklistRows,
      submissionRows,
    ] = await Promise.all([
      supabase
        .from('booth_supervisor_assignments')
        .select('booth_id, supervisor_member_id, supervisor_invite_id')
        .in('booth_id', chunkIds),
      supabase
        .from('booth_approver_assignments')
        .select('booth_id, approver_member_id, approver_invite_id')
        .in('booth_id', chunkIds),
      fetchAllChunkRows('checklist_items', (from, to) =>
        supabase
          .from('checklist_items')
          .select('booth_id', { count: 'exact' })
          .in('booth_id', chunkIds)
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchAllChunkRows('submissions', (from, to) =>
        supabase
          .from('submissions')
          .select('booth_id', { count: 'exact' })
          .in('booth_id', chunkIds)
          .eq('status', SubmissionStatus.APPROVED)
          .order('id', { ascending: true })
          .range(from, to)
      ),
    ]);

    if (supErr) throw new Error(supErr.message);
    if (appErr) throw new Error(appErr.message);

    for (const sup of supRows ?? []) {
      if (sup.supervisor_member_id) {
        supervisorMap.set(sup.booth_id, sup.supervisor_member_id);
        memberIds.add(sup.supervisor_member_id);
      } else if (sup.supervisor_invite_id) {
        supervisorPendingSet.add(sup.booth_id);
      }
    }

    for (const app of appRows ?? []) {
      if (app.approver_member_id) {
        approverMap.set(app.booth_id, app.approver_member_id);
        memberIds.add(app.approver_member_id);
      } else if (app.approver_invite_id) {
        approverPendingSet.add(app.booth_id);
      }
    }

    for (const item of checklistRows) {
      incrementCount(checklistCountMap, item.booth_id);
    }

    for (const submission of submissionRows) {
      incrementCount(completedCountMap, submission.booth_id);
    }
  }

  const memberNameMap = new Map<string, string>();
  if (memberIds.size > 0) {
    for (const memberChunk of chunkArray(Array.from(memberIds), BATCH_CHUNK_SIZE)) {
      const { data: members, error: memberErr } = await supabase
        .from('campaign_members')
        .select('id, profiles!campaign_members_user_id_fkey(full_name)')
        .in('id', memberChunk);

      if (memberErr) throw new Error(memberErr.message);

      for (const member of members ?? []) {
        const profile = member.profiles as unknown as { full_name: string | null } | null;
        if (profile?.full_name) {
          memberNameMap.set(member.id, profile.full_name);
        }
      }
    }
  }

  return rows.map((row) => {
    const supervisorMemberId = supervisorMap.get(row.id) ?? null;
    const approverMemberId = approverMap.get(row.id) ?? null;

    return {
      id: row.id,
      locationId: row.location_id,
      name: row.name,
      code: row.code,
      description: row.description,
      deadline: row.deadline ? new Date(row.deadline) : null,
      supervisorMemberId,
      supervisorName: supervisorMemberId ? (memberNameMap.get(supervisorMemberId) ?? null) : null,
      isSupervisorPending: !supervisorMemberId && supervisorPendingSet.has(row.id),
      approverMemberId,
      approverName: approverMemberId ? (memberNameMap.get(approverMemberId) ?? null) : null,
      isApproverPending: !approverMemberId && approverPendingSet.has(row.id),
      checklistCount: checklistCountMap.get(row.id) ?? 0,
      completedChecklistCount: completedCountMap.get(row.id) ?? 0,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  });
}

export class SupabaseBoothRepository implements BoothRepository {
  async findById(id: string): Promise<Booth | null> {
    const supabase = await createServerSupabaseClient();
    const { data: row, error } = await supabase
      .from('booths')
      .select(`
        *,
        booth_supervisor_assignments(
          supervisor_member_id,
          campaign_members!booth_supervisor_assignments_supervisor_member_id_fkey(
            profiles!campaign_members_user_id_fkey(full_name)
          )
        ),
        booth_approver_assignments(
          approver_member_id,
          campaign_members!booth_approver_assignments_approver_member_id_fkey(
            profiles!campaign_members_user_id_fkey(full_name)
          )
        )
      `)
      .eq('id', id)
      .maybeSingle();

    if (error) {
      // Fallback simple query if complex relation naming fails
      const { data: simpleRow, error: simpleError } = await supabase
        .from('booths')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (simpleError) throw new Error(simpleError.message);
      if (!simpleRow) return null;
      const [enriched] = await enrichBoothsBatch(supabase, [simpleRow]);
      return enriched ?? null;
    }

    if (!row) return null;
    return this.mapEnrichedBooth(row as unknown as EnrichedBoothQueryRow);
  }

  async findByLocation(locationId: string): Promise<Booth[]> {
    const supabase = await createServerSupabaseClient();
    const { data: rows, error } = await supabase
      .from('booths')
      .select('*')
      .eq('location_id', locationId)
      .order('created_at', { ascending: true });

    if (error) throw new Error(error.message);
    if (!rows || rows.length === 0) return [];

    return enrichBoothsBatch(supabase, rows);
  }

  async findByCampaign(campaignId: string): Promise<Booth[]> {
    const supabase = await createServerSupabaseClient();
    const { data: locations, error: locError } = await supabase
      .from('locations')
      .select('id')
      .eq('campaign_id', campaignId);

    if (locError) throw new Error(locError.message);
    if (!locations || locations.length === 0) return [];

    const locIds = locations.map((l) => l.id);
    const rows = await fetchBoothRowsByLocationIds(supabase, locIds);
    if (rows.length === 0) return [];

    return enrichBoothsBatch(supabase, rows);
  }

  async save(booth: BoothWriteInput): Promise<Booth> {
    const supabase = await createServerSupabaseClient();

    if (booth.id) {
      const { data, error } = await supabase
        .from('booths')
        .update({
          name: booth.name,
          code: booth.code || null,
          description: booth.description || null,
          deadline: booth.deadline ? booth.deadline.toISOString() : null,
        })
        .eq('id', booth.id)
        .select()
        .single();

      if (error) throw new Error(error.message);
      const [enriched] = await enrichBoothsBatch(supabase, [data]);
      return enriched;
    }

    const { data, error } = await supabase
      .from('booths')
      .insert({
        location_id: booth.locationId,
        name: booth.name,
        code: booth.code || null,
        description: booth.description || null,
        deadline: booth.deadline ? booth.deadline.toISOString() : null,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);
    const [enriched] = await enrichBoothsBatch(supabase, [data]);
    return enriched;
  }

  async bulkSave(booths: BoothWriteInput[]): Promise<Booth[]> {
    if (booths.length === 0) return [];
    const supabase = await createServerSupabaseClient();
    return bulkInsertBooths(supabase, booths);
  }

  async assignPersonnel(
    boothId: string,
    supervisorMemberId?: string | null,
    approverMemberId?: string | null,
    deadline?: Date | null,
    supervisorInviteId?: string | null,
    approverInviteId?: string | null
  ): Promise<void> {
    const supabase = await createServerSupabaseClient();

    let finalSupMemberId = supervisorMemberId;
    let finalSupInviteId = supervisorInviteId;

    // Nếu supervisorMemberId là undefined (không truyền), giữ nguyên phân công Supervisor hiện tại
    if (finalSupMemberId === undefined && finalSupInviteId === undefined) {
      const { data: curSup } = await supabase
        .from('booth_supervisor_assignments')
        .select('supervisor_member_id, supervisor_invite_id')
        .eq('booth_id', boothId)
        .maybeSingle();
      if (curSup) {
        finalSupMemberId = curSup.supervisor_member_id;
        finalSupInviteId = curSup.supervisor_invite_id;
      } else {
        finalSupMemberId = null;
        finalSupInviteId = null;
      }
    } else {
      finalSupMemberId = finalSupMemberId || null;
      finalSupInviteId = finalSupInviteId || null;
      if (finalSupMemberId && finalSupMemberId.startsWith('invite_')) {
        finalSupInviteId = finalSupMemberId.replace('invite_', '');
        finalSupMemberId = null;
      }
    }

    let finalAppMemberId = approverMemberId;
    let finalAppInviteId = approverInviteId;

    // Nếu approverMemberId là undefined (không truyền), giữ nguyên phân công Approver hiện tại
    if (finalAppMemberId === undefined && finalAppInviteId === undefined) {
      const { data: curApp } = await supabase
        .from('booth_approver_assignments')
        .select('approver_member_id, approver_invite_id')
        .eq('booth_id', boothId)
        .maybeSingle();
      if (curApp) {
        finalAppMemberId = curApp.approver_member_id;
        finalAppInviteId = curApp.approver_invite_id;
      } else {
        finalAppMemberId = null;
        finalAppInviteId = null;
      }
    } else {
      finalAppMemberId = finalAppMemberId || null;
      finalAppInviteId = finalAppInviteId || null;
      if (finalAppMemberId && finalAppMemberId.startsWith('invite_')) {
        finalAppInviteId = finalAppMemberId.replace('invite_', '');
        finalAppMemberId = null;
      }
    }

    const { error } = await supabase.rpc('assign_booth_personnel', {
      p_booth_id: boothId,
      p_supervisor_member_id: finalSupMemberId || null,
      p_approver_member_id: finalAppMemberId || null,
      p_deadline: deadline ? deadline.toISOString() : null,
      p_supervisor_invite_id: finalSupInviteId || null,
      p_approver_invite_id: finalAppInviteId || null,
    });

    if (error) {
      // Fallback nếu database chưa chạy migration bổ sung tham số invite_id
      if (
        error.message.includes('p_supervisor_invite_id') ||
        error.message.includes('function') ||
        error.message.includes('parameters')
      ) {
        const { error: fallbackErr } = await supabase.rpc('assign_booth_personnel', {
          p_booth_id: boothId,
          p_supervisor_member_id: finalSupMemberId || null,
          p_approver_member_id: finalAppMemberId || null,
          p_deadline: deadline ? deadline.toISOString() : null,
        });
        if (fallbackErr) throw new Error(fallbackErr.message);
      } else {
        throw new Error(error.message);
      }
    }
  }

  async delete(id: string): Promise<void> {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from('booths').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  private mapEnrichedBooth(row: EnrichedBoothQueryRow): Booth {
    const sup = row.booth_supervisor_assignments?.[0];
    const app = row.booth_approver_assignments?.[0];

    return {
      id: row.id,
      locationId: row.location_id,
      name: row.name,
      code: row.code,
      description: row.description,
      deadline: row.deadline ? new Date(row.deadline) : null,
      supervisorMemberId: sup?.supervisor_member_id || null,
      supervisorName: sup?.campaign_members?.profiles?.full_name || null,
      approverMemberId: app?.approver_member_id || null,
      approverName: app?.campaign_members?.profiles?.full_name || null,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }
}
