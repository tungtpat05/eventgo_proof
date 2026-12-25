'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Campaign,
  Location,
  CampaignMember,
  CampaignInvite,
  CampaignMemberHistory,
} from '@/domain/entities';
import { CampaignRole, CampaignStatus, CampaignMemberStatus } from '@/domain/enums';
import { Button, buttonVariants } from '@/components/ui/button';
import { SelectMenu } from '@/components/ui/select-menu';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import {
  LayoutDashboard,
  Building2,
  Users,
  CheckCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  UserPlus,
  Copy,
  Sparkles,
  ExternalLink,
  RefreshCw,
  Lock,
  Loader2,
} from 'lucide-react';
import { CampaignHierarchyView } from '../campaign-hierarchy-view';
import { QuickInviteModal } from '../wizard/quick-invite-modal';
import { cloneCampaignAction } from '../../actions/campaign-wizard-actions';
import {
  updateCampaignMemberAction,
  resendCampaignInviteEmailAction,
} from '../../actions/member-actions';
import { cn } from '@/lib/utils';
import { useTranslations, useLocale } from 'next-intl';
import { getRoleLabel, getMemberStatusLabel } from '@/lib/i18n/enum-presenters';

interface CampaignWorkspaceProps {
  campaign: Campaign;
  locations: Location[];
  members: CampaignMember[];
  invites: CampaignInvite[];
  history: CampaignMemberHistory[];
  stats: {
    totalBooths: number;
    submittedCount: number;
    approvedCount: number;
    pendingReviewsCount: number;
    missingStaffCount: number;
  };
  isManager: boolean;
  canClone?: boolean;
  isSystemAdmin?: boolean;
}

type WorkspaceTab = 'OVERVIEW' | 'LOCATIONS' | 'TEAM' | 'APPROVALS';

