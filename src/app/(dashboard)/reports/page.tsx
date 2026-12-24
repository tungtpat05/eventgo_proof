import React from 'react';
import { getCampaignsUseCase } from '@/application/use-cases/campaigns/get-campaigns';
import { Location } from '@/domain/entities';
import { ApprovalAction, ChecklistCategory, SubmissionStatus } from '@/domain/enums';
import { ReportView } from '@/features/reports/components/report-view';
import {
  buildReportDetails,
  type ReportApprovalHistoryInput,
  type ReportBoothApproverAssignmentInput,
  type ReportBoothInput,
  type ReportChecklistItemInput,
  type ReportEvidenceInput,
  type ReportSubmissionInput,
} from '@/features/reports/lib/report-export';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';
import {
  BATCH_CHUNK_SIZE,
  chunkArray,
  fetchAllChunkRows,
} from '@/infrastructure/supabase/pagination';
import { Database } from '@/types/database.types';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

type LocationRow = Database['public']['Tables']['locations']['Row'];

interface BoothQueryRow {
  id: string;
  location_id: string;
  name: string;
  code: string | null;
  deadline: string | null;
}

interface ChecklistItemQueryRow {
  id: string;
  booth_id: string;
  title: string;
  category: ChecklistCategory;
  is_required: boolean;
  order_index: number;
}

interface SubmissionQueryRow {
  id: string;
  booth_id: string;
  checklist_item_id: string;
  assigned_approver_member_id: string | null;
  current_round: number;
  status: SubmissionStatus;
  notes: string | null;
  submitted_at: string | null;
  created_at: string;
}

interface BoothApproverQueryRow {
  booth_id: string;
  approver_member_id: string | null;
}

interface EvidenceQueryRow {
  id: string;
  submission_id: string;
  round_number: number;
  image_url: string;
  thumbnail_url: string | null;
  latitude: number | null;
  longitude: number | null;
  captured_at: string | null;
  created_at: string;
}

interface ApprovalHistoryQueryRow {
  submission_id: string;
  reviewer_id: string;
  action: ApprovalAction;
  created_at: string;
}

interface CampaignMemberProfileJoinRow {
  id: string;
  user_id: string;
  profiles: { full_name: string | null } | Array<{ full_name: string | null }> | null;
}

interface ProfileNameQueryRow {
  id: string;
  full_name: string | null;
}

function extractJoinedFullName(
  profiles: CampaignMemberProfileJoinRow['profiles']
): string | null {
  if (!profiles) return null;
  if (Array.isArray(profiles)) {
    return profiles[0]?.full_name ?? null;
  }
  return profiles.full_name ?? null;
}

function mapLocation(row: LocationRow): Location {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    name: row.name,
    address: row.address,
    city: row.city,
    deadline: row.deadline ? new Date(row.deadline) : null,
    defaultSupervisorMemberId: row.default_supervisor_member_id,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('reports.page');
  return {
    title: t('metaTitle'),
  };
}

interface ReportsPageProps {
  searchParams: Promise<{ campaignId?: string }>;
}

