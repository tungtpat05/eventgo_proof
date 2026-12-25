import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import {
  AppRouterContext,
  type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import type { Campaign } from '../src/domain/entities';
import {
  CampaignRole,
  CampaignStatus,
  ChecklistCategory,
  SubscriptionPlanTier,
} from '../src/domain/enums';
import {
  AuthenticationError,
  AuthorizationError,
  BusinessRuleError,
  NotFoundError,
} from '../src/domain/errors';
import {
  buildClonedCampaignTitle,
  cloneCampaignWithDeps,
  type CloneCampaignDeps,
  type CloneCampaignDraftInput,
} from '../src/application/use-cases/campaigns/clone-campaign';
import { cloneCampaignActionWithDeps } from '../src/features/campaigns/actions/campaign-wizard-actions';
import type { CampaignWithProgress } from '../src/application/use-cases/campaigns/get-managed-campaigns-with-progress';
import { CampaignTable } from '../src/features/campaigns/components/campaign-table';
import { CampaignWorkspace } from '../src/features/campaigns/components/workspace/campaign-workspace';

const viCampaignsMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/campaigns.json'), 'utf8')
);
const enCampaignsMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/campaigns.json'), 'utf8')
);
const viRolesMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/roles.json'), 'utf8')
);
const enRolesMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/roles.json'), 'utf8')
);

const mockRouter: AppRouterInstance = {
  back: () => {},
  forward: () => {},
  refresh: () => {},
  push: () => {},
  replace: () => {},
  prefetch: () => {},
  bfcacheId: 'test-bfcache',
};

const now = new Date('2026-12-01T00:00:00.000Z');

function makeCampaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: 'camp-source-1',
    title: 'Winter Activation 2026',
    brandName: 'EventGo Brand',
    description: 'Launch activation campaign',
    companyName: 'EventGo JSC',
    companyTaxCode: '0303217354',
    companyAddress: '2 Hai Trieu, District 1',
    companyContactName: 'Alex Nguyen',
    companyContactEmail: 'alex@eventgo.vn',
    companyContactPhone: '0901234567',
    startDate: new Date('2026-12-01T00:00:00.000Z'),
    endDate: new Date('2026-12-31T00:00:00.000Z'),
    status: CampaignStatus.ACTIVE,
    wizardStep: 5,
    createdBy: 'owner-user-1',
    currentUserRole: CampaignRole.MANAGER,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeCampaignWithProgress(overrides: Partial<CampaignWithProgress> = {}): CampaignWithProgress {
  return {
    ...makeCampaign(),
    locationCount: 2,
    boothCount: 5,
    setupProgress: 100,
    isFullyConfigured: true,
    ...overrides,
  };
}

function makeDefaultDeps(overrides: Partial<CloneCampaignDeps> = {}): CloneCampaignDeps {
  return {
    getCurrentSession: async () => ({
      user: { id: 'co-manager-2', isSystemAdmin: false },
    }),
    findSourceCampaignById: async () => makeCampaign(),
    requireManager: async () => {},
    getEffectiveOwnerPlanTier: async () => SubscriptionPlanTier.STARTER,
    createCampaignDraft: async () => 'camp-cloned-1',
    fetchSourceLocations: async () => [
      { id: 'loc-1', name: 'Vincom Center', address: '72 Le Thanh Ton', city: 'HCMC' },
    ],
    fetchSourceBooths: async () => [
      { id: 'booth-1', location_id: 'loc-1', name: 'Booth A1', code: 'A1', description: 'Center' },
    ],
    fetchSourceChecklistItems: async () => [
      {
        id: 'item-1',
        booth_id: 'booth-1',
        title: 'Logo placement',
        description: 'Clear front photo',
        category: ChecklistCategory.BRANDING,
        is_required: true,
        order_index: 1,
      },
    ],
    insertLocations: async (rows) => rows.map((_, idx) => ({ id: `new-loc-${idx + 1}` })),
    insertBooths: async (rows) => rows.map((_, idx) => ({ id: `new-booth-${idx + 1}` })),
    insertChecklistItems: async () => {},
    deleteCampaignById: async () => {},
    ...overrides,
  };
}

