'use client';

import { useActionState, useState, useTransition } from 'react';
import { CampaignInvite, CampaignMember } from '@/domain/entities';
import { CampaignMemberStatus, CampaignRole } from '@/domain/enums';
import {
  inviteCampaignMemberAction,
  updateCampaignMemberRoleAction,
  restoreCampaignMemberAction,
  resendCampaignInviteEmailAction,
} from '../actions/member-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectMenu } from '@/components/ui/select-menu';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Store, RotateCw, Trash2, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PersonnelConfirmRevokeModal } from './wizard/personnel-confirm-revoke-modal';
import { CampaignPersonnelItem } from '@/application/use-cases/campaigns/get-campaign-wizard-data';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { getRoleLabel } from '@/lib/i18n/enum-presenters';

export interface MemberWithAssignments extends CampaignMember {
  assignedBooths?: {
    boothId: string;
    boothName: string;
    boothCode?: string | null;
    locationId: string;
    locationName: string;
    role: 'SUPERVISOR' | 'APPROVER';
  }[];
}

export interface InviteWithAssignments extends CampaignInvite {
  assignedBooths?: {
    boothId: string;
    boothName: string;
    boothCode?: string | null;
    locationId: string;
    locationName: string;
    role: 'SUPERVISOR' | 'APPROVER';
  }[];
}

interface MemberManagerProps {
  campaignId: string;
  members: MemberWithAssignments[];
  invites: InviteWithAssignments[];
}

