import Link from 'next/link';
import Image from 'next/image';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { signOutAction } from '@/features/auth/actions/auth-actions';
import { LogOut, CreditCard, ShieldCheck } from 'lucide-react';
import { Metadata } from 'next';
import { cn } from '@/lib/utils';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common.account');
  return { title: t('metaTitle') };
}

export default async function AccountPage() {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    redirect('/login');
  }
  const user = session.user;
  const t = await getTranslations('common.account');

  const planLabel = user.plan === 'PRO' ? 'Pro' : user.plan === 'STARTER' ? 'Starter' : 'Free';
  const planClass =
    user.plan === 'PRO'
      ? 'bg-[#18181b] text-[#e2f051] border-[#18181b]'
      : user.plan === 'STARTER'
        ? 'bg-[#e2f051]/55 text-[#18181b] border-[#d3e140]'
        : 'bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-muted,#52525b)] border-[var(--cust-border,#e4e4e7)]';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
            {t('title')}
          </h1>
          <p className="text-sm text-[var(--cust-muted,#52525b)] mt-1">
            {t('subtitle')}
          </p>
        </div>
        <Link href="/settings/billing">
          <Button variant="outline" size="sm" className="gap-1.5">
            <CreditCard className="h-4 w-4" />
            <span>{t('manageBilling')}</span>
          </Button>
        </Link>
      </div>

      <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)] overflow-hidden">
        <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45">
          <CardTitle className="text-base font-bold text-[var(--cust-fg,#18181b)]">
            {t('personalInfo')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 pt-6 text-sm">
          <div className="flex items-center gap-4 pb-4 border-b border-[var(--cust-border,#e4e4e7)]">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)] border border-[var(--cust-border,#e4e4e7)] overflow-hidden font-bold shrink-0">
              {user.avatarUrl ? (
                <Image
                  src={user.avatarUrl}
                  alt={user.fullName}
                  width={64}
                  height={64}
                  unoptimized
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-xl text-[var(--cust-muted,#52525b)]">
                  {user.fullName?.charAt(0).toUpperCase() || 'U'}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-bold text-base text-[var(--cust-fg,#18181b)]">{user.fullName}</p>
                <span className={cn('inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full border', planClass)}>
                  {t('planBadge', { plan: planLabel })}
                </span>
              </div>
              <p className="text-sm text-[var(--cust-muted,#52525b)] truncate mt-0.5">{user.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-[var(--cust-surface-2,#f1f1f3)]/60 border border-[var(--cust-border,#e4e4e7)] p-3.5">
              <span className="text-xs text-[var(--cust-muted,#52525b)] block">{t('fullName')}</span>
              <p className="font-semibold text-[var(--cust-fg,#18181b)] mt-0.5">{user.fullName}</p>
            </div>
            <div className="rounded-xl bg-[var(--cust-surface-2,#f1f1f3)]/60 border border-[var(--cust-border,#e4e4e7)] p-3.5">
              <span className="text-xs text-[var(--cust-muted,#52525b)] block">{t('verifiedEmail')}</span>
              <p className="font-semibold text-[var(--cust-fg,#18181b)] mt-0.5 truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="lime" className="gap-1">
              <ShieldCheck className="h-3 w-3" />
              Google OAuth
            </Badge>
          </div>
        </CardContent>
        <CardFooter className="border-t border-[var(--cust-border,#e4e4e7)] pt-4 flex justify-end items-center bg-[var(--cust-surface-2,#f1f1f3)]/35">
          <form action={signOutAction}>
            <Button type="submit" variant="outline" className="gap-2 text-rose-700 border-rose-200 hover:bg-rose-50 hover:text-rose-800">
              <LogOut className="h-4 w-4" />
              {t('signOut')}
            </Button>
          </form>
        </CardFooter>
      </Card>
    </div>
  );
}
