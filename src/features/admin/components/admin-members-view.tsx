'use client';

import React, { useState, useTransition } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import {
  getAdminsAction,
  inviteAdminAction,
  revokeAdminAction,
  revokeInviteAction,
  resendAdminInviteEmailAction,
} from '@/features/admin/actions/admin-actions';
import { UserProfile, SystemAdminInvite } from '@/domain/entities';
import { formatDateTime } from '@/lib/utils';
import { Loader2, Send, Copy, Check } from 'lucide-react';

function AdminAvatar({ fullName, avatarUrl }: { fullName: string; avatarUrl?: string | null }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgError = Boolean(avatarUrl && failedUrl === avatarUrl);

  return (
    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--ad-bg)] text-xs font-semibold text-[var(--ad-fg)] overflow-hidden">
      {avatarUrl && !imgError ? (
        <Image
          src={avatarUrl}
          alt={fullName || 'Admin avatar'}
          width={36}
          height={36}
          unoptimized
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(avatarUrl)}
          className="size-full object-cover"
        />
      ) : (
        <span>{fullName ? fullName.charAt(0).toUpperCase() : 'A'}</span>
      )}
    </div>
  );
}

export interface AdminMembersViewProps {
  initialAdmins: UserProfile[];
  initialInvites: SystemAdminInvite[];
}

