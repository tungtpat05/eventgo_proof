import React, { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCampaignDetailsUseCase } from '@/application/use-cases/campaigns/get-campaign-details';
import { computeCampaignBoothStats } from '@/application/use-cases/campaigns/compute-campaign-booth-stats';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { getEffectivePlanTiersForOwnersUseCase } from '@/application/use-cases/subscriptions/plan-entitlement';
import { SupabaseLocationRepository } from '@/infrastructure/repositories/supabase-location-repository';
import { SupabaseCampaignMemberRepository } from '@/infrastructure/repositories/supabase-campaign-member-repository';
import { createAdminSupabaseClient } from '@/infrastructure/supabase/server';
import {
  BATCH_CHUNK_SIZE,
  chunkArray,
  fetchAllChunkRows,
} from '@/infrastructure/supabase/pagination';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';
import {
  Calendar,
  Tag,
  ArrowLeft,
  Building2,
  Sparkles,
} from 'lucide-react';
import { PlanFeature, hasPlanFeature } from '@/domain/entities';
import {
  CampaignRole,
  CampaignStatus,
  SubmissionStatus,
  SubscriptionPlanTier,
} from '@/domain/enums';
import { Badge } from '@/components/ui/badge';
import { CampaignWorkspace } from '@/features/campaigns/components/workspace/campaign-workspace';
import { CustomerCampaignDetailSkeleton } from '@/features/dashboard/components/customer-skeletons';
import { getTranslations, getLocale } from 'next-intl/server';
import { getRoleLabel } from '@/lib/i18n/enum-presenters';

interface CampaignDetailPageProps {
  params: Promise<{ id: string }>;
}

async function CampaignDetailContent({ id }: { id: string }) {
  const [t, tRoles, locale, session] = await Promise.all([
    getTranslations('campaigns.detail'),
    getTranslations('roles'),
    getLocale(),
    getCurrentUserSession(),
  ]);

  let campaign;
  try {
    campaign = await getCampaignDetailsUseCase(id);
  } catch {
    notFound();
  }

  const isManager = campaign.currentUserRole === CampaignRole.MANAGER;
  const isDraft = campaign.status === CampaignStatus.DRAFT;

  const memberRepo = new SupabaseCampaignMemberRepository();
  const [locations, members, invites, history, ownerTierMap] = await Promise.all([
    new SupabaseLocationRepository().findByCampaign(id),
    isManager ? memberRepo.findByCampaign(id) : Promise.resolve([]),
    isManager ? memberRepo.findInvitesByCampaign(id) : Promise.resolve([]),
    isManager ? memberRepo.findHistoryByCampaign(id) : Promise.resolve([]),
    isManager
      ? getEffectivePlanTiersForOwnersUseCase([campaign.createdBy])
      : Promise.resolve(new Map<string, SubscriptionPlanTier>()),
  ]);

  const isSystemAdmin = Boolean(session?.user?.isSystemAdmin);
  const ownerPlanTier = ownerTierMap.get(campaign.createdBy) ?? SubscriptionPlanTier.FREE;
  const canClone =
    isManager &&
    !isSystemAdmin &&
    hasPlanFeature(ownerPlanTier, PlanFeature.CLONE_CAMPAIGN);

  const allBooths = locations.flatMap((l) => l.booths || []);
  const boothIds = allBooths.map((b) => b.id);
  let submissionStatuses: Array<{ status: SubmissionStatus }> = [];

  if (boothIds.length > 0) {
    const supabase = createAdminSupabaseClient();
    const submissionChunks = await Promise.all(
      chunkArray(boothIds, BATCH_CHUNK_SIZE).map((chunkIds) =>
        fetchAllChunkRows<{ status: SubmissionStatus }>('submissions', (from, to) =>
          supabase
            .from('submissions')
            .select('status', { count: 'exact' })
            .in('booth_id', chunkIds)
            .order('id', { ascending: true })
            .range(from, to)
        )
      )
    );
    submissionStatuses = submissionChunks.flat();
  }

  const stats = computeCampaignBoothStats(allBooths, submissionStatuses, isManager);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex items-center gap-2">
        <Link href="/campaigns/managed">
          <Button variant="ghost" size="sm" className="gap-1.5 text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)] text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            {t('backToList')}
          </Button>
        </Link>
      </div>

      {/* Campaign Header Overview Card */}
      <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 sm:p-6 shadow-[var(--cust-shadow-card)]">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              {campaign.brandName && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cust-brand-ink,#18181b)] bg-[var(--cust-brand-tile,#e2f051)] px-2.5 py-0.5 rounded-full">
                  <Tag className="h-3 w-3" />
                  {campaign.brandName}
                </span>
              )}
              <StatusBadge status={campaign.status} />
              <Badge variant="outline" className="text-xs">
                {getRoleLabel(campaign.currentUserRole, tRoles)}
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
              {campaign.title}
            </h1>
            {campaign.description && (
              <p className="mt-2 text-xs sm:text-sm text-[var(--cust-muted,#52525b)] max-w-3xl leading-relaxed">
                {campaign.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isManager && isDraft && (
              <Link href={`/campaigns/${campaign.id}/wizard?step=${campaign.wizardStep || 1}`}>
                <Button size="sm" variant="brand" className="gap-1.5 text-xs font-semibold">
                  <Sparkles className="h-3.5 w-3.5" />
                  {t('wizardButton')}
                </Button>
              </Link>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-6 border-t border-[var(--cust-border,#e4e4e7)] pt-4 text-xs text-[var(--cust-muted,#52525b)]">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            <span>
              {t('scheduleRange', {
                start: formatDate(campaign.startDate, locale),
                end: formatDate(campaign.endDate, locale),
              })}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4" />
            <span>{t('companyLabel', { company: campaign.companyName })}</span>
          </div>
        </div>
      </div>

      {/* Workspace Hub */}
      <CampaignWorkspace
        campaign={campaign}
        locations={locations}
        members={members}
        invites={invites}
        history={history}
        stats={stats}
        isManager={isManager}
        canClone={canClone}
        isSystemAdmin={isSystemAdmin}
      />
    </div>
  );
}

export default async function CampaignDetailPage({ params }: CampaignDetailPageProps) {
  const { id } = await params;

  return (
    <Suspense fallback={<CustomerCampaignDetailSkeleton />}>
      <CampaignDetailContent id={id} />
    </Suspense>
  );
}
