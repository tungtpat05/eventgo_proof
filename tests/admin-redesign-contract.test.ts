import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('ProductMark uses custom slanted-E SVG geometry with currentColor and zero Lucide dependency', () => {
  const markPath = path.resolve(process.cwd(), 'src/components/product-brand/product-mark.tsx');
  assert.ok(fs.existsSync(markPath), 'src/components/product-brand/product-mark.tsx must exist');
  const markContent = fs.readFileSync(markPath, 'utf8');
  assert.ok(markContent.includes('viewBox="0 0 24 24"'), 'ProductMark must have viewBox="0 0 24 24"');
  assert.ok(markContent.includes('fill="currentColor"'), 'ProductMark must use fill="currentColor"');
  assert.ok(!markContent.includes('lucide-react'), 'ProductMark must not import lucide-react icons');

  const iconSvgPath = path.resolve(process.cwd(), 'src/app/icon.svg');
  const iconSvg = fs.readFileSync(iconSvgPath, 'utf8');
  assert.ok(!iconSvg.includes('linearGradient'), 'icon.svg must replace legacy blue gradient shield with flat monochrome mark');
});

test('Admin shell CSS isolates monochrome tokens cleanly without touching globals.css', () => {
  const adminCssPath = path.resolve(process.cwd(), 'src/app/(admin)/admin/admin.css');
  assert.ok(fs.existsSync(adminCssPath), 'admin.css must exist');
  const css = fs.readFileSync(adminCssPath, 'utf8');
  assert.ok(css.includes('.admin-shell'), 'Must scope tokens under .admin-shell');
  assert.ok(css.includes('#181818'), 'Must use neutral monochrome primary #181818');
  assert.ok(css.includes('#f4f4f6'), 'Must use Clean canvas #f4f4f6');
});

test('Admin layout context supports collapsible desktop rail alongside mobile drawer', () => {
  const ctxPath = path.resolve(process.cwd(), 'src/features/admin/context/admin-layout-context.tsx');
  const ctx = fs.readFileSync(ctxPath, 'utf8');
  assert.ok(ctx.includes('sidebarCollapsed'), 'Context must expose sidebarCollapsed state');
  assert.ok(ctx.includes('toggleSidebarCollapsed'), 'Context must expose toggleSidebarCollapsed action');
});

test('Admin UI replaces browser-default selects and native table checkboxes with custom controls', () => {
  const toolbarPath = path.resolve(process.cwd(), 'src/components/shared/data-table-toolbar.tsx');
  const toolbar = fs.readFileSync(toolbarPath, 'utf8');
  assert.ok(!toolbar.includes('<select'), 'DataTableToolbar must replace native <select> with custom popover filter menus');

  const subsPath = path.resolve(process.cwd(), 'src/features/admin/components/admin-subscriptions-view.tsx');
  const subs = fs.readFileSync(subsPath, 'utf8');
  assert.ok(!subs.includes('type="checkbox"'), 'AdminSubscriptionsView must replace native 16px checkboxes with accessible custom role="checkbox" buttons');
  assert.ok(subs.includes('role="checkbox"'), 'AdminSubscriptionsView must render role="checkbox" buttons');

  const dashPath = path.resolve(process.cwd(), 'src/features/admin/components/admin-dashboard-view.tsx');
  const dash = fs.readFileSync(dashPath, 'utf8');
  assert.ok(!dash.includes('quickShortcuts'), 'AdminDashboardView must remove duplicate quickShortcuts block matching Option A');
  assert.ok(!dash.includes('bg-gradient-to-t'), 'AdminDashboardView must replace gradient bars with crisp monochrome bars');
});

