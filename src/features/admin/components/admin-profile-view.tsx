import React from 'react';
import Image from 'next/image';
import { UserProfile } from '@/domain/entities';
import { signOutAction } from '@/features/auth/actions/auth-actions';
import { LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface AdminProfileViewProps {
  user: UserProfile;
}

export function AdminProfileView({ user }: AdminProfileViewProps) {
  const t = useTranslations('admin.profile');
  const initial = user.fullName ? user.fullName.charAt(0).toUpperCase() : 'A';

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--ad-fg)]">{t('title')}</h1>

      <section className="overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)]">
        <div className="flex items-center gap-4 border-b border-[var(--ad-border)] p-5">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[var(--ad-bg)] text-lg font-semibold text-[var(--ad-fg)] overflow-hidden">
            {user.avatarUrl ? (
              <Image
                src={user.avatarUrl}
                alt={user.fullName}
                width={56}
                height={56}
                unoptimized
                referrerPolicy="no-referrer"
                className="size-full object-cover"
              />
            ) : (
              <span>{initial}</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-base font-semibold text-[var(--ad-fg)]">
                {user.fullName}
              </p>
              <span className="inline-flex items-center rounded-full bg-[var(--ad-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--ad-neutral-fg)]">
                {t('roleBadge')}
              </span>
            </div>
            <p className="truncate text-sm text-[var(--ad-muted)] mt-0.5">{user.email}</p>
          </div>
        </div>

        <dl className="divide-y divide-[var(--ad-border)] text-sm">
          <div className="flex items-center justify-between gap-4 px-5 py-3.5">
            <dt className="text-[var(--ad-muted)]">{t('fullName')}</dt>
            <dd className="font-medium text-right text-[var(--ad-fg)]">{user.fullName}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-3.5">
            <dt className="text-[var(--ad-muted)]">{t('email')}</dt>
            <dd className="font-medium text-right text-[var(--ad-fg)]">{user.email}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-3.5">
            <dt className="text-[var(--ad-muted)]">Auth</dt>
            <dd>
              <span className="inline-flex items-center rounded-full bg-[var(--ad-neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--ad-neutral-fg)]">
                Google OAuth
              </span>
            </dd>
          </div>
        </dl>

        <footer className="flex justify-end border-t border-[var(--ad-border)] px-5 py-4">
          <form action={signOutAction}>
            <button
              type="submit"
              className="group inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3.5 text-sm font-medium text-[var(--ad-fg)] transition-colors hover:border-transparent hover:bg-[var(--ad-danger-bg)] hover:text-[var(--ad-danger)] cursor-pointer"
            >
              <LogOut className="size-4 text-[var(--ad-muted)] group-hover:text-[var(--ad-danger)]" aria-hidden="true" />
              <span>{t('signOut')}</span>
            </button>
          </form>
        </footer>
      </section>
    </div>
  );
}
