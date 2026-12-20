import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCampaignDetailsUseCase } from '@/application/use-cases/campaigns/get-campaign-details';
import { SupabaseLocationRepository } from '@/infrastructure/repositories/supabase-location-repository';
import { SupabaseCampaignMemberRepository } from '@/infrastructure/repositories/supabase-campaign-member-repository';
import { createAdminSupabaseClient } from '@/infrastructure/supabase/server';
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
import { CampaignRole, CampaignStatus, SubmissionStatus } from '@/domain/enums';
import { Badge } from '@/components/ui/badge';
import { CampaignWorkspace } from '@/features/campaigns/components/workspace/campaign-workspace';
import { getTranslations, getLocale } from 'next-intl/server';
import { getRoleLabel } from '@/lib/i18n/enum-presenters';

const BATCH_CHUNK_SIZE = 200;
const POSTGREST_PAGE_SIZE = 1000;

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

interface CampaignDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function CampaignDetailPage({ params }: CampaignDetailPageProps) {
  const { id } = await params;
  const t = await getTranslations('campaigns.detail');
  const tRoles = await getTranslations('roles');
  const locale = await getLocale();

  let campaign;
  try {
    campaign = await getCampaignDetailsUseCase(id);
  } catch {
    notFound();
  }

  const isManager = campaign.currentUserRole === CampaignRole.MANAGER;
  const isDraft = campaign.status === CampaignStatus.DRAFT;

  const memberRepo = new SupabaseCampaignMemberRepository();
  const [locations, members, invites, history] = await Promise.all([
    new SupabaseLocationRepository().findByCampaign(id),
    isManager ? memberRepo.findByCampaign(id) : Promise.resolve([]),
    isManager ? memberRepo.findInvitesByCampaign(id) : Promise.resolve([]),
    isManager ? memberRepo.findHistoryByCampaign(id) : Promise.resolve([]),
  ]);

  // Reuse enriched booths from locationRepo.findByCampaign to avoid duplicate queries
  const allBooths = locations.flatMap((l) => l.booths || []);
  const totalBooths = allBooths.length;
  const boothIds = allBooths.map((b) => b.id);
  const missingStaffCount = allBooths.filter(
    (b) => !b.supervisorMemberId || !b.approverMemberId
  ).length;

  let submittedCount = 0;
  let approvedCount = 0;
  let pendingReviewsCount = 0;

  if (boothIds.length > 0) {
    const supabase = createAdminSupabaseClient();
    const submissionChunks = await Promise.all(
      chunkArray(boothIds, BATCH_CHUNK_SIZE).map((chunkIds) =>
        fetchAllRows<{ status: SubmissionStatus }>('submissions', (from, to) =>
          supabase
            .from('submissions')
            .select('status', { count: 'exact' })
            .in('booth_id', chunkIds)
            .order('id', { ascending: true })
            .range(from, to)
        )
      )
    );

    for (const row of submissionChunks.flat()) {
      submittedCount++;
      if (row.status === SubmissionStatus.APPROVED) {
        approvedCount++;
      } else if (row.status === SubmissionStatus.SUBMITTED) {
        pendingReviewsCount++;
      }
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Back button */}
      <div className="flex items-center gap-2">
        <Link href="/campaigns/managed">
          <Button variant="ghost" size="sm" className="gap-1 text-slate-600 text-xs cursor-pointer">
            <ArrowLeft className="h-3.5 w-3.5" />
            {t('backToList')}
          </Button>
        </Link>
      </div>

      {/* Campaign Header Overview Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              {campaign.brandName && (
                <span className="flex items-center gap-1 text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200/60">
                  <Tag className="h-3 w-3" />
                  {campaign.brandName}
                </span>
              )}
              <StatusBadge status={campaign.status} />
              <Badge variant="outline" className="text-xs">
                {getRoleLabel(campaign.currentUserRole, tRoles)}
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{campaign.title}</h1>
            {campaign.description && (
              <p className="mt-2 text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">{campaign.description}</p>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isManager && isDraft && (
              <Link href={`/campaigns/${campaign.id}/wizard?step=${campaign.wizardStep || 1}`}>
                <Button size="sm" className="gap-1.5 text-xs bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer">
                  <Sparkles className="h-3.5 w-3.5" />
                  {t('wizardButton')}
                </Button>
              </Link>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-6 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-slate-400" />
            <span>
              {t('scheduleRange', {
                start: formatDate(campaign.startDate, locale),
                end: formatDate(campaign.endDate, locale),
              })}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-slate-400" />
            <span>{t('companyLabel', { company: campaign.companyName })}</span>
          </div>
        </div>
      </div>

      {/* Workspace Hub (Tabs: Overview, Locations, Team, Approvals) */}
      <CampaignWorkspace
        campaign={campaign}
        locations={locations}
        members={members}
        invites={invites}
        history={history}
        stats={{
          totalBooths,
          submittedCount,
          approvedCount,
          pendingReviewsCount,
          missingStaffCount,
        }}
        isManager={isManager}
      />
    </div>
  );
}