test('buildClonedCampaignTitle appends suffix and enforces <= 255 char Postgres VARCHAR(255) limit', () => {
  assert.equal(
    buildClonedCampaignTitle('Summer Activation', '(Bản sao)'),
    'Summer Activation (Bản sao)'
  );
  assert.equal(
    buildClonedCampaignTitle('Summer Activation', '(Copy)'),
    'Summer Activation (Copy)'
  );

  const longTitle = 'A'.repeat(255);
  const viResult = buildClonedCampaignTitle(longTitle, '(Bản sao)');
  assert.ok(viResult.length <= 255, `Expected <= 255 chars, got ${viResult.length}`);
  assert.ok(viResult.endsWith('(Bản sao)'));

  const enResult = buildClonedCampaignTitle(longTitle, '(Copy)');
  assert.ok(enResult.length <= 255, `Expected <= 255 chars, got ${enResult.length}`);
  assert.ok(enResult.endsWith('(Copy)'));
});

test('cloneCampaignWithDeps rejects unauthenticated callers without creating a draft', async () => {
  let draftCreated = false;
  const deps = makeDefaultDeps({
    getCurrentSession: async () => null,
    createCampaignDraft: async () => {
      draftCreated = true;
      return 'should-not-create';
    },
  });

  await assert.rejects(
    () => cloneCampaignWithDeps({ sourceCampaignId: 'camp-source-1', copySuffix: '(Copy)' }, deps),
    (err: unknown) => err instanceof AuthenticationError
  );
  assert.equal(draftCreated, false);
});

test('cloneCampaignWithDeps rejects isSystemAdmin === true with AuthorizationError', async () => {
  let draftCreated = false;
  const deps = makeDefaultDeps({
    getCurrentSession: async () => ({
      user: { id: 'admin-1', isSystemAdmin: true },
    }),
    createCampaignDraft: async () => {
      draftCreated = true;
      return 'should-not-create';
    },
  });

  await assert.rejects(
    () => cloneCampaignWithDeps({ sourceCampaignId: 'camp-source-1', copySuffix: '(Copy)' }, deps),
    (err: unknown) => err instanceof AuthorizationError
  );
  assert.equal(draftCreated, false);
});

test('cloneCampaignWithDeps rejects when acting user is not active MANAGER', async () => {
  let draftCreated = false;
  const deps = makeDefaultDeps({
    requireManager: async () => {
      throw new AuthorizationError('Only active manager');
    },
    createCampaignDraft: async () => {
      draftCreated = true;
      return 'should-not-create';
    },
  });

  await assert.rejects(
    () => cloneCampaignWithDeps({ sourceCampaignId: 'camp-source-1', copySuffix: '(Copy)' }, deps),
    (err: unknown) => err instanceof AuthorizationError
  );
  assert.equal(draftCreated, false);
});

test('cloneCampaignWithDeps rejects FREE campaign owner with ERR_PLAN_UPGRADE_REQUIRED before creating draft', async () => {
  let checkedOwnerId = '';
  let draftCreated = false;
  const deps = makeDefaultDeps({
    findSourceCampaignById: async () => makeCampaign({ createdBy: 'free-owner-99' }),
    getEffectiveOwnerPlanTier: async (ownerId) => {
      checkedOwnerId = ownerId;
      return SubscriptionPlanTier.FREE;
    },
    createCampaignDraft: async () => {
      draftCreated = true;
      return 'should-not-create';
    },
  });

  await assert.rejects(
    () => cloneCampaignWithDeps({ sourceCampaignId: 'camp-source-1', copySuffix: '(Copy)' }, deps),
    (err: unknown) =>
      err instanceof BusinessRuleError && err.code === 'ERR_PLAN_UPGRADE_REQUIRED'
  );
  assert.equal(checkedOwnerId, 'free-owner-99');
  assert.equal(draftCreated, false);
});

