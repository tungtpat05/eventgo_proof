import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Customer shell uses Clean tokens with Ink + Lime brand palette while keeping Admin monochrome isolated', () => {
  const globalsPath = path.resolve(process.cwd(), 'src/app/globals.css');
  const globals = fs.readFileSync(globalsPath, 'utf8');
  assert.ok(globals.includes('.customer-shell'), 'globals.css must scope .customer-shell tokens');
  assert.ok(globals.includes('#e2f051'), 'globals.css must define Lime brand tile #e2f051');
  assert.ok(globals.includes('#18181b'), 'globals.css must define Ink primary #18181b');

  const iconSvgPath = path.resolve(process.cwd(), 'src/app/icon.svg');
  const iconSvg = fs.readFileSync(iconSvgPath, 'utf8');
  assert.ok(iconSvg.includes('#e2f051'), 'icon.svg must render flat Lime background tile');
  assert.ok(iconSvg.includes('#18181b'), 'icon.svg must render dark Ink Slanted-E geometry');
  assert.ok(!iconSvg.includes('linearGradient'), 'icon.svg must avoid gradients');

  const brandPath = path.resolve(process.cwd(), 'src/components/product-brand/product-brand.tsx');
  const brandSrc = fs.readFileSync(brandPath, 'utf8');
  assert.ok(brandSrc.includes("'lime'"), 'ProductBrand must support lime variant for Customer UI');
  assert.ok(brandSrc.includes("variant = 'monochrome'"), 'ProductBrand must default to monochrome to keep Admin UI isolated');
});

test('Customer shell places collapse toggle in Header rather than overlapping Sidebar Logo', () => {
  const ctxPath = path.resolve(process.cwd(), 'src/features/dashboard/context/customer-layout-context.tsx');
  assert.ok(fs.existsSync(ctxPath), 'customer-layout-context.tsx must exist');
  const ctx = fs.readFileSync(ctxPath, 'utf8');
  assert.ok(ctx.includes('collapsed'), 'Context must track collapsed state');
  assert.ok(ctx.includes('toggleCollapsed'), 'Context must expose toggleCollapsed action');

  const sidebarPath = path.resolve(process.cwd(), 'src/components/shared/sidebar.tsx');
  const sidebar = fs.readFileSync(sidebarPath, 'utf8');
  assert.ok(!sidebar.includes('toggleCollapsed'), 'Sidebar must not embed collapse toggle next to Logo');
  assert.ok(sidebar.includes('variant="lime"'), 'Customer Sidebar must render Lime ProductBrand');

  const headerPath = path.resolve(process.cwd(), 'src/components/shared/header.tsx');
  const header = fs.readFileSync(headerPath, 'utf8');
  assert.ok(header.includes('toggleCollapsed'), 'Header must render the sidebar rail collapse toggle button');
});

test('Customer interactive components replace native <select> and unstyled checkboxes with custom controls', () => {
  const customerSelectFiles = [
    'src/components/shared/column-filter-inputs.tsx',
    'src/features/campaigns/components/workspace/campaign-workspace.tsx',
    'src/features/campaigns/components/member-manager.tsx',
    'src/features/submissions/components/supervisor-submit-form.tsx',
    'src/features/locations/components/location-form.tsx',
    'src/features/booths/components/booth-assignment-dialog.tsx',
    'src/features/booths/components/booth-checklist-dialog.tsx',
    'src/features/campaigns/components/wizard/step-3-checklists.tsx',
  ];

  for (const relPath of customerSelectFiles) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.ok(!src.includes('<select'), `${relPath} must replace native <select> with SelectMenu`);
  }

  const removedOrphanFiles = [
    'src/features/campaigns/components/campaign-form.tsx',
    'src/features/campaigns/actions/campaign-actions.ts',
    'src/features/booths/components/campaign-activation-button.tsx',
    'src/features/locations/components/assignment-dialog.tsx',
    'src/features/locations/components/submission-approver-select.tsx',
  ];
  for (const relPath of removedOrphanFiles) {
    assert.ok(!fs.existsSync(path.resolve(process.cwd(), relPath)), `${relPath} must not exist`);
  }

  const step3Src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/campaigns/components/wizard/step-3-checklists.tsx'),
    'utf8'
  );
  assert.ok(!step3Src.includes('type="checkbox"'), 'step-3-checklists.tsx must replace native checkbox with CheckboxControl');
  assert.ok(step3Src.includes('CheckboxControl'), 'step-3-checklists.tsx must use CheckboxControl');
});

