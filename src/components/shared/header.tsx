'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { UserProfile } from '@/domain/entities';
import { SubscriptionPlanTier } from '@/domain/enums';
import { signOutAction, switchPersonaViewAction } from '@/features/auth/actions/auth-actions';
import { useCustomerLayout } from '@/features/dashboard/context/customer-layout-context';
import {
  User,
  LogOut,
  ChevronDown,
  UserCircle,
  CreditCard,
  ChevronRight,
  ShieldCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { LanguageSwitcher } from '@/components/shared/language-switcher';

interface HeaderProps {
  user?: UserProfile;
}

function getPlanBadgeInfo(plan?: string) {
  switch (plan) {
    case 'PRO':
    case SubscriptionPlanTier.PRO:
      return {
        label: 'Pro',
        activeDot: true,
        className: 'bg-[#18181b] text-[#e2f051] border-[#18181b]',
      };
    case 'STARTER':
    case SubscriptionPlanTier.STARTER:
      return {
        label: 'Starter',
        activeDot: true,
        className: 'bg-[#e2f051]/45 text-[#18181b] border-[#d3e140]',
      };
    default:
      return {
        label: 'Free',
        activeDot: false,
        className: 'bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-muted,#52525b)] border-[var(--cust-border,#e4e4e7)]',
      };
  }
}

function getClientBreadcrumb(
  pathname: string,
  t: (key: string) => string,
  tNav: (key: string) => string
): { group?: string; groupHref?: string; title: string } {
  if (pathname === '/dashboard') {
    return { group: tNav('workspaceRoot'), groupHref: '/dashboard', title: t('breadcrumbs.overview') };
  }
  if (pathname.startsWith('/campaigns/supervision')) {
    return { group: t('breadcrumbs.campaigns'), groupHref: '/campaigns/managed', title: t('breadcrumbs.supervision') };
  }
  if (pathname.startsWith('/campaigns/approvals')) {
    return { group: t('breadcrumbs.campaigns'), groupHref: '/campaigns/managed', title: t('breadcrumbs.approvals') };
  }
  if (pathname.startsWith('/campaigns/new')) {
    return { group: t('breadcrumbs.campaigns'), groupHref: '/campaigns/managed', title: t('breadcrumbs.newCampaign') };
  }
  if (pathname.startsWith('/campaigns/managed')) {
    return { group: tNav('workspaceRoot'), groupHref: '/dashboard', title: t('breadcrumbs.managedCampaigns') };
  }
  if (pathname.startsWith('/campaigns/')) {
    return { group: t('breadcrumbs.campaigns'), groupHref: '/campaigns/managed', title: t('breadcrumbs.campaignDetail') };
  }
  if (pathname === '/campaigns') {
    return { group: tNav('workspaceRoot'), groupHref: '/dashboard', title: t('breadcrumbs.managedCampaigns') };
  }
  if (pathname.startsWith('/reports')) {
    return { title: t('breadcrumbs.reports') };
  }
  if (pathname.startsWith('/locations')) {
    return { title: t('breadcrumbs.locations') };
  }
  if (pathname.startsWith('/settings/billing')) {
    return { group: tNav('accountGroup'), groupHref: '/account', title: t('breadcrumbs.billing') };
  }
  if (pathname.startsWith('/account') || pathname.startsWith('/profile')) {
    return { group: tNav('accountGroup'), groupHref: '/settings/billing', title: t('breadcrumbs.account') };
  }
  return { title: 'EventGo Proof' };
}

export function Header({ user }: HeaderProps) {
  const pathname = usePathname();
  const tHeader = useTranslations('common.header');
  const tNav = useTranslations('common.nav');
  const { collapsed, toggleCollapsed, openMobileMenu } = useCustomerLayout();

  const breadcrumb = getClientBreadcrumb(pathname, tHeader, tNav);
  const [isOpen, setIsOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const planInfo = getPlanBadgeInfo(user?.plan);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]/95 px-3 sm:px-5 backdrop-blur-sm print:hidden">
      {/* Left: Rail Toggle / Mobile Menu + Breadcrumbs */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? tNav('expandSidebar') : tNav('collapseSidebar')}
          title={collapsed ? tNav('expandSidebar') : tNav('collapseSidebar')}
          className="hidden lg:inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-hover,#f0f0f3)] hover:text-[var(--cust-fg,#18181b)] transition-colors cursor-pointer"
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={openMobileMenu}
          aria-label={tNav('openMenu')}
          className="lg:hidden inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-hover,#f0f0f3)] transition-colors cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-[13px] font-medium min-w-0">
          {breadcrumb.group ? (
            <>
              {breadcrumb.groupHref ? (
                <Link
                  href={breadcrumb.groupHref}
                  className="text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)] transition-colors shrink-0 hidden sm:inline"
                >
                  {breadcrumb.group}
                </Link>
              ) : (
                <span className="text-[var(--cust-muted,#52525b)] select-none shrink-0 hidden sm:inline">
                  {breadcrumb.group}
                </span>
              )}
              <ChevronRight className="h-3.5 w-3.5 text-[var(--cust-border,#e4e4e7)] shrink-0 hidden sm:inline" aria-hidden="true" />
              <span className="font-semibold text-[var(--cust-fg,#18181b)] truncate">
                {breadcrumb.title}
              </span>
            </>
          ) : (
            <span className="font-semibold text-[var(--cust-fg,#18181b)] truncate">
              {breadcrumb.title}
            </span>
          )}
        </nav>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <LanguageSwitcher variant="neutral" />

        {/* Persona Switcher: System Admin viewing Client Workspace */}
        {user?.isSystemAdmin && (
          <form action={() => switchPersonaViewAction('admin')}>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 transition-colors cursor-pointer"
              title={tHeader('controls.toAdminWorkspace')}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-amber-700 shrink-0" />
              <span className="hidden md:inline text-amber-800">{tHeader('controls.clientModeLabel')}</span>
              <span>{tHeader('controls.backToAdmin')}</span>
            </button>
          </form>
        )}

        {/* Quick link to Plan / Billing */}
        <Link
          href="/settings/billing"
          className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium bg-[var(--cust-surface,#ffffff)] text-[var(--cust-fg,#18181b)] border border-[var(--cust-border,#e4e4e7)] hover:bg-[var(--cust-hover,#f0f0f3)] transition-colors"
        >
          <span
            className={cn(
              'h-2 w-2 rounded-full shrink-0',
              planInfo.activeDot
                ? 'bg-[var(--cust-brand-tile,#e2f051)] ring-1 ring-black/15'
                : 'bg-[var(--cust-muted,#52525b)]/40'
            )}
            aria-hidden="true"
          />
          <span>{tHeader('controls.planBadge', { plan: planInfo.label })}</span>
        </Link>

        {/* User Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="flex items-center gap-2 rounded-xl py-1 px-1.5 sm:px-2 text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-hover,#f0f0f3)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cust-fg,#18181b)]/20 cursor-pointer"
            aria-expanded={isOpen}
            aria-haspopup="true"
          >
            <div className="flex h-7.5 w-7.5 items-center justify-center rounded-full bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)] border border-[var(--cust-border,#e4e4e7)] font-semibold overflow-hidden shrink-0">
              {user?.avatarUrl && !imgError ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.avatarUrl}
                  alt={user.fullName || 'User avatar'}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-4 w-4" />
              )}
            </div>
            {user?.fullName && (
              <span className="hidden md:inline text-[13px] font-medium text-[var(--cust-fg,#18181b)] max-w-[140px] truncate">
                {user.fullName}
              </span>
            )}
            <ChevronDown className={cn('h-3.5 w-3.5 text-[var(--cust-muted,#52525b)] transition-transform duration-150', isOpen && 'rotate-180')} />
          </button>

          {isOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-[var(--cust-surface,#ffffff)] p-1.5 shadow-[var(--cust-shadow-pop)] border border-[var(--cust-border,#e4e4e7)] z-50 divide-y divide-[var(--cust-border,#e4e4e7)]">
              <div className="px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--cust-fg,#18181b)] truncate">
                    {user?.fullName || tHeader('controls.defaultUser')}
                  </p>
                  <span
                    className={cn(
                      'inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full leading-none border shrink-0',
                      planInfo.className
                    )}
                  >
                    {planInfo.label}
                  </span>
                </div>
                {user?.email && (
                  <p className="text-[11px] text-[var(--cust-muted,#52525b)] truncate mt-1">{user.email}</p>
                )}
                {user?.isSystemAdmin && (
                  <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    <ShieldCheck className="h-3 w-3 text-amber-700" />
                    {tHeader('controls.systemAdminBadge')}
                  </div>
                )}
              </div>

              <div className="py-1">
                {user?.isSystemAdmin && (
                  <form action={() => switchPersonaViewAction('admin')} className="w-full">
                    <button
                      type="submit"
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 transition-colors cursor-pointer"
                    >
                      <ShieldCheck className="h-4 w-4 text-amber-700" />
                      {tHeader('controls.toAdminWorkspace')}
                    </button>
                  </form>
                )}

                <Link
                  href="/account"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-hover,#f0f0f3)] transition-colors"
                >
                  <UserCircle className="h-4 w-4 text-[var(--cust-muted,#52525b)]" />
                  {tHeader('controls.accountInfo')}
                </Link>

                <Link
                  href="/settings/billing"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-hover,#f0f0f3)] transition-colors"
                >
                  <CreditCard className="h-4 w-4 text-[var(--cust-muted,#52525b)]" />
                  {tHeader('controls.billingSettings')}
                </Link>
              </div>

              <div className="py-1">
                <form action={signOutAction}>
                  <button
                    type="submit"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-4 w-4 text-rose-600" />
                    {tHeader('controls.signOut')}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