test('cloneCampaignWithDeps allows co-MANAGER to clone STARTER/PRO owner campaign skeleton in chunks', async () => {
  const sourceCampaign = makeCampaign({
    title: 'X'.repeat(252),
    createdBy: 'starter-owner-1',
    currentUserRole: CampaignRole.MANAGER,
  });

  const manyBooths = Array.from({ length: 205 }, (_, i) => ({
    id: `src-booth-${i + 1}`,
    location_id: i % 2 === 0 ? 'src-loc-1' : 'src-loc-2',
    name: `Booth ${i + 1}`,
    code: `B-${i + 1}`,
    description: i === 0 ? 'Main' : null,
  }));

  const manyChecklistItems = Array.from({ length: 205 }, (_, i) => ({
    id: `src-item-${i + 1}`,
    booth_id: `src-booth-${i + 1}`,
    title: `Criterion ${i + 1}`,
    description: `Instruction ${i + 1}`,
    category: i % 2 === 0 ? ChecklistCategory.BRANDING : ChecklistCategory.STRUCTURE,
    is_required: i % 2 === 0,
    order_index: i + 1,
  }));

  const callOrder: string[] = [];
  const createdDrafts: CloneCampaignDraftInput[] = [];
  const insertedLocationRows: Parameters<CloneCampaignDeps['insertLocations']>[0] = [];
  const boothChunkSizes: number[] = [];
  const insertedBoothRows: Parameters<CloneCampaignDeps['insertBooths']>[0] = [];
  const checklistChunkSizes: number[] = [];
  const insertedChecklistRows: Parameters<CloneCampaignDeps['insertChecklistItems']>[0] = [];

  const deps = makeDefaultDeps({
    getCurrentSession: async () => ({
      user: { id: 'co-manager-2', isSystemAdmin: false },
    }),
    findSourceCampaignById: async () => sourceCampaign,
    getEffectiveOwnerPlanTier: async (ownerId) => {
      assert.equal(ownerId, 'starter-owner-1');
      return SubscriptionPlanTier.PRO;
    },
    createCampaignDraft: async (args) => {
      callOrder.push('createCampaignDraft');
      createdDrafts.push(args);
      return 'new-cloned-camp-99';
    },
    fetchSourceLocations: async () => {
      callOrder.push('fetchSourceLocations');
      return [
        { id: 'src-loc-1', name: 'Location 1', address: 'Addr 1', city: 'HN' },
        { id: 'src-loc-2', name: 'Location 2', address: 'Addr 2', city: 'HCMC' },
      ];
    },
    fetchSourceBooths: async () => {
      callOrder.push('fetchSourceBooths');
      return manyBooths;
    },
    fetchSourceChecklistItems: async () => {
      callOrder.push('fetchSourceChecklistItems');
      return manyChecklistItems;
    },
    insertLocations: async (rows) => {
      insertedLocationRows.push(...rows);
      return rows.map((_, idx) => ({ id: `dst-loc-${idx + 1}` }));
    },
    insertBooths: async (rows) => {
      boothChunkSizes.push(rows.length);
      insertedBoothRows.push(...rows);
      return rows.map((_, idx) => ({ id: `dst-booth-${insertedBoothRows.length - rows.length + idx + 1}` }));
    },
    insertChecklistItems: async (rows) => {
      checklistChunkSizes.push(rows.length);
      insertedChecklistRows.push(...rows);
    },
  });

  const result = await cloneCampaignWithDeps(
    { sourceCampaignId: sourceCampaign.id, copySuffix: '(Bản sao)' },
    deps
  );

  assert.equal(result.clonedCampaignId, 'new-cloned-camp-99');
  assert.deepEqual(callOrder, [
    'fetchSourceLocations',
    'fetchSourceBooths',
    'fetchSourceChecklistItems',
    'createCampaignDraft',
  ]);
  assert.equal(createdDrafts.length, 1);
  const createdDraftArgs = createdDrafts[0];
  assert.equal(createdDraftArgs.status, CampaignStatus.DRAFT);
  assert.ok(createdDraftArgs.title.length <= 255);
  assert.ok(createdDraftArgs.title.endsWith('(Bản sao)'));

  assert.equal(insertedLocationRows.length, 2);
  assert.equal(insertedLocationRows[0].campaign_id, 'new-cloned-camp-99');
  assert.equal(insertedLocationRows[0].deadline, null);
  assert.equal(insertedLocationRows[0].default_supervisor_member_id, null);

  assert.deepEqual(boothChunkSizes, [200, 5]);
  assert.equal(insertedBoothRows.length, 205);
  assert.equal(insertedBoothRows[0].location_id, 'dst-loc-1');
  assert.equal(insertedBoothRows[1].location_id, 'dst-loc-2');
  assert.equal(insertedBoothRows[0].deadline, null);

  assert.deepEqual(checklistChunkSizes, [200, 5]);
  assert.equal(insertedChecklistRows.length, 205);
  assert.equal(insertedChecklistRows[0].booth_id, 'dst-booth-1');
  assert.equal(insertedChecklistRows[0].title, 'Criterion 1');
  assert.equal(insertedChecklistRows[0].category, ChecklistCategory.BRANDING);
  assert.equal(insertedChecklistRows[0].is_required, true);
  assert.equal(insertedChecklistRows[0].order_index, 1);
  assert.equal(insertedChecklistRows[204].booth_id, 'dst-booth-205');
});