test('Admin route segments define tailored loading skeletons without reusing the dashboard chart elsewhere', () => {
  const skeletonsPath = path.resolve(process.cwd(), 'src/features/admin/components/admin-skeletons.tsx');
  assert.ok(fs.existsSync(skeletonsPath), 'admin-skeletons.tsx must exist with shared route-matched skeletons');
  const skeletonsSrc = fs.readFileSync(skeletonsPath, 'utf8');

  assert.ok(skeletonsSrc.includes('aria-busy="true"'), 'Skeletons must expose aria-busy="true"');
  assert.ok(skeletonsSrc.includes('motion-reduce:animate-none'), 'Skeleton pulses must respect prefers-reduced-motion');
  assert.ok(skeletonsSrc.includes('role="status"'), 'Skeletons must expose accessible sr-only status');
  assert.ok(!skeletonsSrc.includes('Loader2'), 'Skeletons must not show centered spinner fallbacks');

  // Parent segments that have nested routes must NOT own a shadowing loading.tsx
  assert.ok(
    !fs.existsSync(path.resolve(process.cwd(), 'src/app/(admin)/admin/loading.tsx')),
    'src/app/(admin)/admin/loading.tsx must not exist or it shadows every child route skeleton at B:0'
  );
  assert.ok(
    !fs.existsSync(path.resolve(process.cwd(), 'src/app/(admin)/admin/templates/loading.tsx')),
    'src/app/(admin)/admin/templates/loading.tsx must not exist or it shadows templates/new/loading.tsx'
  );

  const templatesPagePath = path.resolve(process.cwd(), 'src/app/(admin)/admin/templates/page.tsx');
  const templatesPageSrc = fs.readFileSync(templatesPagePath, 'utf8');
  assert.ok(
    templatesPageSrc.includes('Suspense') && templatesPageSrc.includes('AdminTemplatesSkeleton'),
    'src/app/(admin)/admin/templates/page.tsx must stream AdminTemplatesSkeleton inside <Suspense>'
  );

  const routeSkeletonMap: Array<[string, string]> = [
    ['src/app/(admin)/admin/dashboard/loading.tsx', 'AdminDashboardSkeleton'],
    ['src/app/(admin)/admin/transactions/loading.tsx', 'AdminTransactionsSkeleton'],
    ['src/app/(admin)/admin/subscriptions/loading.tsx', 'AdminSubscriptionsSkeleton'],
    ['src/app/(admin)/admin/plans/loading.tsx', 'AdminPlansSkeleton'],
    ['src/app/(admin)/admin/payment-settings/loading.tsx', 'AdminPaymentSettingsSkeleton'],
    ['src/app/(admin)/admin/templates/new/loading.tsx', 'AdminTemplateNewSkeleton'],
    ['src/app/(admin)/admin/admins/loading.tsx', 'AdminMembersSkeleton'],
    ['src/app/(admin)/admin/profile/loading.tsx', 'AdminProfileSkeleton'],
  ];

  for (const [relPath, expectedComponent] of routeSkeletonMap) {
    assert.ok(
      skeletonsSrc.includes(`export function ${expectedComponent}`),
      `admin-skeletons.tsx must export ${expectedComponent}`
    );
    const fullPath = path.resolve(process.cwd(), relPath);
    assert.ok(fs.existsSync(fullPath), `${relPath} must exist`);
    const routeSrc = fs.readFileSync(fullPath, 'utf8');
    assert.ok(
      routeSrc.includes(expectedComponent),
      `${relPath} must render ${expectedComponent}`
    );
    assert.ok(!routeSrc.trimStart().startsWith('export default async'), `${relPath} must stay synchronous so Next.js streams it immediately`);
  }
});

test('AdminHeader user dropdown keeps client workspace action concise, left-aligned, and single-line friendly', () => {
  const viAdmin = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/admin.json'), 'utf8')
  );
  const enAdmin = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/en/admin.json'), 'utf8')
  );

  assert.equal(viAdmin.header.enterClientWorkspace, 'Vào Workspace Khách');
  assert.equal(enAdmin.header.enterClientWorkspace, 'Enter Client Workspace');

  const headerPath = path.resolve(process.cwd(), 'src/features/admin/components/admin-header.tsx');
  const headerSrc = fs.readFileSync(headerPath, 'utf8');

  assert.ok(!headerSrc.includes('w-56 rounded-2xl'), 'AdminHeader dropdown must not be constrained to w-56');
  assert.ok(headerSrc.includes('w-64 rounded-2xl'), 'AdminHeader dropdown must match w-64 width so action labels fit on one line');
  assert.ok(
    headerSrc.includes('flex min-h-9 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm'),
    'AdminHeader dropdown action items must use min-h-9 py-2 text-left to avoid centered or clipped wrapping'
  );
});
