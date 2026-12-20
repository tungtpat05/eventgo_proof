import React from 'react';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { createServerSupabaseClient, createAdminSupabaseClient } from '@/infrastructure/supabase/server';
import { hasSupabaseAuthCookie, verifyClaimsWithTimeout } from '@/infrastructure/supabase/auth-helpers';
import { buildInviteRetryHref, resolveInviteViewState } from '@/features/auth/utils/invite-state';
import { signInWithGoogleAction, signOutAction } from '@/features/auth/actions/auth-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ShieldCheck, Mail, AlertCircle, ArrowRight, LogOut, Briefcase, RefreshCw } from 'lucide-react';
import { redirect } from 'next/navigation';
import { Metadata } from 'next';
import { CampaignRole } from '@/domain/enums';
import { getTranslations } from 'next-intl/server';
import { getRoleLabel } from '@/lib/i18n/enum-presenters';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { ProductBrand } from '@/components/product-brand/product-brand';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.invite');
  return {
    title: `${t('campaignInviteTitle')} — EventGo Proof`,
    description: t('systemPlatformSubtitle'),
  };
}

interface InvitePageProps {
  searchParams: Promise<{
    email?: string;
    type?: string;
    campaignId?: string;
    role?: string;
  }>;
}

function InviteTopBar() {
  return (
    <header className="sticky top-0 z-40 h-14 border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="min-w-0 shrink-0">
          <ProductBrand variant="lime" name="EventGo Proof" />
        </Link>
        <LanguageSwitcher variant="neutral" />
      </div>
    </header>
  );
}