test('cloneCampaignWithDeps rolls back newly created draft campaign if booths insert fails', async () => {
  const deletedIds: string[] = [];
  const deps = makeDefaultDeps({
    createCampaignDraft: async () => 'new-camp-rollback-1',
    insertBooths: async () => {
      throw new Error('DB insert booths failure');
    },
    deleteCampaignById: async (id) => {
      deletedIds.push(id);
    },
  });

  await assert.rejects(
    () => cloneCampaignWithDeps({ sourceCampaignId: 'camp-source-1', copySuffix: '(Copy)' }, deps),
    (err: unknown) => err instanceof Error && err.message === 'DB insert booths failure'
  );
  assert.deepEqual(deletedIds, ['new-camp-rollback-1']);
});

test('cloneCampaignWithDeps rolls back newly created draft campaign if checklist_items insert fails', async () => {
  const deletedIds: string[] = [];
  const deps = makeDefaultDeps({
    createCampaignDraft: async () => 'new-camp-rollback-2',
    insertChecklistItems: async () => {
      throw new Error('DB insert checklist failure');
    },
    deleteCampaignById: async (id) => {
      deletedIds.push(id);
    },
  });

  await assert.rejects(
    () => cloneCampaignWithDeps({ sourceCampaignId: 'camp-source-1', copySuffix: '(Copy)' }, deps),
    (err: unknown) => err instanceof Error && err.message === 'DB insert checklist failure'
  );
  assert.deepEqual(deletedIds, ['new-camp-rollback-2']);
});

test('clone-campaign.ts never copies members, invites, assignments, submissions, evidence, or approval_history', () => {
  const content = fs.readFileSync(
    path.resolve(process.cwd(), 'src/application/use-cases/campaigns/clone-campaign.ts'),
    'utf8'
  );
  for (const forbiddenTable of [
    'campaign_members',
    'campaign_invites',
    'booth_supervisor_assignments',
    'booth_approver_assignments',
    'submissions',
    'evidence',
    'approval_history',
  ]) {
    assert.ok(
      !content.includes(forbiddenTable),
      `clone-campaign.ts must never copy or touch ${forbiddenTable}`
    );
  }
});

