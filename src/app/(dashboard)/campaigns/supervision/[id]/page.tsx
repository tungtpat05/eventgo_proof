import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getCampaignDetailsUseCase } from '@/application/use-cases/campaigns/get-campaign-details';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';
import { SupabaseChecklistRepository } from '@/infrastructure/repositories/supabase-checklist-repository';
import { SupabaseSubmissionRepository } from '@/infrastructure/repositories/supabase-submission-repository';
import { ChecklistItem, Submission } from '@/domain/entities';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/shared/status-badge';
import { ArrowLeft, Tag, ScanEye, Store } from 'lucide-react';
import { BoothSupervisionCard } from '@/features/supervision/components/booth-supervision-card';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('operations.supervision');
  return {
    title: t('detailMetaTitle'),
  };
}

interface SupervisionDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function SupervisionDetailPage({ params }: SupervisionDetailPageProps) {
  const { id } = await params;
  const t = await getTranslations('operations.supervision');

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

  if (!member || member.status !== 'ACTIVE' || member.role !== 'SUPERVISOR') {
    notFound();
  }

  // Lấy tất cả booth mà supervisor này được phân công trong campaign
  const { data: assignments } = await supabase
    .from('booth_supervisor_assignments')
    .select(`
      booth_id,
      booths(
        id, location_id, name, code, description, deadline, created_at, updated_at,
        locations(id, campaign_id, name, address, city)
      )
    `)
    .eq('supervisor_member_id', member.id);

  // Lọc chỉ những booth thuộc campaign hiện tại
  const assignedBooths = (assignments || [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((a: any) => a.booths)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((b: any) => b && b.locations && b.locations.campaign_id === id);

  const checklistRepo = new SupabaseChecklistRepository();
  const submissionRepo = new SupabaseSubmissionRepository();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const boothIds = assignedBooths.map((b: any) => b.id);

  // Batch load checklists and submissions for all assigned booths in parallel (Eliminates N+1 queries)
  const [allChecklistItems, allSubmissions] = await Promise.all([
    checklistRepo.findByBooths(boothIds),
    submissionRepo.findByBooths(boothIds),
  ]);

  const checklistsByBooth = new Map<string, ChecklistItem[]>();
  allChecklistItems.forEach((item) => {
    const list = checklistsByBooth.get(item.boothId) || [];
    list.push(item);
    checklistsByBooth.set(item.boothId, list);
  });

  const submissionsByBooth = new Map<string, Submission[]>();
  allSubmissions.forEach((sub) => {
    const list = submissionsByBooth.get(sub.boothId) || [];
    list.push(sub);
    submissionsByBooth.set(sub.boothId, list);
  });

  const supervisorName = session.user.fullName || session.user.email;

  // Map booths from the already joined query in memory (Zero extra database queries)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const boothsWithData = assignedBooths.map((b: any) => ({
    booth: {
      id: b.id,
      locationId: b.location_id,
      name: b.name,
      code: b.code,
      description: b.description,
      deadline: b.deadline ? new Date(b.deadline) : null,
      createdAt: new Date(b.created_at),
      updatedAt: new Date(b.updated_at),
    },
    locationName: b.locations.name,
    locationAddress: `${b.locations.address}, ${b.locations.city}`,
    checklistItems: checklistsByBooth.get(b.id) || [],
    submissions: submissionsByBooth.get(b.id) || [],
  }));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/campaigns/supervision">
          <Button variant="ghost" size="sm" className="gap-1.5 text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)] cursor-pointer">
            <ArrowLeft className="h-4 w-4" />
            {t('btnBackToSupervisionList')}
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
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cust-brand-ink,#18181b)] bg-[var(--cust-brand-tile,#e2f051)] px-2.5 py-0.5 rounded-full">
                <ScanEye className="h-3 w-3" /> {t('roleBadge')}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">{campaign.title}</h1>
            <p className="mt-1 text-xs text-[var(--cust-muted,#52525b)]">
              {t('detailAssignedBooths', { count: boothsWithData.length })}
            </p>
          </div>
        </div>
      </div>

      {/* Danh sách các Booth được phân công */}
      {boothsWithData.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-12 text-center bg-[var(--cust-surface,#ffffff)]">
          <Store className="h-10 w-10 text-[var(--cust-muted,#52525b)]/40 mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">
            {t('emptyBoothsTitle')}
          </h3>
          <p className="text-xs text-[var(--cust-muted,#52525b)] max-w-sm mx-auto mt-1">
            {t('emptyBoothsDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <h2 className="text-base font-bold text-[var(--cust-fg,#18181b)]">
            {t('assignedBoothsHeading', { count: boothsWithData.length })}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {boothsWithData.map((item) => (
              <BoothSupervisionCard
                key={item.booth.id}
                booth={item.booth}
                locationName={item.locationName}
                locationAddress={item.locationAddress}
                checklistItems={item.checklistItems}
                submissions={item.submissions}
                campaignId={campaign.id}
                supervisorName={supervisorName}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
