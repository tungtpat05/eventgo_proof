'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { ProductBrand } from '@/components/product-brand/product-brand';
import { useCustomerLayout } from '@/features/dashboard/context/customer-layout-context';
import {
  FolderKanban,
  ScanEye,
  CheckCheck,
  LayoutDashboard,
  BarChart3,
  CreditCard,
  UserCircle,
  X,
} from 'lucide-react';

export function Sidebar() {
  const pathname = usePathname();
  const t = useTranslations('common');
  const { collapsed, mobileMenuOpen, closeMobileMenu } = useCustomerLayout();

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMobileMenu();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen, closeMobileMenu]);

  const operationsNav = [
    {
      name: t('nav.dashboard'),
      shortName: t('nav.shortDashboard'),
      href: '/dashboard',
      icon: LayoutDashboard,
      active: pathname === '/dashboard',
    },
    {
      name: t('nav.managedCampaigns'),
      shortName: t('nav.shortCampaigns'),
      href: '/campaigns/managed',
      icon: FolderKanban,
      active:
        pathname === '/campaigns' ||
        pathname.startsWith('/campaigns/managed') ||
        (pathname.startsWith('/campaigns/') &&
          !pathname.startsWith('/campaigns/supervision') &&
          !pathname.startsWith('/campaigns/approvals')),
    },
    {
      name: t('nav.supervisionCampaigns'),
      shortName: t('nav.shortSupervision'),
      href: '/campaigns/supervision',
      icon: ScanEye,
      active: pathname.startsWith('/campaigns/supervision'),
    },
    {
      name: t('nav.approvalCampaigns'),
      shortName: t('nav.shortApprovals'),
      href: '/campaigns/approvals',
      icon: CheckCheck,
      active: pathname.startsWith('/campaigns/approvals') || pathname.startsWith('/approvals'),
    },
    {
      name: t('nav.reports'),
      shortName: t('nav.shortReports'),
      href: '/reports',
      icon: BarChart3,
      active: pathname.startsWith('/reports'),
    },
  ];

  const accountNav = [
    {
      name: t('header.controls.billingButton'),
      href: '/settings/billing',
      icon: CreditCard,
      active: pathname.startsWith('/settings/billing'),
    },
    {
      name: t('header.controls.accountInfo'),
      href: '/account',
      icon: UserCircle,
      active: pathname.startsWith('/account') || pathname.startsWith('/profile'),
    },
  ];

  return (
    <>
      {/* Desktop Sidebar Rail (w-60 expanded <-> w-16 collapsed) */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          'hidden lg:flex lg:flex-col shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] transition-[width] duration-200 ease-out z-30 print:hidden',
          collapsed ? 'w-16' : 'w-60'
        )}
      >
        <div
          className={cn(
            'flex h-14 items-center border-b border-[var(--cust-border,#e4e4e7)] shrink-0',
            collapsed ? 'justify-center px-2' : 'px-4'
          )}
        >
          <Link href="/dashboard" className="min-w-0 flex items-center">
            <ProductBrand
              variant="lime"
              collapsed={collapsed}
              name={t('brand.title')}
            />
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
          <div>
            {!collapsed && (
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--cust-muted,#52525b)]/80">
                {t('nav.operationsGroup')}
              </p>
            )}
            <nav className="space-y-1">
              {operationsNav.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.name : undefined}
                    aria-label={item.name}
                    className={cn(
                      'group relative flex items-center rounded-xl text-[13.5px] transition-colors',
                      collapsed
                        ? 'h-10 w-10 mx-auto justify-center'
                        : 'gap-2.5 px-2.5 py-2',
                      item.active
                        ? 'bg-[var(--cust-hover,#f0f0f3)] text-[var(--cust-fg,#18181b)] font-semibold'
                        : 'text-[var(--cust-muted,#52525b)] font-medium hover:bg-[var(--cust-hover,#f0f0f3)] hover:text-[var(--cust-fg,#18181b)]'
                    )}
                  >
                    {item.active && !collapsed && (
                      <span
                        className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-1 rounded-r-full bg-[var(--cust-brand-tile,#e2f051)]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        item.active
                          ? 'text-[var(--cust-fg,#18181b)]'
                          : 'text-[var(--cust-muted,#52525b)] group-hover:text-[var(--cust-fg,#18181b)]'
                      )}
                    />
                    {!collapsed && <span className="truncate">{item.name}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-[var(--cust-border,#e4e4e7)] pt-4">
            {!collapsed && (
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--cust-muted,#52525b)]/80">
                {t('nav.accountGroup')}
              </p>
            )}
            <nav className="space-y-1">
              {accountNav.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.name : undefined}
                    aria-label={item.name}
                    className={cn(
                      'group relative flex items-center rounded-xl text-[13.5px] transition-colors',
                      collapsed
                        ? 'h-10 w-10 mx-auto justify-center'
                        : 'gap-2.5 px-2.5 py-2',
                      item.active
                        ? 'bg-[var(--cust-hover,#f0f0f3)] text-[var(--cust-fg,#18181b)] font-semibold'
                        : 'text-[var(--cust-muted,#52525b)] font-medium hover:bg-[var(--cust-hover,#f0f0f3)] hover:text-[var(--cust-fg,#18181b)]'
                    )}
                  >
                    {item.active && !collapsed && (
                      <span
                        className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-1 rounded-r-full bg-[var(--cust-brand-tile,#e2f051)]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        item.active
                          ? 'text-[var(--cust-fg,#18181b)]'
                          : 'text-[var(--cust-muted,#52525b)] group-hover:text-[var(--cust-fg,#18181b)]'
                      )}
                    />
                    {!collapsed && <span className="truncate">{item.name}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {!collapsed && (
          <div className="p-3 border-t border-[var(--cust-border,#e4e4e7)]">
            <div className="rounded-xl bg-[var(--cust-surface-2,#f1f1f3)] px-3 py-2 text-[11px] text-[var(--cust-muted,#52525b)] flex items-center justify-between">
              <span className="font-medium text-[var(--cust-fg,#18181b)]">EventGo Proof</span>
              <span className="font-mono text-[10px]">v1.0</span>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Slide-In Navigation Drawer */}
      <div
        data-open={mobileMenuOpen}
        className={cn('cust-drawer-wrap lg:hidden fixed inset-0 z-50 print:hidden', !mobileMenuOpen && 'pointer-events-none')}
        aria-hidden={!mobileMenuOpen}
      >
        <div
          onClick={closeMobileMenu}
          className="cust-drawer-backdrop fixed inset-0 bg-black/35"
        />
        <aside
          data-open={mobileMenuOpen}
          aria-label="Mobile menu"
          className="cust-drawer-panel fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-[var(--cust-surface,#ffffff)] border-r border-[var(--cust-border,#e4e4e7)] flex flex-col shadow-xl"
        >
          <div className="flex h-14 items-center justify-between px-4 border-b border-[var(--cust-border,#e4e4e7)]">
            <Link href="/dashboard" onClick={closeMobileMenu}>
              <ProductBrand variant="lime" name={t('brand.title')} />
            </Link>
            <button
              type="button"
              onClick={closeMobileMenu}
              aria-label={t('nav.closeMenu')}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--cust-muted,#52525b)] hover:bg-[var(--cust-hover,#f0f0f3)] hover:text-[var(--cust-fg,#18181b)] cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-5">
            <div>
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--cust-muted,#52525b)]/80">
                {t('nav.operationsGroup')}
              </p>
              <nav className="space-y-1">
                {operationsNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeMobileMenu}
                      className={cn(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
                        item.active
                          ? 'bg-[var(--cust-hover,#f0f0f3)] text-[var(--cust-fg,#18181b)] font-semibold'
                          : 'text-[var(--cust-muted,#52525b)] font-medium hover:bg-[var(--cust-hover,#f0f0f3)]'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.name}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="border-t border-[var(--cust-border,#e4e4e7)] pt-4">
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--cust-muted,#52525b)]/80">
                {t('nav.accountGroup')}
              </p>
              <nav className="space-y-1">
                {accountNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeMobileMenu}
                      className={cn(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
                        item.active
                          ? 'bg-[var(--cust-hover,#f0f0f3)] text-[var(--cust-fg,#18181b)] font-semibold'
                          : 'text-[var(--cust-muted,#52525b)] font-medium hover:bg-[var(--cust-hover,#f0f0f3)]'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.name}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Bottom Navigation Bar (5 concise tabs, pb-safe for field ops) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)]/95 backdrop-blur-sm pb-safe print:hidden"
        style={{ paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))' }}
      >
        <div className="grid grid-cols-5 h-15 px-1">
          {operationsNav.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] leading-tight transition-colors',
                  item.active
                    ? 'text-[var(--cust-fg,#18181b)] font-semibold'
                    : 'text-[var(--cust-muted,#52525b)] font-medium hover:text-[var(--cust-fg,#18181b)]'
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-10 items-center justify-center rounded-full transition-colors',
                    item.active && 'bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)]'
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate max-w-full">{item.shortName}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