test('cloneCampaignActionWithDeps maps domain errors deterministically including AuthorizationError', async () => {
  const unauthRes = await cloneCampaignActionWithDeps('camp-1', {
    runClone: async () => {
      throw new AuthenticationError('Chưa đăng nhập');
    },
    revalidate: () => {},
  });
  assert.equal(unauthRes.success, false);
  assert.equal(unauthRes.errorCode, 'ERR_UNAUTHORIZED');

  const authzRes = await cloneCampaignActionWithDeps('camp-1', {
    runClone: async () => {
      throw new AuthorizationError('Không có quyền');
    },
    revalidate: () => {},
  });
  assert.equal(authzRes.success, false);
  assert.equal(authzRes.errorCode, 'ERR_FORBIDDEN');

  const notFoundRes = await cloneCampaignActionWithDeps('camp-1', {
    runClone: async () => {
      throw new NotFoundError('Chiến dịch', 'camp-1');
    },
    revalidate: () => {},
  });
  assert.equal(notFoundRes.success, false);
  assert.equal(notFoundRes.errorCode, 'ERR_NOT_FOUND');

  const upgradeRes = await cloneCampaignActionWithDeps('camp-1', {
    runClone: async () => {
      throw new BusinessRuleError('Cần gói Starter+', 'ERR_PLAN_UPGRADE_REQUIRED');
    },
    revalidate: () => {},
  });
  assert.equal(upgradeRes.success, false);
  assert.equal(upgradeRes.errorCode, 'ERR_PLAN_UPGRADE_REQUIRED');

  let revalidated = false;
  const okRes = await cloneCampaignActionWithDeps('camp-1', {
    runClone: async () => ({ clonedCampaignId: 'cloned-42' }),
    revalidate: () => {
      revalidated = true;
    },
  });
  assert.deepEqual(okRes, { success: true, data: { id: 'cloned-42' } });
  assert.equal(revalidated, true);
});

function renderWithIntl(locale: 'vi' | 'en', element: React.ReactElement): string {
  const messages =
    locale === 'en'
      ? { campaigns: enCampaignsMessages, roles: enRolesMessages }
      : { campaigns: viCampaignsMessages, roles: viRolesMessages };

  const Provider = NextIntlClientProvider as unknown as React.ComponentType<{
    locale: string;
    timeZone: string;
    messages: typeof messages;
    children?: React.ReactNode;
  }>;

  return renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: mockRouter },
      React.createElement(
        Provider,
        { locale, timeZone: 'Asia/Ho_Chi_Minh', messages },
        element
      )
    )
  );
}

test('CampaignTable renders Clone button for Starter+ and locked upgrade CTA to /settings/billing for FREE', () => {
  const campaigns = [
    makeCampaignWithProgress({ id: 'camp-starter', title: 'Starter Camp' }),
    makeCampaignWithProgress({ id: 'camp-free', title: 'Free Camp' }),
  ];

  const html = renderWithIntl(
    'en',
    React.createElement(CampaignTable, {
      campaigns,
      canCloneByCampaignId: { 'camp-starter': true, 'camp-free': false },
      isSystemAdmin: false,
    })
  );

  assert.ok(html.includes(enCampaignsMessages.clone.btnClone));
  assert.ok(html.includes('/settings/billing'));
  assert.ok(html.includes(enCampaignsMessages.clone.starterBadge));

  const adminHtml = renderWithIntl(
    'vi',
    React.createElement(CampaignTable, {
      campaigns,
      canCloneByCampaignId: { 'camp-starter': true, 'camp-free': false },
      isSystemAdmin: true,
    })
  );

  assert.ok(!adminHtml.includes(viCampaignsMessages.clone.btnClone));
  assert.ok(!adminHtml.includes('/settings/billing'));
});