export default async function ReportsPage({ searchParams }: ReportsPageProps) {
  const t = await getTranslations('reports.page');
  const { campaignId } = await searchParams;
  const campaigns = await getCampaignsUseCase();

  const selectedCampaign =
    campaigns.find((c) => c.id === campaignId) || campaigns[0] || null;

  if (!selectedCampaign) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-12 text-center bg-[var(--cust-surface,#ffffff)]">
        <p className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">{t('empty')}</p>
      </div>
    );
  }

  const supabase = await createServerSupabaseClient();
  const [{ data: locationRows, error: locationsError }, boothRows] = await Promise.all([
    supabase
      .from('locations')
      .select('*')
      .eq('campaign_id', selectedCampaign.id)
      .order('name'),
    fetchAllChunkRows<BoothQueryRow>('booths', (from, to) =>
      supabase
        .from('booths')
        .select('id, location_id, name, code, deadline, locations!inner(campaign_id)', {
          count: 'exact',
        })
        .eq('locations.campaign_id', selectedCampaign.id)
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ]);

  if (locationsError) throw new Error(locationsError.message);
  const locations = (locationRows ?? []).map(mapLocation);

  const boothIds = boothRows.map((b) => b.id);

  let checklistRows: ChecklistItemQueryRow[] = [];
  let submissionRows: SubmissionQueryRow[] = [];
  let approverAssignmentRows: BoothApproverQueryRow[] = [];
  let evidenceRows: EvidenceQueryRow[] = [];
  let approvalHistoryRows: ApprovalHistoryQueryRow[] = [];

  if (locations.length > 0 && boothIds.length > 0) {
    const boothChunks = chunkArray(boothIds, BATCH_CHUNK_SIZE);

    const [checklistChunks, submissionChunks, assignmentChunks] = await Promise.all([
      Promise.all(
        boothChunks.map((chunkIds) =>
          fetchAllChunkRows<ChecklistItemQueryRow>('checklist_items', (from, to) =>
            supabase
              .from('checklist_items')
              .select('id, booth_id, title, category, is_required, order_index', {
                count: 'exact',
              })
              .in('booth_id', chunkIds)
              .order('order_index', { ascending: true })
              .order('id', { ascending: true })
              .range(from, to)
          )
        )
      ),
      Promise.all(
        boothChunks.map((chunkIds) =>
          fetchAllChunkRows<SubmissionQueryRow>('submissions', (from, to) =>
            supabase
              .from('submissions')
              .select(
                'id, booth_id, checklist_item_id, assigned_approver_member_id, current_round, status, notes, submitted_at, created_at',
                { count: 'exact' }
              )
              .in('booth_id', chunkIds)
              .order('id', { ascending: true })
              .range(from, to)
          )
        )
      ),
      Promise.all(
        boothChunks.map((chunkIds) =>
          fetchAllChunkRows<BoothApproverQueryRow>('booth_approver_assignments', (from, to) =>
            supabase
              .from('booth_approver_assignments')
              .select('booth_id, approver_member_id', { count: 'exact' })
              .in('booth_id', chunkIds)
              .order('booth_id', { ascending: true })
              .range(from, to)
          )
        )
      ),
    ]);

    checklistRows = checklistChunks.flat();
    submissionRows = submissionChunks.flat();
    approverAssignmentRows = assignmentChunks.flat();

    const submissionIds = submissionRows.map((s) => s.id);
    if (submissionIds.length > 0) {
      const submissionChunksIds = chunkArray(submissionIds, BATCH_CHUNK_SIZE);
      const [evidenceChunks, historyChunks] = await Promise.all([
        Promise.all(
          submissionChunksIds.map((chunkIds) =>
            fetchAllChunkRows<EvidenceQueryRow>('evidence', (from, to) =>
              supabase
                .from('evidence')
                .select(
                  'id, submission_id, round_number, image_url, thumbnail_url, latitude, longitude, captured_at, created_at',
                  { count: 'exact' }
                )
                .in('submission_id', chunkIds)
                .order('id', { ascending: true })
                .range(from, to)
            )
          )
        ),
        Promise.all(
          submissionChunksIds.map((chunkIds) =>
            fetchAllChunkRows<ApprovalHistoryQueryRow>('approval_history', (from, to) =>
              supabase
                .from('approval_history')
                .select('submission_id, reviewer_id, action, created_at', { count: 'exact' })
                .in('submission_id', chunkIds)
                .order('created_at', { ascending: false })
                .order('id', { ascending: false })
                .range(from, to)
            )
          )
        ),
      ]);

      evidenceRows = evidenceChunks.flat();
      approvalHistoryRows = historyChunks.flat();
    }
  }

  const memberIds = new Set<string>();
  for (const s of submissionRows) {
    if (s.assigned_approver_member_id) memberIds.add(s.assigned_approver_member_id);
  }
  for (const a of approverAssignmentRows) {
    if (a.approver_member_id) memberIds.add(a.approver_member_id);
  }

  const reviewerUserIds = new Set<string>();
  for (const h of approvalHistoryRows) {
    if (h.reviewer_id) reviewerUserIds.add(h.reviewer_id);
  }

  const memberProfileNames: Record<string, string> = {};
  const reviewerProfileNames: Record<string, string> = {};

  const [memberChunks, profileChunks] = await Promise.all([
    memberIds.size > 0
      ? Promise.all(
          chunkArray(Array.from(memberIds), BATCH_CHUNK_SIZE).map(async (chunkIds) => {
            const { data, error } = await supabase
              .from('campaign_members')
              .select('id, user_id, profiles!campaign_members_user_id_fkey(full_name)')
              .in('id', chunkIds)
              .returns<CampaignMemberProfileJoinRow[]>();
            if (error) throw new Error(error.message);
            return data ?? [];
          })
        )
      : Promise.resolve<CampaignMemberProfileJoinRow[][]>([]),
    reviewerUserIds.size > 0
      ? Promise.all(
          chunkArray(Array.from(reviewerUserIds), BATCH_CHUNK_SIZE).map(async (chunkIds) => {
            const { data, error } = await supabase
              .from('profiles')
              .select('id, full_name')
              .in('id', chunkIds)
              .returns<ProfileNameQueryRow[]>();
            if (error) throw new Error(error.message);
            return data ?? [];
          })
        )
      : Promise.resolve<ProfileNameQueryRow[][]>([]),
  ]);

  for (const member of memberChunks.flat()) {
    const fullName = extractJoinedFullName(member.profiles);
    if (fullName) {
      memberProfileNames[member.id] = fullName;
    }
  }

  for (const profile of profileChunks.flat()) {
    if (profile.full_name) {
      reviewerProfileNames[profile.id] = profile.full_name;
    }
  }

  const mappedBooths: ReportBoothInput[] = boothRows.map((b) => ({
    id: b.id,
    locationId: b.location_id,
    name: b.name,
    code: b.code,
    deadline: b.deadline,
  }));

  const mappedChecklists: ReportChecklistItemInput[] = checklistRows.map((c) => ({
    id: c.id,
    boothId: c.booth_id,
    title: c.title,
    category: c.category,
    isRequired: c.is_required,
    orderIndex: c.order_index,
  }));

  const mappedSubmissions: ReportSubmissionInput[] = submissionRows.map((s) => ({
    id: s.id,
    boothId: s.booth_id,
    checklistItemId: s.checklist_item_id,
    assignedApproverMemberId: s.assigned_approver_member_id,
    currentRound: s.current_round,
    status: s.status,
    notes: s.notes,
    submittedAt: s.submitted_at,
    createdAt: s.created_at,
  }));

  const mappedEvidence: ReportEvidenceInput[] = evidenceRows.map((e) => ({
    id: e.id,
    submissionId: e.submission_id,
    roundNumber: e.round_number,
    imageUrl: e.image_url,
    thumbnailUrl: e.thumbnail_url,
    latitude: e.latitude,
    longitude: e.longitude,
    capturedAt: e.captured_at,
    createdAt: e.created_at,
  }));

  const mappedHistory: ReportApprovalHistoryInput[] = approvalHistoryRows.map((h) => ({
    submissionId: h.submission_id,
    reviewerId: h.reviewer_id,
    action: h.action,
    createdAt: h.created_at,
  }));

  const mappedAssignments: ReportBoothApproverAssignmentInput[] = approverAssignmentRows.map(
    (a) => ({
      boothId: a.booth_id,
      approverMemberId: a.approver_member_id,
    })
  );

  const { detailRows, locationStats } = buildReportDetails({
    locations,
    booths: mappedBooths,
    checklistItems: mappedChecklists,
    submissions: mappedSubmissions,
    evidence: mappedEvidence,
    approvalHistory: mappedHistory,
    boothApproverAssignments: mappedAssignments,
    memberProfileNames,
    reviewerProfileNames,
  });

  return (
    <ReportView
      campaign={selectedCampaign}
      locations={locations}
      locationStats={locationStats}
      detailRows={detailRows}
    />
  );
}
