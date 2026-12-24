import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getCampaignDetailsUseCase } from '@/application/use-cases/campaigns/get-campaign-details';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';
import { SupabaseSubmissionRepository } from '@/infrastructure/repositories/supabase-submission-repository';
import { SupabaseChecklistRepository } from '@/infrastructure/repositories/supabase-checklist-repository';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/shared/status-badge';
import { ArrowLeft, Tag, CheckCheck, Clock } from 'lucide-react';
import { ApprovalDetailQueue } from '@/features/approvals/components/approval-detail-queue';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('operations.approvals');
  return {
    title: t('detailMetaTitle'),
  };
}

interface ApprovalDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ApprovalDetailPage({ params }: ApprovalDetailPageProps) {
  const t = await getTranslations('operations.approvals');
  const { id } = await params;
  const session = await getCurrentUserSession();
  if (!session) redirect('/login');

  const supabase = await createServerSupabaseClient();

  let campaign;
  let member;
  try {
    const [fetchedCampaign, memberRes] = await Promise.all([
      getCampaignDetailsUseCase(id),
      supabase
        .from('campaign_members')
        .select('id, role, status')
        .eq('campaign_id', id)
        .eq('user_id', session.user.id)
        .maybeSingle(),
    ]);
    campaign = fetchedCampaign;
    member = memberRes.data;
  } catch {
    notFound();
  }

  if (!member || member.status !== 'ACTIVE' || member.role !== 'APPROVER') {
    notFound();
  }

  // Tìm tất cả booth mà approver này được phân công trong chiến dịch
  const { data: assignments } = await supabase
    .from('booth_approver_assignments')
    .select(`
      booth_id,
      booths(
        id, location_id, name, code, description, deadline, created_at, updated_at,
        locations(id, campaign_id, name, address, city)
      )
    `)
    .eq('approver_member_id', member.id);

  interface AssignedBoothRow {
    id: string;
    location_id: string;
    name: string;
    code: string | null;
    description: string | null;
    deadline: string | null;
    created_at: string;
    updated_at: string;
    locations: {
      id: string;
      campaign_id: string;
      name: string;
      address: string;
      city: string;
    } | null;
  }

  const assignedBooths = (assignments || [])
    .map((a) => {
      const raw = (a as unknown as { booths: AssignedBoothRow | AssignedBoothRow[] | null }).booths;
      return Array.isArray(raw) ? raw[0] ?? null : raw;
    })
    .filter(
      (b): b is AssignedBoothRow & { locations: NonNullable<AssignedBoothRow['locations']> } =>
        Boolean(b && b.locations && b.locations.campaign_id === id)
    );

  const boothIds = assignedBooths.map((b) => b.id);

  const subRepo = new SupabaseSubmissionRepository();
  const checklistRepo = new SupabaseChecklistRepository();

  // Batch load submissions and checklists in parallel for all assigned booths (Eliminates N+1 queries)
  const [allSubmissions, allChecklistItems] = await Promise.all([
    subRepo.findByBooths(boothIds),
    checklistRepo.findByBooths(boothIds),
  ]);

  const checklistMap = new Map(allChecklistItems.map((ci) => [ci.id, ci]));
  const boothMap = new Map<string, AssignedBoothRow & { locations: NonNullable<AssignedBoothRow['locations']> }>(
    assignedBooths.map((b) => [b.id, b])
  );

  // In-memory criteria & booth mapping (Zero extra database queries)
  const enrichedSubmissions = allSubmissions.map((sub) => {
    const assignedBoothObj = boothMap.get(sub.boothId);
    const booth = assignedBoothObj
      ? {
          id: assignedBoothObj.id,
          locationId: assignedBoothObj.location_id,
          name: assignedBoothObj.name,
          code: assignedBoothObj.code,
          description: assignedBoothObj.description,
          deadline: assignedBoothObj.deadline ? new Date(assignedBoothObj.deadline) : null,
          createdAt: new Date(assignedBoothObj.created_at),
          updatedAt: new Date(assignedBoothObj.updated_at),
        }
      : null;
    const checklistItem = checklistMap.get(sub.checklistItemId) || null;
    const location = assignedBoothObj?.locations || null;

    return {
      submission: sub,
      booth,
      boothName: booth?.name || t('defaultBoothName'),
      checklistItem,
      location,
    };
  });

  const pendingList = enrichedSubmissions.filter((s) => s.submission.status === 'SUBMITTED');

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/campaigns/approvals">
          <Button variant="ghost" size="sm" className="gap-1.5 text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]">
            <ArrowLeft className="h-4 w-4" />
            {t('btnBackToApprovals')}
          </Button>
        </Link>
      </div>

      {/* Campaign Banner Header */}
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 sm:p-6 shadow-[var(--cust-shadow-card)]">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cust-fg,#18181b)] bg-[var(--cust-surface-2,#f1f1f3)] px-2.5 py-0.5 rounded-full">
                <Tag className="h-3 w-3 text-[var(--cust-muted,#52525b)]" />
                {campaign.brandName}
              </span>
              <StatusBadge status={campaign.status} />
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                <CheckCheck className="h-3 w-3" /> {t('roleBadge')}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">{campaign.title}</h1>
            <p className="mt-1 text-xs text-[var(--cust-muted,#52525b)]">
              {t('detailAssignedBooths', { count: assignedBooths.length })}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold tabular-nums">
              <Clock className="h-4 w-4 text-amber-700" />
              <span>{t('pendingSubmissionsBadge', { count: pendingList.length })}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filterable, Searchable, Paginated Approval Detail Queue */}
      <ApprovalDetailQueue
        campaignId={campaign.id}
        submissions={enrichedSubmissions}
      />
    </div>
  );
}
