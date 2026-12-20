import React, { Suspense } from 'react';
import Link from 'next/link';
import { getSupervisionCampaignsUseCase } from '@/application/use-cases/campaigns/get-supervision-campaigns';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScanEye, LayoutDashboard } from 'lucide-react';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SupervisionCampaignList } from '@/features/campaigns/components/supervision-campaign-list';
import { CustomerSupervisionListSkeleton } from '@/features/dashboard/components/customer-skeletons';
import { CampaignRole, CampaignMemberStatus } from '@/domain/enums';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('operations.supervision');
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  };
}

async function SupervisionCampaignsContent() {
  const [session, campaigns, t] = await Promise.all([
    getCurrentUserSession(),
    getSupervisionCampaignsUseCase(),
    getTranslations('operations.supervision'),
  ]);

  const assignedBoothsCountByCampaign: Record<string, number> = {};
  if (session?.user && campaigns.length > 0) {
    const supabase = await createServerSupabaseClient();
    const { data: memberships } = await supabase
      .from('campaign_members')
      .select('id, campaign_id')
      .eq('user_id', session.user.id)
      .eq('role', CampaignRole.SUPERVISOR)
      .eq('status', CampaignMemberStatus.ACTIVE);

    const memberIds = (memberships || []).map((m) => m.id);
    const memberToCampaign = new Map((memberships || []).map((m) => [m.id, m.campaign_id]));

    if (memberIds.length > 0) {
      const { data: assignments } = await supabase
        .from('booth_supervisor_assignments')
        .select('supervisor_member_id, booth_id')
        .in('supervisor_member_id', memberIds);

      (assignments || []).forEach((a) => {
        if (!a.supervisor_member_id) return;
        const campId = memberToCampaign.get(a.supervisor_member_id);
        if (campId) {
          assignedBoothsCountByCampaign[campId] = (assignedBoothsCountByCampaign[campId] || 0) + 1;
        }
      });
    }
  }

  const items = campaigns.map((c) => ({
    ...c,
    assignedBoothsCount: assignedBoothsCountByCampaign[c.id] || 0,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] shrink-0">
              <ScanEye className="h-4.5 w-4.5" />
            </span>
            <span>{t('pageTitle')}</span>
          </h1>
          <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">
            {t('pageSubtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs font-medium">
            {t('assignedCountBadge', { count: campaigns.length })}
          </Badge>
        </div>
      </div>

      {campaigns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-10 sm:p-14 text-center bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)] max-w-2xl mx-auto">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)] mb-4">
            <ScanEye className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-[var(--cust-fg,#18181b)]">{t('emptyTitle')}</h3>
          <p className="text-sm text-[var(--cust-muted,#52525b)] max-w-md mx-auto mt-1.5 leading-relaxed">
            {t('emptyDesc')}
          </p>

          <div className="mt-6 flex items-center justify-center">
            <Link href="/dashboard">
              <Button size="sm" className="gap-1.5 px-4 h-9">
                <LayoutDashboard className="h-4 w-4" />
                {t('btnBackDashboard')}
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <SupervisionCampaignList campaigns={items} />
      )}
    </div>
  );
}

export default function SupervisionCampaignsPage() {
  return (
    <Suspense fallback={<CustomerSupervisionListSkeleton />}>
      <SupervisionCampaignsContent />
    </Suspense>
  );
}