export default async function InviteAcceptancePage({ searchParams }: InvitePageProps) {
  const t = await getTranslations('auth.invite');
  const tRoles = await getTranslations('roles');
  const tErrors = await getTranslations('errors');

  const resolvedSearchParams = await searchParams;
  const { email, type = 'admin', campaignId, role } = resolvedSearchParams;
  const normalizedTargetEmail = (email || '').trim().toLowerCase();
  const isCampaignInvite = type === 'campaign' && Boolean(campaignId);

  const cookieStore = await cookies();
  const hasAuthCookie = hasSupabaseAuthCookie(cookieStore.getAll());
  const supabase = hasAuthCookie ? await createServerSupabaseClient() : null;

  // Lấy thông tin chiến dịch và xác thực claims song song (bỏ qua auth call nếu chưa có cookie)
  const [campaignResult, claims] = await Promise.all([
    isCampaignInvite && campaignId
      ? createAdminSupabaseClient()
          .from('campaigns')
          .select('title, brand_name')
          .eq('id', campaignId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      ? verifyClaimsWithTimeout(supabase, 4000)
      : Promise.resolve(null),
  ]);

  const viewState = resolveInviteViewState({
    hasAuthCookie,
    claims,
    normalizedTargetEmail,
    hasCampaignLookupError: Boolean(campaignResult.error),
  });

  if (viewState === 'recoverable_error') {
    const retryHref = buildInviteRetryHref(resolvedSearchParams);
    return (
      <div className="customer-shell min-h-screen bg-[var(--cust-bg,#f4f4f6)] text-[var(--cust-fg,#18181b)] flex flex-col">
        <InviteTopBar />
        <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <Card className="w-full max-w-md border-amber-200 bg-[var(--cust-surface,#ffffff)]">
            <CardHeader className="space-y-2 text-center pt-6">
              <div className="mx-auto mb-1 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-amber-700">
                <AlertCircle className="h-6 w-6" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                {tErrors('serverError.badge')}
              </span>
              <CardTitle className="text-xl font-bold text-[var(--cust-fg,#18181b)]">
                {tErrors('serverError.title')}
              </CardTitle>
              <CardDescription className="text-sm text-[var(--cust-muted,#52525b)]">
                {tErrors('ERR_NETWORK')}
              </CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-col gap-2.5 pb-6">
              <Link href={retryHref} className="w-full">
                <Button className="w-full gap-2">
                  <RefreshCw className="h-4 w-4" />
                  {tErrors('serverError.tryAgain')}
                </Button>
              </Link>
              <Link href="/" className="w-full">
                <Button variant="outline" className="w-full">
                  {t('backHome')}
                </Button>
              </Link>
            </CardFooter>
          </Card>
        </div>
      </div>
    );
  }

  let campaignTitle = t('defaultCampaignTitle');
  let brandName = '';
  if (campaignResult.data) {
    campaignTitle = campaignResult.data.title;
    brandName = campaignResult.data.brand_name || '';
  }

  const currentEmail = claims?.email?.toLowerCase();

  const destinationUrl = isCampaignInvite ? `/campaigns/${campaignId}` : '/admin/dashboard';

  // 1. Người dùng đã đăng nhập sẵn
  if (supabase && currentEmail && viewState === 'accept_invite') {
    if (isCampaignInvite) {
      await supabase.rpc('accept_pending_campaign_invites');
      redirect(destinationUrl);
    } else {
      await supabase.rpc('accept_pending_admin_invites');
      redirect('/admin/dashboard');
    }
  }

  // Đang đăng nhập email khác với email nhận lời mời
  if (currentEmail && viewState === 'email_mismatch') {
    return (
      <div className="customer-shell min-h-screen bg-[var(--cust-bg,#f4f4f6)] text-[var(--cust-fg,#18181b)] flex flex-col">
        <InviteTopBar />
        <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <Card className="w-full max-w-md border-amber-200 bg-[var(--cust-surface,#ffffff)]">
            <CardHeader className="space-y-1.5 text-center pt-6">
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-amber-700">
                <AlertCircle className="h-6 w-6" />
              </div>
              <CardTitle className="text-xl font-bold text-[var(--cust-fg,#18181b)]">
                {t('invalidEmailTitle')}
              </CardTitle>
              <CardDescription className="text-sm text-[var(--cust-muted,#52525b)]">
                {isCampaignInvite
                  ? t('invalidEmailCampaignDesc')
                  : t('invalidEmailAdminDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-[var(--cust-fg,#18181b)]">
              <div className="p-3.5 rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] border border-[var(--cust-border,#e4e4e7)] space-y-1.5">
                <p>{t('currentlyLoggedIn', { email: currentEmail })}</p>
                <p className="font-medium">{t('invitedEmail', { email: normalizedTargetEmail })}</p>
              </div>
              <p className="text-xs text-[var(--cust-muted,#52525b)] leading-relaxed">
                {t('switchNotice', { email: normalizedTargetEmail })}
              </p>
            </CardContent>
            <CardFooter className="flex flex-col gap-2 pb-6">
              <form action={signOutAction} className="w-full">
                <Button type="submit" variant="outline" className="w-full gap-2">
                  <LogOut className="h-4 w-4" />
                  {t('signOutThisAccount')}
                </Button>
              </form>
            </CardFooter>
          </Card>
        </div>
      </div>
    );
  }

  // 2. Chưa đăng nhập
  const roleDisplay = role && Object.values(CampaignRole).includes(role as CampaignRole)
    ? getRoleLabel(role as CampaignRole, (k: string) => tRoles(k))
    : t('defaultMemberRole');

  return (
    <div className="customer-shell min-h-screen bg-[var(--cust-bg,#f4f4f6)] text-[var(--cust-fg,#18181b)] flex flex-col">
      <InviteTopBar />
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <Card className="w-full max-w-md border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] overflow-hidden">
          <div className="h-1.5 bg-[var(--cust-brand-tile,#e2f051)]" />
          <CardHeader className="space-y-2 text-center pt-7">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)]">
              {isCampaignInvite ? <Briefcase className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
              {isCampaignInvite ? t('campaignInviteTitle') : t('adminInviteTitle')}
            </CardTitle>
            <CardDescription className="text-sm text-[var(--cust-muted,#52525b)]">
              {isCampaignInvite
                ? `${t('campaignLabel', { title: campaignTitle })}${brandName ? ` (${brandName})` : ''}`
                : t('systemPlatformSubtitle')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {normalizedTargetEmail ? (
              <div className="rounded-xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)] p-4 space-y-1.5 text-center">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cust-muted,#52525b)]">
                  {t('invitedEmailBadge')}
                </span>
                <div className="flex items-center justify-center gap-2 text-base font-bold text-[var(--cust-fg,#18181b)] break-all">
                  <Mail className="h-4 w-4 shrink-0 text-[var(--cust-fg,#18181b)]" />
                  <span>{normalizedTargetEmail}</span>
                </div>
                <p className="text-xs text-[var(--cust-muted,#52525b)] pt-1">
                  {isCampaignInvite
                    ? t('roleLabel', { role: roleDisplay })
                    : t('adminPermission')}
                </p>
              </div>
            ) : (
              <p className="text-center text-sm text-[var(--cust-muted,#52525b)]">
                {t('genericInvite')}
              </p>
            )}

            <div className="rounded-xl bg-[var(--cust-bg,#f4f4f6)] border border-[var(--cust-border,#e4e4e7)] p-3.5 text-xs text-[var(--cust-muted,#52525b)] space-y-1">
              <p className="font-semibold text-[var(--cust-fg,#18181b)]">{t('instructionsTitle')}</p>
              <p>{t('step1')}</p>
              <p>{t('step2', { email: normalizedTargetEmail || t('step2Default') })}</p>
              <p>{t('step3')}</p>
            </div>
          </CardContent>
          <CardFooter className="pb-7">
            <form action={signInWithGoogleAction} className="w-full">
              {normalizedTargetEmail && (
                <input type="hidden" name="login_hint" value={normalizedTargetEmail} />
              )}
              <input type="hidden" name="next" value={destinationUrl} />
              <Button type="submit" className="w-full h-11 gap-2">
                <span>{t('acceptButton')}</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
