'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { UserProfile } from '@/domain/entities';
import { signOutAction, switchPersonaViewAction } from '@/features/auth/actions/auth-actions';
import {
  LogOut,
  ChevronDown,
  UserCircle,
  ChevronRight,
  Menu,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAdminLayout } from '../context/admin-layout-context';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { useTranslations } from 'next-intl';

interface AdminHeaderProps {
  user: UserProfile;
}

interface AdminBreadcrumb {
  group?: string;
  groupHref?: string;
  title: string;
}

function getAdminBreadcrumb(
  pathname: string,
  t: (key: string) => string
): AdminBreadcrumb {
  if (pathname === '/admin' || pathname === '/admin/dashboard') {
    return { group: t('breadcrumbRoot'), title: t('breadcrumbs.dashboard') };
  }
  if (pathname.startsWith('/admin/transactions')) {
    return { group: t('breadcrumbs.groupBilling'), title: t('breadcrumbs.transactions') };
  }
  if (pathname.startsWith('/admin/subscriptions')) {
    return { group: t('breadcrumbs.groupBilling'), title: t('breadcrumbs.subscriptions') };
  }
  if (pathname.startsWith('/admin/plans')) {
    return { group: t('breadcrumbs.groupBilling'), title: t('breadcrumbs.plans') };
  }
  if (pathname.startsWith('/admin/payment-settings')) {
    return { group: t('breadcrumbs.groupBilling'), title: t('breadcrumbs.paymentSettings') };
  }
  if (pathname === '/admin/templates/new') {
    return {
      group: t('breadcrumbs.groupTemplates'),
      groupHref: '/admin/templates',
      title: t('breadcrumbs.templatesNew'),
    };
  }
  if (pathname.startsWith('/admin/templates')) {
    return { group: t('breadcrumbs.groupTemplates'), title: t('breadcrumbs.templates') };
  }
  if (pathname.startsWith('/admin/admins')) {
    return { group: t('breadcrumbs.groupAdmins'), title: t('breadcrumbs.admins') };
  }
  if (pathname.startsWith('/admin/profile')) {
    return { group: t('breadcrumbs.groupAccount'), title: t('breadcrumbs.profile') };
  }
  return { title: t('breadcrumbs.fallback') };
}

export function AdminHeader({ user }: AdminHeaderProps) {
  const pathname = usePathname();
  const t = useTranslations('admin.header');
  const { toggleSidebar, sidebarCollapsed, toggleSidebarCollapsed } = useAdminLayout();
  const breadcrumb = getAdminBreadcrumb(pathname, t);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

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

  const userInitial = user.fullName ? user.fullName.charAt(0).toUpperCase() : 'A';

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--ad-border)] bg-[var(--ad-surface)] px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        {/* Mobile Hamburger */}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={t('openMenu')}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-[var(--ad-fg)]/70 transition-colors hover:bg-[var(--ad-item-hover)] hover:text-[var(--ad-fg)] lg:hidden cursor-pointer"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>

        {/* Desktop Sidebar Collapse Toggle (Clean <-> Rail) */}
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-label={sidebarCollapsed ? t('expandSidebar') : t('collapseSidebar')}
          aria-expanded={!sidebarCollapsed}
          title={sidebarCollapsed ? t('expandSidebar') : t('collapseSidebar')}
          className="hidden lg:inline-flex size-9 items-center justify-center rounded-lg text-[var(--ad-fg)]/70 transition-colors hover:bg-[var(--ad-item-hover)] hover:text-[var(--ad-fg)] cursor-pointer"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="size-4" aria-hidden="true" />
          )}
        </button>

        {/* 1-Line Breadcrumb (hide parent group on xs mobile so title remains readable) */}
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          {breadcrumb.group ? (
            <>
              {breadcrumb.groupHref ? (
                <Link
                  href={breadcrumb.groupHref}
                  className="hidden sm:inline shrink-0 text-[var(--ad-muted)] transition-colors hover:text-[var(--ad-fg)]"
                >
                  {breadcrumb.group}
                </Link>
              ) : (
                <span className="hidden sm:inline shrink-0 text-[var(--ad-muted)] select-none">{breadcrumb.group}</span>
              )}
              <ChevronRight className="hidden sm:block size-3.5 shrink-0 text-[var(--ad-muted)]" aria-hidden="true" />
              <span className="truncate font-medium text-[var(--ad-fg)]">{breadcrumb.title}</span>
            </>
          ) : (
            <span className="truncate font-medium text-[var(--ad-fg)]">{breadcrumb.title}</span>
          )}
        </nav>
      </div>

      {/* Right Action Cluster */}
      <div className="flex shrink-0 items-center gap-2">
        <LanguageSwitcher variant="neutral" />

        {/* User Menu */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            aria-haspopup="true"
            className="flex h-9 items-center gap-2 rounded-lg px-2 text-sm font-medium text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-item-hover)] cursor-pointer"
          >
            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--ad-secondary)] text-xs font-semibold text-[var(--ad-fg)] overflow-hidden">
              {user.avatarUrl ? (
                <Image
                  src={user.avatarUrl}
                  alt={user.fullName}
                  width={28}
                  height={28}
                  unoptimized
                  referrerPolicy="no-referrer"
                  className="size-full object-cover"
                />
              ) : (
                <span>{userInitial}</span>
              )}
            </div>
            {user.fullName && (
              <span className="hidden md:inline max-w-[140px] truncate">{user.fullName}</span>
            )}
            <ChevronDown
              className={`size-3.5 text-[var(--ad-muted)] transition-transform duration-200 ${
                isOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {isOpen && (
            <div className="absolute right-0 top-11 z-50 w-64 rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface-overlay)] p-1 shadow-[var(--ad-shadow-popover)]">
              <div className="px-3 py-2 text-xs text-[var(--ad-muted)] border-b border-[var(--ad-border)]">
                <p className="font-medium text-[var(--ad-fg)] truncate">{user.fullName}</p>
                <p className="truncate mt-0.5">{user.email}</p>
              </div>

              <div className="py-1 space-y-1">
                <Link
                  href="/admin/profile"
                  onClick={() => setIsOpen(false)}
                  className="flex min-h-9 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-item-hover)]"
                >
                  <UserCircle className="size-4 text-[var(--ad-muted)] shrink-0" aria-hidden="true" />
                  <span>{t('accountInfo')}</span>
                </Link>

                <form action={() => switchPersonaViewAction('client')} className="w-full">
                  <button
                    type="submit"
                    title={t('viewClientTitle')}
                    className="flex min-h-9 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-item-hover)] cursor-pointer"
                  >
                    <ExternalLink className="size-4 text-[var(--ad-muted)] shrink-0" aria-hidden="true" />
                    <span>{t('enterClientWorkspace')}</span>
                  </button>
                </form>
              </div>

              <div className="pt-1 border-t border-[var(--ad-border)]">
                <form action={signOutAction}>
                  <button
                    type="submit"
                    className="group flex min-h-9 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-danger-bg)] hover:text-[var(--ad-danger)] cursor-pointer"
                  >
                    <LogOut className="size-4 text-[var(--ad-muted)] group-hover:text-[var(--ad-danger)] shrink-0" aria-hidden="true" />
                    <span>{t('signOut')}</span>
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
