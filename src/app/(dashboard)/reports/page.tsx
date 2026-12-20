import React from 'react';
import { getCampaignsUseCase } from '@/application/use-cases/campaigns/get-campaigns';
import { Location } from '@/domain/entities';
import { SubmissionStatus } from '@/domain/enums';
import { ReportView, LocationAuditStat } from '@/features/reports/components/report-view';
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
    fetchAllChunkRows<{ id: string; location_id: string }>('booths', (from, to) =>
      supabase
        .from('booths')
        .select('id, location_id, locations!inner(campaign_id)', { count: 'exact' })
        .eq('locations.campaign_id', selectedCampaign.id)
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ]);

  if (locationsError) throw new Error(locationsError.message);
  const locations = (locationRows ?? []).map(mapLocation);

  // Calculate real audit criteria and completion status for each location
  const locationStats: Record<string, LocationAuditStat> = {};

  if (locations.length > 0) {
    const boothList = boothRows.map((b) => ({ id: b.id, location_id: b.location_id }));
    const boothIds = boothList.map((b) => b.id);
    const boothToLocation = new Map(boothList.map((b) => [b.id, b.location_id]));

    const checklistCounts: Record<string, number> = {};
    const approvedCounts: Record<string, number> = {};
    const boothCounts: Record<string, number> = {};

    for (const booth of boothList) {
      boothCounts[booth.location_id] = (boothCounts[booth.location_id] || 0) + 1;
    }

    if (boothIds.length > 0) {
      const boothChunks = chunkArray(boothIds, BATCH_CHUNK_SIZE);
      const [checklistChunks, approvedSubmissionChunks] = await Promise.all([
        Promise.all(
          boothChunks.map((chunkIds) =>
            fetchAllChunkRows<{ booth_id: string }>('checklist_items', (from, to) =>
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
          boothChunks.map((chunkIds) =>
            fetchAllChunkRows<{ booth_id: string }>('submissions', (from, to) =>
              supabase
                .from('submissions')
                .select('booth_id', { count: 'exact' })
                .in('booth_id', chunkIds)
                .eq('status', SubmissionStatus.APPROVED)
                .order('id', { ascending: true })
                .range(from, to)
            )
          )
        ),
      ]);

      for (const c of checklistChunks.flat()) {
        const locId = boothToLocation.get(c.booth_id);
        if (locId) {
          checklistCounts[locId] = (checklistCounts[locId] || 0) + 1;
        }
      }

      for (const s of approvedSubmissionChunks.flat()) {
        const locId = boothToLocation.get(s.booth_id);
        if (locId) {
          approvedCounts[locId] = (approvedCounts[locId] || 0) + 1;
        }
      }
    }

    for (const loc of locations) {
      locationStats[loc.id] = {
        totalChecklists: checklistCounts[loc.id] || 0,
        approvedCount: approvedCounts[loc.id] || 0,
        boothCount: boothCounts[loc.id] || 0,
      };
    }
  }

  return <ReportView campaign={selectedCampaign} locations={locations} locationStats={locationStats} />;
}