export function CampaignWorkspace({
  campaign,
  locations,
  members,
  invites,
  history,
  stats,
  isManager,
  canClone = false,
  isSystemAdmin = false,
}: CampaignWorkspaceProps) {
  const router = useRouter();
  const tCamp = useTranslations('campaigns');
  const tRoles = useTranslations('roles');
  const locale = useLocale();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('OVERVIEW');
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [resendingInviteId, setResendingInviteId] = useState<string | null>(null);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [isCloning, setIsCloning] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isDraft = campaign.status === CampaignStatus.DRAFT;

  const completionPercent =
    stats.totalBooths > 0
      ? Math.round((stats.approvedCount / stats.totalBooths) * 100)
      : 0;

  const roleOptions = [
    CampaignRole.SUPERVISOR,
    CampaignRole.APPROVER,
    CampaignRole.MANAGER,
  ].map((r) => ({
    value: r,
    label: getRoleLabel(r, tRoles),
  }));

  const showNotice = (type: 'success' | 'error', text: string) => {
    setActionNotice({ type, text });
    setTimeout(() => setActionNotice(null), 4000);
  };

  const handleCopyInviteLink = (invite: CampaignInvite) => {
    const link = `${window.location.origin}/auth/invite?email=${encodeURIComponent(
      invite.email
    )}&campaignId=${campaign.id}&role=${invite.role}&type=campaign`;
    navigator.clipboard.writeText(link);
    setCopiedLink(invite.id);
    setTimeout(() => setCopiedLink(null), 2000);
  };

  const handleResendInvite = async (inviteId: string) => {
    setResendingInviteId(inviteId);
    const res = await resendCampaignInviteEmailAction(campaign.id, inviteId);
    setResendingInviteId(null);

    if (res.success) {
      showNotice('success', tCamp('workspace.toastResendSuccess'));
      router.refresh();
    } else {
      showNotice('error', res.error || tCamp('workspace.toastResendError'));
    }
  };

  const handleUpdateMemberAccess = async (
    memberId: string,
    role: CampaignRole,
    revoke: boolean
  ) => {
    setUpdatingMemberId(memberId);
    const res = await updateCampaignMemberAction(campaign.id, memberId, role, revoke);
    setUpdatingMemberId(null);

    if (res.success) {
      router.refresh();
    } else {
      showNotice('error', res.error || tCamp('workspace.toastUpdateError'));
    }
  };

  const handleCloneCampaign = async () => {
    if (isCloning) return;
    setIsCloning(true);
    try {
      const res = await cloneCampaignAction(campaign.id);
      if (!res.success || !res.data?.id) {
        if (res.errorCode === 'ERR_PLAN_UPGRADE_REQUIRED') {
          showNotice('error', tCamp('clone.errUpgradeRequired'));
        } else if (res.errorCode === 'ERR_FORBIDDEN' || res.errorCode === 'ERR_UNAUTHORIZED') {
          showNotice('error', tCamp('clone.errForbidden'));
        } else {
          showNotice('error', res.error || tCamp('clone.errGeneric'));
        }
        return;
      }

      router.push(`/campaigns/${res.data.id}/wizard?step=1`);
    } catch {
      showNotice('error', tCamp('clone.errGeneric'));
    } finally {
      setIsCloning(false);
    }
  };

  return (
    <div className="space-y-6">
      {actionNotice && (
        <div
          className={cn(
            'fixed top-5 right-5 z-50 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg flex items-center gap-2 text-white',
            actionNotice.type === 'success' ? 'bg-emerald-700' : 'bg-rose-700'
          )}
        >
          {actionNotice.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <span>{actionNotice.text}</span>
        </div>
      )}

      {isDraft && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 text-amber-950">
            <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-sm leading-tight">
                {tCamp('workspace.draftBannerTitle')}
              </h4>
              <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                {tCamp('workspace.draftBannerDesc')}
              </p>
            </div>
          </div>

          <Link
            href={`/campaigns/${campaign.id}/wizard?step=${campaign.wizardStep || 1}`}
            className={cn(
              buttonVariants({ size: 'sm', variant: 'brand' }),
              'shrink-0 gap-1.5 text-xs font-semibold'
            )}
          >
            <span>{tCamp('workspace.btnContinueWizard')}</span>
          </Link>
        </div>
      )}

      {/* Workspace Tab Navigation & Manager Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-1.5 rounded-2xl shadow-[var(--cust-shadow-card)]">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('OVERVIEW')}
            className={cn(
              'flex items-center gap-2 py-2 px-3.5 text-xs font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap',
              activeTab === 'OVERVIEW'
                ? 'bg-[#18181b] text-white font-semibold'
                : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-hover,#f0f0f3)] hover:text-[var(--cust-fg,#18181b)]'
            )}
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span>{tCamp('tabs.overview')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('LOCATIONS')}
            className={cn(
              'flex items-center gap-2 py-2 px-3.5 text-xs font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap',
              activeTab === 'LOCATIONS'
                ? 'bg-[#18181b] text-white font-semibold'
                : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-hover,#f0f0f3)] hover:text-[var(--cust-fg,#18181b)]'
            )}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>
              {tCamp('tabs.locations')} ({locations.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('TEAM')}
            className={cn(
              'flex items-center gap-2 py-2 px-3.5 text-xs font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap',
              activeTab === 'TEAM'
                ? 'bg-[#18181b] text-white font-semibold'
                : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-hover,#f0f0f3)] hover:text-[var(--cust-fg,#18181b)]'
            )}
          >
            <Users className="h-3.5 w-3.5" />
            <span>
              {tCamp('tabs.team')} ({members.length + invites.length})
            </span>
            {invites.length > 0 && (
              <span className="rounded-full bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] text-[10px] px-1.5 py-0.5 leading-none font-bold">
                {invites.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('APPROVALS')}
            className={cn(
              'flex items-center gap-2 py-2 px-3.5 text-xs font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap',
              activeTab === 'APPROVALS'
                ? 'bg-[#18181b] text-white font-semibold'
                : 'text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-hover,#f0f0f3)] hover:text-[var(--cust-fg,#18181b)]'
            )}
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>{tCamp('tabs.approvals')}</span>
            {stats.pendingReviewsCount > 0 && (
              <span className="rounded-full bg-amber-100 text-amber-900 text-[10px] px-1.5 py-0.5 leading-none font-bold">
                {stats.pendingReviewsCount}
              </span>
            )}
          </button>
        </div>

        {isManager && !isSystemAdmin && (
          <div className="flex items-center justify-end px-1.5 pb-1 sm:pb-0 shrink-0">
            {canClone ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isCloning}
                onClick={handleCloneCampaign}
                className="h-8 text-xs gap-1.5"
              >
                {isCloning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{isCloning ? tCamp('clone.btnCloning') : tCamp('clone.btnClone')}</span>
              </Button>
            ) : (
              <Link
                href="/settings/billing"
                title={tCamp('clone.lockedTooltip')}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'sm' }),
                  'h-8 text-xs gap-1.5 text-[var(--cust-muted,#52525b)]'
                )}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{tCamp('clone.btnClone')}</span>
                <span className="rounded-full bg-[var(--cust-surface-2,#f1f1f3)] px-1.5 py-0.5 text-[10px] font-semibold border border-[var(--cust-border,#e4e4e7)]">
                  {tCamp('clone.starterBadge')}
                </span>
              </Link>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--cust-border,#e4e4e7)] overflow-hidden">
            <div className="p-4 sm:p-5">
              <span className="text-xs font-medium text-[var(--cust-muted,#52525b)]">
                {tCamp('workspace.kpiBooths')}
              </span>
              <div className="flex items-baseline gap-2 mt-1.5">
                <span className="text-2xl font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                  {stats.totalBooths}
                </span>
                <span className="text-xs text-[var(--cust-muted,#52525b)]">
                  {tCamp('workspace.kpiBoothsSub', { count: locations.length })}
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <span className="text-xs font-medium text-[var(--cust-muted,#52525b)]">
                {tCamp('workspace.kpiSubmitted')}
              </span>
              <div className="flex items-baseline gap-2 mt-1.5">
                <span className="text-2xl font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                  {stats.submittedCount}
                </span>
                <span className="text-xs text-[var(--cust-muted,#52525b)]">
                  {tCamp('workspace.kpiSubmittedUnit')}
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <span className="text-xs font-medium text-[var(--cust-muted,#52525b)]">
                {tCamp('workspace.kpiPendingReviews')}
              </span>
              <div className="flex items-baseline gap-2 mt-1.5">
                <span
                  className={cn(
                    'text-2xl font-bold tabular-nums',
                    stats.pendingReviewsCount > 0 ? 'text-amber-700' : 'text-[var(--cust-fg,#18181b)]'
                  )}
                >
                  {stats.pendingReviewsCount}
                </span>
                <span className="text-xs text-[var(--cust-muted,#52525b)]">
                  {tCamp('workspace.kpiPendingReviewsUnit')}
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <span className="text-xs font-medium text-[var(--cust-muted,#52525b)]">
                {tCamp('workspace.completionRate')}
              </span>
              <div className="flex items-baseline gap-2 mt-1.5">
                <span className="text-2xl font-bold text-emerald-700 tabular-nums">
                  {completionPercent}%
                </span>
                <span className="text-xs text-[var(--cust-muted,#52525b)]">
                  ({tCamp('workspace.approvedCount', { count: stats.approvedCount })})
                </span>
              </div>
            </div>
          </div>

          <Card className="border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
            <CardHeader className="p-4 border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--cust-fg,#18181b)]" />
                <CardTitle className="text-sm font-bold text-[var(--cust-fg,#18181b)]">
                  {tCamp('workspace.urgentAttention')}
                </CardTitle>
              </div>
              <span className="text-[11px] text-[var(--cust-muted,#52525b)]">
                {tCamp('workspace.realtimeUpdate')}
              </span>
            </CardHeader>

            <CardContent className="p-4 space-y-3">
              {stats.pendingReviewsCount > 0 && (
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                  <div className="flex items-center gap-2 text-amber-900">
                    <Clock className="h-4 w-4 text-amber-700 shrink-0" />
                    <span>
                      {tCamp('workspace.pendingReviewsPrompt', { count: stats.pendingReviewsCount })}
                    </span>
                  </div>
                  <Link
                    href="/campaigns/approvals"
                    className={cn(buttonVariants({ size: 'sm' }), 'shrink-0 h-8 text-xs')}
                  >
                    {tCamp('workspace.openApprovalQueue')}
                  </Link>
                </div>
              )}

              {invites.length > 0 && (
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] border border-[var(--cust-border,#e4e4e7)] text-xs">
                  <div className="flex items-center gap-2 text-[var(--cust-fg,#18181b)]">
                    <Users className="h-4 w-4 text-[var(--cust-muted,#52525b)] shrink-0" />
                    <span>
                      {tCamp('workspace.pendingInvitesPrompt', { count: invites.length })}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveTab('TEAM')}
                    className="h-8 text-xs shrink-0"
                  >
                    {tCamp('workspace.viewAndResend')}
                  </Button>
                </div>
              )}

              {isManager && stats.missingStaffCount > 0 && (
                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs">
                  <div className="flex items-center gap-2 text-rose-900">
                    <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0" />
                    <span>
                      {tCamp('workspace.missingStaffPrompt', { count: stats.missingStaffCount })}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveTab('LOCATIONS')}
                    className="h-8 text-xs border-rose-200 text-rose-800 hover:bg-rose-100 shrink-0"
                  >
                    {tCamp('workspace.assignNow')}
                  </Button>
                </div>
              )}

              {stats.pendingReviewsCount === 0 && invites.length === 0 && (!isManager || stats.missingStaffCount === 0) && (
                <div className="p-4 text-center text-xs text-emerald-800 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <span>{tCamp('workspace.allOnTrack')}</span>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('LOCATIONS')}
              className="p-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] hover:border-[var(--cust-fg,#18181b)]/30 text-left transition-colors shadow-[var(--cust-shadow-card)] cursor-pointer"
            >
              <div className="flex items-center gap-2 text-[var(--cust-fg,#18181b)] font-bold text-xs mb-1">
                <Building2 className="h-4 w-4" />
                <span>{tCamp('workspace.quickHierarchy')}</span>
              </div>
              <p className="text-xs text-[var(--cust-muted,#52525b)]">{tCamp('workspace.quickHierarchyDesc')}</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('TEAM')}
              className="p-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] hover:border-[var(--cust-fg,#18181b)]/30 text-left transition-colors shadow-[var(--cust-shadow-card)] cursor-pointer"
            >
              <div className="flex items-center gap-2 text-[var(--cust-fg,#18181b)] font-bold text-xs mb-1">
                <Users className="h-4 w-4" />
                <span>{tCamp('workspace.quickTeam')}</span>
              </div>
              <p className="text-xs text-[var(--cust-muted,#52525b)]">{tCamp('workspace.quickTeamDesc')}</p>
            </button>

            <Link
              href="/campaigns/approvals"
              className="p-4 rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] hover:border-[var(--cust-fg,#18181b)]/30 text-left transition-colors shadow-[var(--cust-shadow-card)] block"
            >
              <div className="flex items-center gap-2 text-[var(--cust-fg,#18181b)] font-bold text-xs mb-1">
                <CheckCheck className="h-4 w-4 text-emerald-700" />
                <span>{tCamp('workspace.quickApprovals')}</span>
              </div>
              <p className="text-xs text-[var(--cust-muted,#52525b)]">{tCamp('workspace.quickApprovalsDesc')}</p>
            </Link>
          </div>
        </div>
      )}

      {/* TAB 2: LOCATIONS & BOOTHS */}
      {activeTab === 'LOCATIONS' && (
        <CampaignHierarchyView
          campaignId={campaign.id}
          locations={locations}
          members={members}
          isManager={isManager}
        />
      )}

      {/* TAB 3: TEAM */}
      {activeTab === 'TEAM' && (
        <div className="space-y-6">
          <Card className="border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
            <CardHeader className="p-4 sm:p-5 border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-sm sm:text-base font-bold text-[var(--cust-fg,#18181b)]">
                  {tCamp('team.title')}
                </CardTitle>
                <CardDescription className="text-xs text-[var(--cust-muted,#52525b)]">
                  {tCamp('team.description')}
                </CardDescription>
              </div>

              {isManager && (
                <Button
                  size="sm"
                  onClick={() => setIsInviteModalOpen(true)}
                  className="gap-1.5 text-xs font-medium self-start sm:self-auto"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {tCamp('team.inviteButton')}
                </Button>
              )}
            </CardHeader>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--cust-muted,#52525b)]">
                      <th className="py-3 px-4">{tCamp('team.tableMember')}</th>
                      <th className="py-3 px-4">{tCamp('team.tableRole')}</th>
                      <th className="py-3 px-4">{tCamp('team.tableStatus')}</th>
                      <th className="py-3 px-4 text-right">{tCamp('team.tableActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--cust-border,#e4e4e7)]">
                    {members.map((member) => (
                      <tr key={member.id} className="hover:bg-[var(--cust-hover,#f0f0f3)]/40 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[var(--cust-fg,#18181b)]">{member.fullName}</div>
                          <div className="text-[11px] text-[var(--cust-muted,#52525b)] font-mono">{member.email}</div>
                        </td>

                        <td className="py-3 px-4">
                          {isManager ? (
                            <div className="w-40">
                              <SelectMenu
                                size="sm"
                                value={member.role}
                                disabled={updatingMemberId === member.id || member.status === CampaignMemberStatus.REVOKED}
                                onValueChange={(val) =>
                                  handleUpdateMemberAccess(member.id, val as CampaignRole, false)
                                }
                                options={roleOptions}
                              />
                            </div>
                          ) : (
                            <span className="font-semibold text-[var(--cust-fg,#18181b)]">
                              {getRoleLabel(member.role, tRoles)}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          {member.status === CampaignMemberStatus.ACTIVE ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                              <CheckCircle2 className="h-3 w-3" />
                              {getMemberStatusLabel(member.status, tRoles)}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--cust-muted,#52525b)] bg-[var(--cust-surface-2,#f1f1f3)] px-2.5 py-0.5 rounded-full">
                              {getMemberStatusLabel(member.status, tRoles)}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          {isManager && member.role !== CampaignRole.MANAGER && (
                            <Button
                              size="sm"
                              variant={member.status === CampaignMemberStatus.ACTIVE ? 'destructive' : 'outline'}
                              disabled={updatingMemberId === member.id}
                              onClick={() =>
                                handleUpdateMemberAccess(
                                  member.id,
                                  member.role,
                                  member.status === CampaignMemberStatus.ACTIVE
                                )
                              }
                              className="h-8 text-xs px-2.5"
                            >
                              {member.status === CampaignMemberStatus.ACTIVE
                                ? tCamp('team.revokeAccess')
                                : tCamp('team.restoreAccess')}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {invites.length > 0 && (
                <div className="border-t border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45 p-4">
                  <h4 className="text-xs font-bold text-[var(--cust-fg,#18181b)] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{tCamp('team.pendingInvitesTitle', { count: invites.length })}</span>
                  </h4>

                  <div className="divide-y divide-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-hidden">
                    {invites.map((inv) => (
                      <div
                        key={inv.id}
                        className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[var(--cust-fg,#18181b)]">{inv.email}</span>
                          <span className="ml-2 text-[var(--cust-muted,#52525b)] font-medium">
                            ({getRoleLabel(inv.role, tRoles)})
                          </span>
                          <span className="ml-2 rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 text-[10px] font-medium">
                            {tRoles('inviteStatus.PENDING')}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-auto">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleCopyInviteLink(inv)}
                            className="h-7.5 text-xs gap-1"
                          >
                            <Copy className="h-3 w-3" />
                            {copiedLink === inv.id ? tCamp('team.copied') : tCamp('team.copyLink')}
                          </Button>

                          <Button
                            size="sm"
                            variant="outline"
                            disabled={resendingInviteId === inv.id}
                            onClick={() => handleResendInvite(inv.id)}
                            className="h-7.5 text-xs gap-1"
                          >
                            <RefreshCw className={cn('h-3 w-3', resendingInviteId === inv.id && 'animate-spin')} />
                            {resendingInviteId === inv.id ? tCamp('team.resending') : tCamp('team.resendEmail')}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
            <CardHeader className="p-4 border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-[var(--cust-muted,#52525b)]">
                {tCamp('team.auditTrailTitle')}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {history.length === 0 ? (
                <p className="text-xs text-[var(--cust-muted,#52525b)] italic">{tCamp('team.auditEmpty')}</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {history.map((h) => (
                    <div key={h.id} className="flex items-center gap-2 text-[var(--cust-muted,#52525b)] border-b border-[var(--cust-border,#e4e4e7)]/60 pb-2 last:border-b-0">
                      <span className="font-mono text-[11px]">
                        {new Date(h.createdAt).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
                      </span>
                      <span>•</span>
                      <span className="text-[var(--cust-fg,#18181b)]">
                        {tCamp('team.auditEntry', {
                          oldRole: h.previousRole
                            ? getRoleLabel(h.previousRole as CampaignRole, tRoles)
                            : '—',
                          oldStatus: h.previousStatus
                            ? getMemberStatusLabel(h.previousStatus as CampaignMemberStatus, tRoles)
                            : '—',
                          newRole: getRoleLabel(h.newRole as CampaignRole, tRoles),
                          newStatus: getMemberStatusLabel(h.newStatus as CampaignMemberStatus, tRoles),
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: APPROVALS */}
      {activeTab === 'APPROVALS' && (
        <Card className="border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)]">
            <CheckCheck className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-[var(--cust-fg,#18181b)]">
            {tCamp('workspace.approvalsTabTitle')}
          </h3>
          <p className="text-xs text-[var(--cust-muted,#52525b)] max-w-md mx-auto leading-relaxed">
            {tCamp('workspace.approvalsTabDesc')}
          </p>
          <div className="pt-1">
            <Link
              href="/campaigns/approvals"
              className={cn(buttonVariants({ size: 'sm' }), 'text-xs gap-1.5')}
            >
              <span>{tCamp('workspace.btnOpenApprovalsHub')}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>
      )}

      <QuickInviteModal
        campaignId={campaign.id}
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        onSuccess={() => {
          router.refresh();
        }}
      />
    </div>
  );
}
