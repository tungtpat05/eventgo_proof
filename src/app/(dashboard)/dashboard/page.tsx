import React from 'react';
import Link from 'next/link';
import { getCampaignsUseCase } from '@/application/use-cases/campaigns/get-campaigns';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { CampaignRole, CampaignStatus } from '@/domain/enums';
import { SupabaseSubmissionRepository } from '@/infrastructure/repositories/supabase-submission-repository';
import { DashboardCampaignConsole } from '@/features/campaigns/components/dashboard-campaign-console';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  ClipboardCheck,
  Plus,
  BarChart3,
  Rocket,
  Users2,
  Clock,
  TrendingUp,
  Sparkles,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { cn } from '@/lib/utils';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('campaigns.dashboard');
  return { title: t('metaTitle') };
}

export default async function DashboardPage() {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    redirect('/login');
  }
  const user = session.user;
  const t = await getTranslations('campaigns.dashboard');

  const [campaigns, pendingReviews] = await Promise.all([
    getCampaignsUseCase(),
    new SupabaseSubmissionRepository().findPendingReviews(user.id),
  ]);

  const managed = campaigns.filter((c) => c.currentUserRole === CampaignRole.MANAGER);
  const supervised = campaigns.filter((c) => c.currentUserRole === CampaignRole.SUPERVISOR);
  const approving = campaigns.filter((c) => c.currentUserRole === CampaignRole.APPROVER);

  const activeCount = campaigns.filter((c) => c.status === CampaignStatus.ACTIVE).length;
  const completedCount = campaigns.filter((c) => c.status === CampaignStatus.COMPLETED).length;
  const draftManaged = managed.filter((c) => c.status === CampaignStatus.DRAFT);

  const completionRate =
    campaigns.length > 0
      ? Math.round(((activeCount + completedCount) / campaigns.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* 1. Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
            {t('greeting', { name: user.fullName })}
          </h1>
          <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">{t('greetingSub')}</p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          <Link href="/reports">
            <Button variant="outline" size="sm" className="gap-1.5 h-9.5">
              <BarChart3 className="h-4 w-4 text-[var(--cust-muted,#52525b)]" />
              <span>{t('btnReports')}</span>
            </Button>
          </Link>
          <Link href="/campaigns/new">
            <Button size="sm" className="gap-1.5 h-9.5">
              <Plus className="h-4 w-4" />
              <span>{t('btnCreateCampaign')}</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* 2. Top-level SaaS Cockpit Unified KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cust-border,#e4e4e7)] overflow-hidden">
        {/* KPI 1 */}
        <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('kpiTotalCampaigns')}</p>
            <p className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] mt-1.5 tabular-nums">
              {campaigns.length}
            </p>
            <p className="text-xs text-[var(--cust-muted,#52525b)] mt-1">
              {t('kpiActiveCampaigns', { count: activeCount })}
            </p>
          </div>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)]">
            <Rocket className="h-4 w-4" />
          </div>
        </div>

        {/* KPI 2 */}
        <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('kpiMyRoles')}</p>
            <p className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] mt-1.5 tabular-nums">
              {managed.length + supervised.length + approving.length}
            </p>
            <p className="text-xs text-[var(--cust-muted,#52525b)] mt-1">
              {t('kpiRolesDetail', {
                m: managed.length,
                s: supervised.length,
                a: approving.length,
              })}
            </p>
          </div>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)]">
            <Users2 className="h-4 w-4" />
          </div>
        </div>

        {/* KPI 3 */}
        <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('kpiPendingReviews')}</p>
            <p
              className={cn(
                'text-2xl font-bold tracking-tight mt-1.5 tabular-nums',
                pendingReviews.length > 0 ? 'text-amber-700' : 'text-[var(--cust-fg,#18181b)]'
              )}
            >
              {pendingReviews.length}
            </p>
            <p className="text-xs font-medium mt-1">
              {pendingReviews.length > 0 ? (
                <span className="text-amber-700 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                  {t('kpiPendingUrgent')}
                </span>
              ) : (
                <span className="text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t('kpiAllClean')}
                </span>
              )}
            </p>
          </div>
          <div
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
              pendingReviews.length > 0
                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                : 'bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-muted,#52525b)]'
            )}
          >
            <Clock className="h-4 w-4" />
          </div>
        </div>

        {/* KPI 4 */}
        <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{t('kpiCompletionRate')}</p>
            <p className="text-2xl font-bold tracking-tight text-emerald-700 mt-1.5 tabular-nums">
              {completionRate}%
            </p>
            <p className="text-xs text-[var(--cust-muted,#52525b)] mt-1">
              {t('kpiRateDetail', { percent: completionRate })}
            </p>
          </div>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)]">
            <TrendingUp className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* 3. Action Required Center */}
      {(pendingReviews.length > 0 || draftManaged.length > 0) && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--cust-fg,#18181b)]" />
            <h2 className="text-xs font-semibold text-[var(--cust-muted,#52525b)] uppercase tracking-wider">
              {t('actionCenterTitle')}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {pendingReviews.length > 0 && (
              <Card className="border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
                <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-amber-700 shrink-0">
                      <ClipboardCheck className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">
                        {t('pendingReviewsNotice', { count: pendingReviews.length })}
                      </p>
                      <p className="text-xs text-[var(--cust-muted,#52525b)] mt-0.5 leading-relaxed">
                        Hình ảnh bằng chứng hiện trường đang chờ bạn thẩm định và phê duyệt.
                      </p>
                    </div>
                  </div>
                  <Link href="/campaigns/approvals" className="shrink-0">
                    <Button size="sm" className="w-full sm:w-auto gap-1.5">
                      <span>{t('openApprovalsBtn')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}

            {draftManaged.length > 0 && (
              <Card className="border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
                <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] shrink-0">
                      <Rocket className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">
                        {t('actionDraftNotice', { count: draftManaged.length })}
                      </p>
                      <p className="text-xs text-[var(--cust-muted,#52525b)] mt-0.5 leading-relaxed">
                        Hoàn tất cấu hình checklist và phân công nhân sự để kích hoạt chiến dịch.
                      </p>
                    </div>
                  </div>
                  <Link href={`/campaigns/${draftManaged[0].id}/wizard?step=${draftManaged[0].wizardStep || 1}`} className="shrink-0">
                    <Button size="sm" variant="outline" className="w-full sm:w-auto gap-1.5">
                      <span>{t('actionDraftBtn')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* 4. Interactive Campaign Console */}
      <section className="space-y-3 pt-1">
        <DashboardCampaignConsole campaigns={campaigns} />
      </section>
    </div>
  );
}
