'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  RefreshCw,
  Receipt,
  Landmark,
  ListChecks,
  ShieldCheck,
  ChevronDown,
  ExternalLink,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAdminLayout } from '../context/admin-layout-context';
import { ProductBrand } from '@/components/product-brand/product-brand';
import { switchPersonaViewAction } from '@/features/auth/actions/auth-actions';
import { useTranslations } from 'next-intl';

export function AdminSidebar() {
  const pathname = usePathname();
  const t = useTranslations('admin.sidebar');
  const { sidebarOpen, closeSidebar, sidebarCollapsed } = useAdminLayout();

  const billingRoutes = [
    { href: '/admin/transactions', label: t('transactions'), icon: Receipt },
    { href: '/admin/subscriptions', label: t('subscriptions'), icon: RefreshCw },
    { href: '/admin/plans', label: t('plans'), icon: Package },
    { href: '/admin/payment-settings', label: t('paymentSettings'), icon: Landmark },
  ];

  const systemRoutes = [
    { href: '/admin/templates', label: t('checklistTemplates'), icon: ListChecks },
    { href: '/admin/admins', label: t('admins'), icon: ShieldCheck },
  ];

  const isBillingActive = billingRoutes.some((item) => pathname.startsWith(item.href));
  const [billingToggle, setBillingToggle] = useState<{
    forActivePath: boolean;
    open: boolean;
  }>({ forActivePath: isBillingActive, open: true });

  const isBillingOpen =
    isBillingActive && !billingToggle.forActivePath ? true : billingToggle.open;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && sidebarOpen) {
        closeSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen, closeSidebar]);

  const isOverviewActive = pathname === '/admin/dashboard' || pathname === '/admin';

  const renderNavLink = (
    href: string,
    label: string,
    Icon: React.ComponentType<{ className?: string }>,
    active: boolean,
    isMobile: boolean,
    collapsed: boolean
  ) => (
    <Link
      key={href}
      href={href}
      title={label}
      aria-current={active ? 'page' : undefined}
      onClick={() => isMobile && closeSidebar()}
      className={cn(
        'flex h-10 w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-sm transition-colors cursor-pointer',
        active
          ? 'bg-[var(--ad-secondary)] font-medium text-[var(--ad-primary)]'
          : 'text-[var(--ad-fg)]/75 hover:bg-[var(--ad-item-hover)] hover:text-[var(--ad-fg)]'
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span
        className={cn(
          'min-w-0 flex-1 truncate transition-opacity duration-150',
          collapsed && 'opacity-0 pointer-events-none'
        )}
      >
        {label}
      </span>
    </Link>
  );

  const renderContent = (isMobile = false) => {
    const collapsed = !isMobile && sidebarCollapsed;

    return (
      <div className="flex flex-1 flex-col min-h-0 bg-[var(--ad-surface)] text-[var(--ad-fg)]">
        {/* Top brand bar matching sticky header h-16 */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--ad-border)] px-4">
          <Link
            href="/admin/dashboard"
            onClick={() => isMobile && closeSidebar()}
            className="flex min-w-0 items-center outline-hidden"
          >
            <ProductBrand name={t('brandName')} collapsed={collapsed} />
          </Link>

          {isMobile && (
            <button
              type="button"
              onClick={closeSidebar}
              aria-label={t('closeMenu')}
              className="flex size-8 items-center justify-center rounded-lg text-[var(--ad-muted)] hover:bg-[var(--ad-item-hover)] hover:text-[var(--ad-fg)] transition-colors cursor-pointer"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {/* Navigation links */}
        <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label={t('adminMenu')}>
          <div className="flex flex-col gap-1">
            {renderNavLink('/admin/dashboard', t('dashboard'), LayoutDashboard, isOverviewActive, isMobile, collapsed)}
          </div>

          {/* Group 1: Billing */}
          <div className="mt-4 relative">
            {collapsed && (
              <div className="flex h-10 items-center px-3" aria-hidden="true">
                <span className="block h-px w-4 bg-[var(--ad-border-strong)]" />
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                setBillingToggle({
                  forActivePath: isBillingActive,
                  open: !isBillingOpen,
                })
              }
              aria-expanded={isBillingOpen}
              className={cn(
                'flex h-10 w-full items-center rounded-xl px-3 text-xs font-medium uppercase tracking-wide text-[var(--ad-muted)] transition-colors hover:bg-[var(--ad-item-hover)] hover:text-[var(--ad-fg)] cursor-pointer select-none',
                collapsed && 'hidden'
              )}
            >
              <span className="truncate">{t('billing')}</span>
              <ChevronDown
                className={cn(
                  'ml-auto size-4 shrink-0 transition-transform duration-200',
                  !isBillingOpen && '-rotate-90'
                )}
              />
            </button>

            <div
              className={cn(
                'grid transition-[grid-template-rows] duration-200 ease-out',
                collapsed || isBillingOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
              )}
            >
              <div className="flex min-h-0 flex-col gap-1 overflow-hidden">
                {billingRoutes.map((sub) => {
                  const active = pathname === sub.href || pathname.startsWith(sub.href + '/');
                  return renderNavLink(sub.href, sub.label, sub.icon, active, isMobile, collapsed);
                })}
              </div>
            </div>
          </div>

          {/* Group 2: System */}
          <div className="mt-4 relative">
            {collapsed && (
              <div className="flex h-10 items-center px-3" aria-hidden="true">
                <span className="block h-px w-4 bg-[var(--ad-border-strong)]" />
              </div>
            )}
            {!collapsed && (
              <div className="flex h-10 items-center px-3 text-xs font-medium uppercase tracking-wide text-[var(--ad-muted)] select-none">
                <span className="truncate">{t('systemGroup')}</span>
              </div>
            )}
            <div className="flex flex-col gap-1">
              {systemRoutes.map((sub) => {
                const active = pathname.startsWith(sub.href);
                return renderNavLink(sub.href, sub.label, sub.icon, active, isMobile, collapsed);
              })}
            </div>
          </div>
        </nav>

        {/* Footer switch back to client workspace */}
        <div className="shrink-0 border-t border-[var(--ad-border)] p-3">
          <form action={() => switchPersonaViewAction('client')}>
            <button
              type="submit"
              title={t('clientWorkspace')}
              className="flex h-10 w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-sm text-[var(--ad-fg)]/75 transition-colors hover:bg-[var(--ad-item-hover)] hover:text-[var(--ad-fg)] cursor-pointer"
            >
              <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
              <span
                className={cn(
                  'min-w-0 flex-1 truncate text-left transition-opacity duration-150',
                  collapsed && 'opacity-0 pointer-events-none'
                )}
              >
                {t('clientWorkspace')}
              </span>
            </button>
          </form>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          'hidden lg:flex shrink-0 flex-col sticky top-0 h-screen border-r border-[var(--ad-border)] bg-[var(--ad-surface)] transition-[width] duration-200 ease-out overflow-hidden',
          sidebarCollapsed ? 'w-16' : 'w-60'
        )}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      <div className="admin-drawer-wrap lg:hidden" data-open={sidebarOpen ? 'true' : 'false'}>
        <div className="admin-drawer-backdrop" onClick={closeSidebar} aria-hidden="true" />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label={t('adminMenu')}
          aria-hidden={!sidebarOpen}
          className="admin-drawer-panel flex flex-col"
        >
          {renderContent(true)}
        </aside>
      </div>
    </>
  );
}
