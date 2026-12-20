import React, { Suspense } from 'react';
import Link from 'next/link';
import { getApprovalCampaignsUseCase } from '@/application/use-cases/campaigns/get-approval-campaigns';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { SupabaseSubmissionRepository } from '@/infrastructure/repositories/supabase-submission-repository';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCheck, Clock, LayoutDashboard } from 'lucide-react';
import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ApprovalCampaignList } from '@/features/campaigns/components/approval-campaign-list';
import { CustomerApprovalListSkeleton } from '@/features/dashboard/components/customer-skeletons';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('operations.approvals');
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  };
}

async function ApprovalCampaignsContent() {
  const [t, session, campaigns] = await Promise.all([
    getTranslations('operations.approvals'),
    getCurrentUserSession(),
    getApprovalCampaignsUseCase(),
  ]);

  const subRepo = new SupabaseSubmissionRepository();
  const pendingSubmissions = session ? await subRepo.findPendingReviews(session.user.id) : [];

  const pendingByCampaign: Record<string, number> = {};
  if (session?.user && campaigns.length > 0 && pendingSubmissions.length > 0) {
    const supabase = await createServerSupabaseClient();
    const boothIds = Array.from(new Set(pendingSubmissions.map((s) => s.boothId)));
    const { data: boothLocations } = await supabase
      .from('booths')
      .select('id, locations(campaign_id)')
      .in('id', boothIds);

    const boothToCampaign = new Map<string, string>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (boothLocations || []).forEach((b: any) => {
      if (b.locations?.campaign_id) {
        boothToCampaign.set(b.id, b.locations.campaign_id);
      }
    });

    pendingSubmissions.forEach((sub) => {
      const campId = boothToCampaign.get(sub.boothId);
      if (campId) {
        pendingByCampaign[campId] = (pendingByCampaign[campId] || 0) + 1;
      }
    });
  }

  const items = campaigns.map((c) => ({
    ...c,
    pendingReviewsCount: pendingByCampaign[c.id] || 0,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] shrink-0">
              <CheckCheck className="h-4.5 w-4.5" />
            </span>
            <span>{t('pageTitle')}</span>
          </h1>
          <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">
            {t('pageSubtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {pendingSubmissions.length > 0 ? (
            <Badge className="bg-amber-50 text-amber-800 border-amber-200 gap-1.5 font-semibold text-xs py-1 px-3">
              <Clock className="h-3.5 w-3.5 text-amber-700" />
              {t('pendingBadge', { count: pendingSubmissions.length })}
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs font-medium">
              {t('assignedCountBadge', { count: campaigns.length })}
            </Badge>
          )}
        </div>
      </div>

      {campaigns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-10 sm:p-14 text-center bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)] max-w-2xl mx-auto">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)] mb-4">
            <CheckCheck className="h-6 w-6" />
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
        <ApprovalCampaignList campaigns={items} />
      )}
    </div>
  );
}

export default function ApprovalCampaignsPage() {
  return (
    <Suspense fallback={<CustomerApprovalListSkeleton />}>
      <ApprovalCampaignsContent />
    </Suspense>
  );
}