export function AdminMembersView({
  initialAdmins,
  initialInvites,
}: AdminMembersViewProps) {
  const t = useTranslations('admin.admins');
  const locale = useLocale();
  const router = useRouter();

  const [adminsOverride, setAdminsOverride] = useState<{
    source: UserProfile[];
    value: UserProfile[];
  } | null>(null);
  const [invitesOverride, setInvitesOverride] = useState<{
    source: SystemAdminInvite[];
    value: SystemAdminInvite[];
  } | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [isPending, startTransition] = useTransition();
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  const admins =
    adminsOverride && adminsOverride.source === initialAdmins
      ? adminsOverride.value
      : initialAdmins;
  const invites =
    invitesOverride && invitesOverride.source === initialInvites
      ? invitesOverride.value
      : initialInvites;

  const loadData = async () => {
    try {
      const data = await getAdminsAction();
      setAdminsOverride({ source: initialAdmins, value: data.admins });
      setInvitesOverride({ source: initialInvites, value: data.invites });
    } catch (err) {
      console.error(err);
    }
  };

  const handleCopyInviteLink = (email: string) => {
    const link = `${window.location.origin}/auth/invite?email=${encodeURIComponent(email)}&type=admin`;
    navigator.clipboard.writeText(link);
    setCopiedEmail(email);
    setTimeout(() => setCopiedEmail(null), 2500);
  };

  const handleResendEmail = (inviteId: string) => {
    startTransition(async () => {
      try {
        await resendAdminInviteEmailAction(inviteId);
        alert(t('alertResendSuccess'));
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Error resending email');
      }
    });
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) return;

    startTransition(async () => {
      try {
        const res = await inviteAdminAction(emailInput.trim());
        setEmailInput('');
        await loadData();
        router.refresh();
        if (res.emailSent) {
          alert(t('alertInviteSuccess', { email: res.email }));
        } else {
          alert(
            t('alertInviteFallback', {
              email: res.email,
              error: res.emailError || t('smtpUnconfiguredError'),
            })
          );
        }
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Error inviting admin');
      }
    });
  };

  const handleRevokeAdmin = (userId: string) => {
    if (!confirm(t('revokeConfirm'))) return;
    startTransition(async () => {
      try {
        await revokeAdminAction(userId);
        await loadData();
        router.refresh();
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Error revoking admin');
      }
    });
  };

  const handleRevokeInvite = (inviteId: string) => {
    startTransition(async () => {
      try {
        await revokeInviteAction(inviteId);
        await loadData();
        router.refresh();
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Error cancelling invite');
      }
    });
  };

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--ad-fg)]">{t('title')}</h1>

      {/* Invite Form Card */}
      <section className="rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] p-5 space-y-3">
        <h2 className="text-base font-semibold text-[var(--ad-fg)]">{t('inviteTitle')}</h2>
        <p className="text-xs text-pretty text-[var(--ad-muted)]">{t('inviteDesc')}</p>

        <form onSubmit={handleInvite} className="flex flex-col gap-2.5 sm:flex-row">
          <input
            type="email"
            required
            placeholder={t('inputPlaceholder')}
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            className="h-11 sm:h-10 w-full sm:flex-1 shrink-0 rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3.5 text-sm text-[var(--ad-fg)] placeholder:text-[var(--ad-muted)] outline-hidden focus:border-[var(--ad-border-focus)] focus:ring-2 focus:ring-[var(--ad-ring-focus)]"
          />
          <button
            type="submit"
            disabled={isPending || !emailInput.trim()}
            className="inline-flex h-11 sm:h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[var(--ad-primary)] px-4 text-sm font-medium text-[var(--ad-primary-fg)] transition-colors duration-75 hover:bg-[var(--ad-primary-hover)] cursor-pointer disabled:opacity-50"
          >
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            <span>{t('sendInviteBtn')}</span>
          </button>
        </form>
      </section>

      {/* Active Admins List */}
      <section className="overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)]">
        <header className="border-b border-[var(--ad-border)] px-5 py-4">
          <h2 className="text-base font-semibold text-[var(--ad-fg)]">
            {t('activeAdminsTitle', { count: admins.length })}
          </h2>
        </header>
        <ul className="divide-y divide-[var(--ad-border)]">
          {admins.map((admin) => (
            <li key={admin.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <AdminAvatar fullName={admin.fullName} avatarUrl={admin.avatarUrl} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--ad-fg)]">{admin.fullName}</p>
                  <p className="truncate text-xs text-[var(--ad-muted)]">{admin.email}</p>
                </div>
              </div>

              {admins.length <= 1 ? (
                <span className="shrink-0 text-xs text-[var(--ad-muted)]">
                  {t('currentlySignedIn')}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleRevokeAdmin(admin.id)}
                  disabled={isPending}
                  title={t('revoke')}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3 text-xs font-medium text-[var(--ad-fg)] transition-colors hover:border-transparent hover:bg-[var(--ad-danger-bg)] hover:text-[var(--ad-danger)] disabled:opacity-50"
                >
                  {t('revoke')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Pending / Past Invites */}
      {invites.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)]">
          <header className="border-b border-[var(--ad-border)] px-5 py-4">
            <h2 className="text-base font-semibold text-[var(--ad-fg)]">
              {t('pendingInvitesTitle', {
                count: invites.filter((i) => i.status === 'PENDING').length,
              })}
            </h2>
          </header>
          <ul className="divide-y divide-[var(--ad-border)]">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-col gap-2.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-[var(--ad-fg)]">
                      {invite.email}
                    </span>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--ad-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--ad-neutral-fg)]">
                      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                      <span>
                        {invite.status === 'PENDING' ? t('pendingStatus') : t('activatedStatus')}
                      </span>
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--ad-muted)]">
                    {t('sentAt', { date: formatDateTime(invite.createdAt, locale) })}
                    {invite.status === 'ACCEPTED' && invite.acceptedAt
                      ? ` · ${t('activatedAt', { date: formatDateTime(invite.acceptedAt, locale) })}`
                      : ''}
                  </p>
                </div>

                {invite.status === 'PENDING' && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyInviteLink(invite.email)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-2.5 text-xs font-medium text-[var(--ad-fg)] hover:bg-[var(--ad-btn-hover)]"
                    >
                      {copiedEmail === invite.email ? (
                        <>
                          <Check className="size-3.5" aria-hidden="true" />
                          <span>{t('copiedLink')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" aria-hidden="true" />
                          <span>{t('copyLink')}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResendEmail(invite.id)}
                      disabled={isPending}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-2.5 text-xs font-medium text-[var(--ad-fg)] hover:bg-[var(--ad-btn-hover)] disabled:opacity-50"
                    >
                      <Send className="size-3" aria-hidden="true" />
                      <span>{t('resendEmail')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevokeInvite(invite.id)}
                      disabled={isPending}
                      className="inline-flex h-8 cursor-pointer items-center rounded-lg px-2.5 text-xs font-medium text-[var(--ad-muted)] transition-colors hover:bg-[var(--ad-danger-bg)] hover:text-[var(--ad-danger)] disabled:opacity-50"
                    >
                      {t('cancelInvite')}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