export function MemberManager({ campaignId, members, invites }: MemberManagerProps) {
  const router = useRouter();
  const t = useTranslations('campaigns.memberManager');
  const tRoles = useTranslations('roles');
  const [state, action, pendingInvite] = useActionState(inviteCampaignMemberAction, null);
  const [inviteRole, setInviteRole] = useState<string>(CampaignRole.SUPERVISOR);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [revokingTarget, setRevokingTarget] = useState<CampaignPersonnelItem | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const roleOptions = Object.values(CampaignRole).map((role) => ({
    value: role,
    label: getRoleLabel(role, tRoles),
  }));

  const handleRoleChange = (memberId: string, role: CampaignRole) => {
    setError(null);
    startTransition(async () => {
      const result = await updateCampaignMemberRoleAction(campaignId, memberId, role);
      if (result.error) {
        setError(result.error);
      } else {
        router.refresh();
      }
    });
  };

  const handleRestore = (memberId: string, role: CampaignRole) => {
    setError(null);
    startTransition(async () => {
      const result = await restoreCampaignMemberAction(campaignId, memberId, role);
      if (result.error) {
        setError(result.error);
      } else {
        setSuccessNotice(t('restoreSuccess'));
        router.refresh();
        setTimeout(() => setSuccessNotice(null), 3000);
      }
    });
  };

  const handleResend = async (invite: InviteWithAssignments) => {
    setResendingId(invite.id);
    try {
      const res = await resendCampaignInviteEmailAction(campaignId, invite.id);
      if (res.success) {
        setSuccessNotice(t('resendSuccess', { email: invite.email }));
      } else {
        setError(res.error || t('resendError'));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('resendError'));
    } finally {
      setResendingId(null);
      setTimeout(() => setSuccessNotice(null), 4000);
    }
  };

  const openRevokeMemberModal = (member: MemberWithAssignments) => {
    setRevokingTarget({
      id: member.id,
      rawId: member.id,
      isPending: false,
      role: member.role,
      status: member.status === CampaignMemberStatus.ACTIVE ? 'ACTIVE' : 'REVOKED',
      email: member.email,
      fullName: member.fullName,
      avatarUrl: member.avatarUrl || null,
      createdAt: member.createdAt,
      assignedBooths: member.assignedBooths || [],
    });
  };

  const openCancelInviteModal = (invite: InviteWithAssignments) => {
    setRevokingTarget({
      id: `invite_${invite.id}`,
      rawId: invite.id,
      isPending: true,
      role: invite.role,
      status: 'PENDING',
      email: invite.email,
      fullName: invite.email,
      avatarUrl: null,
      createdAt: invite.createdAt,
      assignedBooths: invite.assignedBooths || [],
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Add / Invite Form */}
      <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)]">
        <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45">
          <CardTitle className="text-base font-bold text-[var(--cust-fg,#18181b)]">
            {t('inviteTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <form action={action} className="grid gap-3 sm:grid-cols-[1fr_200px_auto] items-center">
            <input type="hidden" name="campaignId" value={campaignId} />
            <input type="hidden" name="role" value={inviteRole} />
            <Input name="email" type="email" required placeholder={t('emailPlaceholder')} />
            <SelectMenu
              value={inviteRole}
              onValueChange={setInviteRole}
              options={roleOptions}
            />
            <Button type="submit" isLoading={pendingInvite} className="h-10">
              {t('addMember')}
            </Button>
          </form>

          {(state?.error || error) && (
            <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{state?.error || error}</span>
            </div>
          )}

          {(state?.success || successNotice) && (
            <div className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>{state?.success || successNotice}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Active Members List */}
      <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)]">
        <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45">
          <CardTitle className="text-base font-bold text-[var(--cust-fg,#18181b)]">
            {t('membersListTitle', { count: members.length })}
          </CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-[var(--cust-border,#e4e4e7)]">
          {members.map((member) => {
            const assignedCount = member.assignedBooths?.length || 0;
            const isRevoked = member.status === CampaignMemberStatus.REVOKED;

            return (
              <div
                key={member.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between text-xs"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-[var(--cust-fg,#18181b)] text-sm">{member.fullName}</p>
                    {isRevoked ? (
                      <span className="rounded-full bg-rose-50 text-rose-800 border border-rose-200 px-2 py-0.5 text-[10px] font-semibold">
                        {t('statusRevoked')}
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {t('statusActive')}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[var(--cust-muted,#52525b)] mt-0.5">{member.email}</p>

                  <div className="flex items-center gap-1.5 mt-1.5">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-medium inline-flex items-center gap-1',
                        assignedCount > 0
                          ? 'bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] font-semibold'
                          : 'bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-muted,#52525b)]'
                      )}
                    >
                      <Store className="h-2.5 w-2.5" />
                      {assignedCount > 0 ? t('assignedBooths', { count: assignedCount }) : t('unassignedBooth')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="w-40">
                    <SelectMenu
                      size="sm"
                      value={member.role}
                      disabled={isPending || isRevoked}
                      onValueChange={(val) => handleRoleChange(member.id, val as CampaignRole)}
                      options={roleOptions}
                    />
                  </div>

                  {!isRevoked ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={isPending}
                      onClick={() => openRevokeMemberModal(member)}
                      className="text-xs h-8.5"
                    >
                      {t('btnRevoke')}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleRestore(member.id, member.role)}
                      className="text-xs h-8.5"
                    >
                      {t('btnRestore')}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* 3. Pending Invites List */}
      {invites.length > 0 && (
        <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)]">
          <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45">
            <CardTitle className="text-base font-bold text-[var(--cust-fg,#18181b)]">
              {t('pendingInvitesTitle', { count: invites.length })}
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--cust-border,#e4e4e7)] text-xs">
            {invites.map((invite) => {
              const assignedCount = invite.assignedBooths?.length || 0;

              return (
                <div
                  key={invite.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[var(--cust-fg,#18181b)]">{invite.email}</span>
                      <span className="rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 text-[10px] font-medium inline-flex items-center gap-1">
                        <Clock className="h-2.5 w-2.5" />
                        {t('statusPending')}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 mt-1 text-[var(--cust-muted,#52525b)] text-[11px]">
                      <span>
                        {t('roleLabel')} <strong className="text-[var(--cust-fg,#18181b)]">{getRoleLabel(invite.role, tRoles)}</strong>
                      </span>
                      <span>·</span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-medium inline-flex items-center gap-1',
                          assignedCount > 0
                            ? 'bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] font-semibold'
                            : 'text-[var(--cust-muted,#52525b)]'
                        )}
                      >
                        <Store className="h-2.5 w-2.5" />
                        {assignedCount > 0 ? t('assignedBooths', { count: assignedCount }) : t('unassigned')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={resendingId === invite.id}
                      onClick={() => handleResend(invite)}
                      className="h-8 text-xs gap-1"
                    >
                      <RotateCw className={cn('h-3 w-3', resendingId === invite.id && 'animate-spin')} />
                      {t('btnResendEmail')}
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => openCancelInviteModal(invite)}
                      className="h-8 text-xs gap-1 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                    >
                      <Trash2 className="h-3 w-3" />
                      {t('btnCancelInvite')}
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <PersonnelConfirmRevokeModal
        isOpen={Boolean(revokingTarget)}
        onClose={() => setRevokingTarget(null)}
        personnel={revokingTarget}
        campaignId={campaignId}
        onSuccess={(msg) => {
          setSuccessNotice(msg);
          router.refresh();
          setTimeout(() => setSuccessNotice(null), 4000);
        }}
      />
    </div>
  );
}