test('CampaignWorkspace gates Clone action to active non-admin MANAGER and renders upgrade CTA when !canClone', () => {
  const baseProps = {
    campaign: makeCampaign(),
    locations: [],
    members: [],
    invites: [],
    history: [],
    stats: {
      totalBooths: 0,
      submittedCount: 0,
      approvedCount: 0,
      pendingReviewsCount: 0,
      missingStaffCount: 0,
    },
  };

  const starterManagerHtml = renderWithIntl(
    'en',
    React.createElement(CampaignWorkspace, {
      ...baseProps,
      isManager: true,
      canClone: true,
      isSystemAdmin: false,
    })
  );
  assert.ok(starterManagerHtml.includes(enCampaignsMessages.clone.btnClone));

  const freeManagerHtml = renderWithIntl(
    'vi',
    React.createElement(CampaignWorkspace, {
      ...baseProps,
      isManager: true,
      canClone: false,
      isSystemAdmin: false,
    })
  );
  assert.ok(freeManagerHtml.includes('/settings/billing'));
  assert.ok(freeManagerHtml.includes(viCampaignsMessages.clone.starterBadge));

  const supervisorHtml = renderWithIntl(
    'en',
    React.createElement(CampaignWorkspace, {
      ...baseProps,
      isManager: false,
      canClone: false,
      isSystemAdmin: false,
    })
  );
  assert.ok(!supervisorHtml.includes(enCampaignsMessages.clone.btnClone));
  assert.ok(!supervisorHtml.includes('/settings/billing'));

  const sysAdminHtml = renderWithIntl(
    'en',
    React.createElement(CampaignWorkspace, {
      ...baseProps,
      isManager: true,
      canClone: true,
      isSystemAdmin: true,
    })
  );
  assert.ok(!sysAdminHtml.includes(enCampaignsMessages.clone.btnClone));
  assert.ok(!sysAdminHtml.includes('/settings/billing'));
});

test('cloneCampaignWithDeps reads source skeleton before createCampaignDraft and aborts without creating draft on read error', async () => {
  let draftCreated = false;
  const deps = makeDefaultDeps({
    fetchSourceBooths: async () => {
      throw new Error('Source booths read failed');
    },
    createCampaignDraft: async () => {
      draftCreated = true;
      return 'should-not-create';
    },
  });

  await assert.rejects(
    () => cloneCampaignWithDeps({ sourceCampaignId: 'camp-source-1', copySuffix: '(Copy)' }, deps),
    (err: unknown) => err instanceof Error && err.message === 'Source booths read failed'
  );
  assert.equal(draftCreated, false);
});

test('cloneCampaignWithDeps logs rollback failure via console.error and preserves original error', async () => {
  const loggedArgs: unknown[][] = [];
  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    loggedArgs.push(args);
  };

  try {
    const deps = makeDefaultDeps({
      createCampaignDraft: async () => 'new-camp-rollback-err',
      insertBooths: async () => {
        throw new Error('Primary insert error');
      },
      deleteCampaignById: async () => {
        throw new Error('Rollback delete error');
      },
    });

    await assert.rejects(
      () => cloneCampaignWithDeps({ sourceCampaignId: 'camp-source-1', copySuffix: '(Copy)' }, deps),
      (err: unknown) => err instanceof Error && err.message === 'Primary insert error'
    );

    assert.equal(loggedArgs.length, 1);
    assert.ok(String(loggedArgs[0][0]).includes('new-camp-rollback-err'));
  } finally {
    console.error = originalConsoleError;
  }
});

test('Migration 20261225000001 allows ON DELETE CASCADE in protect_last_campaign_manager while preserving live manager guard', () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261225000001_allow_campaign_cascade_delete_in_manager_trigger.sql'
  );
  assert.ok(fs.existsSync(migrationPath), 'Migration 20261225000001 must exist');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  assert.match(
    sql,
    /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.protect_last_campaign_manager\(\)/i
  );
  assert.match(sql, /RETURNS\s+TRIGGER/i);
  assert.match(sql, /LANGUAGE\s+plpgsql/i);
  assert.match(sql, /SET\s+search_path\s*=\s*public/i);
  assert.ok(
    sql.includes("TG_OP = 'DELETE'") &&
      sql.includes('NOT EXISTS (SELECT 1 FROM campaigns WHERE id = OLD.campaign_id)'),
    'Must bypass manager count check when parent campaign row no longer exists during CASCADE delete'
  );
  assert.ok(
    sql.includes("RAISE EXCEPTION 'Campaign must retain at least one active manager'"),
    'Must still enforce >= 1 active manager on live campaigns'
  );
});