test('Customer routes provide tailored loading skeletons without parent loading.tsx shadowing', () => {
  const skeletonsPath = path.resolve(process.cwd(), 'src/features/dashboard/components/customer-skeletons.tsx');
  assert.ok(fs.existsSync(skeletonsPath), 'customer-skeletons.tsx must exist');
  const skeletonsSrc = fs.readFileSync(skeletonsPath, 'utf8');

  assert.ok(skeletonsSrc.includes('aria-busy="true"'), 'Customer skeletons must expose aria-busy="true"');
  assert.ok(skeletonsSrc.includes('motion-reduce:animate-none'), 'Customer skeletons must respect prefers-reduced-motion');
  assert.ok(skeletonsSrc.includes('role="status"'), 'Customer skeletons must include accessible status role');
  assert.ok(!skeletonsSrc.includes('Loader2'), 'Customer skeletons must not show centered spinner fallbacks');

  // Ensure no parent segment shadows child loading skeletons
  const forbiddenParentLoadings = [
    'src/app/(dashboard)/loading.tsx',
    'src/app/(dashboard)/campaigns/[id]/loading.tsx',
    'src/app/(dashboard)/campaigns/supervision/loading.tsx',
    'src/app/(dashboard)/campaigns/approvals/loading.tsx',
    'src/app/(dashboard)/locations/loading.tsx',
  ];
  for (const relPath of forbiddenParentLoadings) {
    assert.ok(
      !fs.existsSync(path.resolve(process.cwd(), relPath)),
      `${relPath} must not exist or it shadows nested route skeletons`
    );
  }

  // Parent pages with children must stream matched skeletons via Suspense
  const suspenseParents: Array<[string, string]> = [
    ['src/app/(dashboard)/campaigns/[id]/page.tsx', 'CustomerCampaignDetailSkeleton'],
    ['src/app/(dashboard)/campaigns/supervision/page.tsx', 'CustomerSupervisionListSkeleton'],
    ['src/app/(dashboard)/campaigns/approvals/page.tsx', 'CustomerApprovalListSkeleton'],
    ['src/app/(dashboard)/locations/page.tsx', 'CustomerLocationsListSkeleton'],
  ];
  for (const [relPath, expectedSkeleton] of suspenseParents) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.ok(
      src.includes('Suspense') && src.includes(expectedSkeleton),
      `${relPath} must wrap async data fetching in Suspense with ${expectedSkeleton}`
    );
  }

  // Leaf routes must own synchronous loading.tsx matching their layout
  const leafRouteSkeletonMap: Array<[string, string]> = [
    ['src/app/(dashboard)/dashboard/loading.tsx', 'CustomerDashboardSkeleton'],
    ['src/app/(dashboard)/campaigns/managed/loading.tsx', 'CustomerManagedCampaignsSkeleton'],
    ['src/app/(dashboard)/campaigns/new/loading.tsx', 'CustomerFormSkeleton'],
    ['src/app/(dashboard)/campaigns/[id]/members/loading.tsx', 'CustomerMembersSkeleton'],
    ['src/app/(dashboard)/campaigns/[id]/wizard/loading.tsx', 'CustomerWizardSkeleton'],
    ['src/app/(dashboard)/campaigns/supervision/[id]/loading.tsx', 'CustomerSupervisionDetailSkeleton'],
    ['src/app/(dashboard)/campaigns/approvals/[id]/loading.tsx', 'CustomerApprovalDetailSkeleton'],
    ['src/app/(dashboard)/locations/new/loading.tsx', 'CustomerFormSkeleton'],
    ['src/app/(dashboard)/locations/import/loading.tsx', 'CustomerImportSkeleton'],
    ['src/app/(dashboard)/locations/[id]/submit/loading.tsx', 'CustomerSubmitSkeleton'],
    ['src/app/(dashboard)/reports/loading.tsx', 'CustomerReportsSkeleton'],
    ['src/app/(dashboard)/settings/billing/loading.tsx', 'CustomerBillingSkeleton'],
    ['src/app/(dashboard)/account/loading.tsx', 'CustomerAccountSkeleton'],
  ];

  for (const [relPath, expectedComponent] of leafRouteSkeletonMap) {
    assert.ok(
      skeletonsSrc.includes(`export function ${expectedComponent}`),
      `customer-skeletons.tsx must export ${expectedComponent}`
    );
    const fullPath = path.resolve(process.cwd(), relPath);
    assert.ok(fs.existsSync(fullPath), `${relPath} must exist`);
    const routeSrc = fs.readFileSync(fullPath, 'utf8');
    assert.ok(
      routeSrc.includes(expectedComponent),
      `${relPath} must render ${expectedComponent}`
    );
    assert.ok(
      !routeSrc.trimStart().startsWith('export default async'),
      `${relPath} must be synchronous so Next.js streams immediately`
    );
  }
});
