import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ZodError } from 'zod';
import type { AiDraftSubmitInput } from '../src/application/validation/ai-brief-schema';
import { resolveEffectivePlanTier } from '../src/application/use-cases/subscriptions/subscription-summary';
import {
  CampaignStatus,
  ChecklistCategory,
  SubscriptionPlanTier,
  SubscriptionStatus,
} from '../src/domain/enums';
import {
  AuthenticationError,
  AuthorizationError,
  BusinessRuleError,
} from '../src/domain/errors';
import {
  createCampaignFromAiDraftWithDeps,
  type AiDraftCampaignInsertInput,
  type CreateCampaignFromAiDraftDeps,
} from '../src/application/use-cases/campaigns/create-campaign-from-ai-draft';
import { createCampaignFromAiDraftActionWithDeps } from '../src/features/campaigns/actions/campaign-wizard-actions';

function makeValidSubmitInput(overrides: Partial<AiDraftSubmitInput> = {}): AiDraftSubmitInput {
  return {
    campaign: {
      title: 'Summer Sampling Activation 2026',
      brandName: 'AquaFresh',
      description: 'Nationwide mall sampling activation',
      companyName: 'AquaFresh Vietnam JSC',
      companyTaxCode: '0312345678',
      companyAddress: '72 Le Thanh Ton, District 1, HCMC',
      companyContactName: 'Nguyen Van A',
      companyContactEmail: 'marketing@aquafresh.vn',
      companyContactPhone: '0901234567',
      startDate: '2026-07-01',
      endDate: '2026-07-15',
    },
    locations: [
      {
        tempId: 'loc-1',
        name: 'Vincom Dong Khoi',
        address: '72 Le Thanh Ton, District 1',
        city: 'TP.HCM',
        booths: [
          {
            tempId: 'booth-1',
            name: 'Main Atrium Booth',
            code: 'VDK-A01',
            description: 'Ground floor atrium',
          },
          {
            tempId: 'booth-2',
            name: 'Side Entrance Booth',
            code: '',
            description: '',
          },
        ],
      },
      {
        tempId: 'loc-2',
        name: 'AEON Mall Long Bien',
        address: '27 Co Linh, Long Bien',
        city: 'Hà Nội',
        booths: [
          {
            tempId: 'booth-3',
            name: 'Central Court Booth',
            code: 'ALB-C01',
            description: 'Near main escalator',
          },
        ],
      },
    ],
    checklistItems: [
      {
        tempId: 'chk-1',
        title: 'Backdrop visible and clean',
        description: 'Take wide front photo',
        category: ChecklistCategory.BRANDING,
        isRequired: true,
      },
      {
        tempId: 'chk-2',
        title: 'Sampling counter setup',
        description: '',
        category: ChecklistCategory.POSM,
        isRequired: false,
      },
    ],
    ...overrides,
  };
}

function makeDefaultDeps(
  overrides: Partial<CreateCampaignFromAiDraftDeps> = {}
): CreateCampaignFromAiDraftDeps {
  return {
    getCurrentSession: async () => ({
      user: { id: 'user-pro-1', isSystemAdmin: false },
    }),
    getEffectiveUserPlanTier: async () => SubscriptionPlanTier.PRO,
    createCampaignDraft: async () => 'draft-camp-1',
    insertLocations: async (rows) => rows.map((_, idx) => ({ id: `loc-id-${idx + 1}` })),
    insertBooths: async (rows) => rows.map((_, idx) => ({ id: `booth-id-${idx + 1}` })),
    insertChecklistItems: async () => {},
    updateWizardStep: async () => {},
    deleteCampaignById: async () => {},
    ...overrides,
  };
}

describe('createCampaignFromAiDraftWithDeps', () => {
  test('throws AuthenticationError when unauthenticated without creating draft or checking plan', async () => {
    let planChecked = false;
    let draftCreated = false;
    const deps = makeDefaultDeps({
      getCurrentSession: async () => null,
      getEffectiveUserPlanTier: async () => {
        planChecked = true;
        return SubscriptionPlanTier.PRO;
      },
      createCampaignDraft: async () => {
        draftCreated = true;
        return 'should-not-create';
      },
    });

    await assert.rejects(
      () => createCampaignFromAiDraftWithDeps(makeValidSubmitInput(), deps),
      (err: unknown) => err instanceof AuthenticationError
    );
    assert.equal(planChecked, false);
    assert.equal(draftCreated, false);
  });

  test('throws AuthorizationError when session.user.isSystemAdmin is true', async () => {
    let planChecked = false;
    let draftCreated = false;
    const deps = makeDefaultDeps({
      getCurrentSession: async () => ({
        user: { id: 'admin-1', isSystemAdmin: true },
      }),
      getEffectiveUserPlanTier: async () => {
        planChecked = true;
        return SubscriptionPlanTier.PRO;
      },
      createCampaignDraft: async () => {
        draftCreated = true;
        return 'should-not-create';
      },
    });

    await assert.rejects(
      () => createCampaignFromAiDraftWithDeps(makeValidSubmitInput(), deps),
      (err: unknown) => err instanceof AuthorizationError
    );
    assert.equal(planChecked, false);
    assert.equal(draftCreated, false);
  });

  test('throws BusinessRuleError (ERR_PLAN_UPGRADE_REQUIRED) for FREE, STARTER, and expired PRO before createCampaignDraft', async () => {
    const expiredProStatusTier = resolveEffectivePlanTier({
      plan: SubscriptionPlanTier.PRO,
      status: SubscriptionStatus.EXPIRED,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    const pastExpiryProTier = resolveEffectivePlanTier({
      plan: SubscriptionPlanTier.PRO,
      status: SubscriptionStatus.ACTIVE,
      expiresAt: new Date(Date.now() - 60_000),
    });

    assert.equal(expiredProStatusTier, SubscriptionPlanTier.FREE);
    assert.equal(pastExpiryProTier, SubscriptionPlanTier.FREE);

    for (const tier of [
      SubscriptionPlanTier.FREE,
      SubscriptionPlanTier.STARTER,
      expiredProStatusTier,
      pastExpiryProTier,
    ]) {
      let checkedUserId = '';
      let draftCreated = false;
      const deps = makeDefaultDeps({
        getEffectiveUserPlanTier: async (userId) => {
          checkedUserId = userId;
          return tier;
        },
        createCampaignDraft: async () => {
          draftCreated = true;
          return 'should-not-create';
        },
      });

      await assert.rejects(
        () => createCampaignFromAiDraftWithDeps(makeValidSubmitInput(), deps),
        (err: unknown) =>
          err instanceof BusinessRuleError && err.code === 'ERR_PLAN_UPGRADE_REQUIRED'
      );
      assert.equal(checkedUserId, 'user-pro-1');
      assert.equal(draftCreated, false);
    }
  });

  test('throws ZodError and performs zero DB persistence calls on invalid submit payload', async () => {
    const invalidCases: Array<{ label: string; mutate: (input: AiDraftSubmitInput) => void }> = [
      {
        label: 'empty locations',
        mutate: (input) => {
          input.locations = [];
        },
      },
      {
        label: 'blank location address',
        mutate: (input) => {
          input.locations[0].address = '   ';
        },
      },
      {
        label: 'blank location city',
        mutate: (input) => {
          input.locations[0].city = '  ';
        },
      },
      {
        label: 'location with zero booths',
        mutate: (input) => {
          input.locations[1].booths = [];
        },
      },
      {
        label: 'empty checklistItems',
        mutate: (input) => {
          input.checklistItems = [];
        },
      },
      {
        label: 'endDate before startDate',
        mutate: (input) => {
          input.campaign.startDate = '2026-07-20';
          input.campaign.endDate = '2026-07-10';
        },
      },
    ];

    for (const testCase of invalidCases) {
      const payload = makeValidSubmitInput();
      testCase.mutate(payload);

      let dbCalls = 0;
      const deps = makeDefaultDeps({
        createCampaignDraft: async () => {
          dbCalls++;
          return 'should-not-create';
        },
        insertLocations: async () => {
          dbCalls++;
          return [];
        },
        insertBooths: async () => {
          dbCalls++;
          return [];
        },
        insertChecklistItems: async () => {
          dbCalls++;
        },
        updateWizardStep: async () => {
          dbCalls++;
        },
        deleteCampaignById: async () => {
          dbCalls++;
        },
      });

      await assert.rejects(
        () => createCampaignFromAiDraftWithDeps(payload, deps),
        (err: unknown) => err instanceof ZodError,
        `Expected ZodError for ${testCase.label}`
      );
      assert.equal(dbCalls, 0, `Expected 0 DB calls for ${testCase.label}`);
    }
  });

  test('persists DRAFT campaign, chunk-inserts locations/booths/checklistItems, sets wizard_step = 4, and returns campaignId', async () => {
    const capturedDrafts: AiDraftCampaignInsertInput[] = [];
    const capturedLocations: Parameters<CreateCampaignFromAiDraftDeps['insertLocations']>[0] = [];
    const capturedBooths: Parameters<CreateCampaignFromAiDraftDeps['insertBooths']>[0] = [];
    const capturedChecklists: Parameters<
      CreateCampaignFromAiDraftDeps['insertChecklistItems']
    >[0] = [];
    const wizardSteps: Array<{ campaignId: string; step: number }> = [];
    let deleteCalled = false;

    const deps = makeDefaultDeps({
      createCampaignDraft: async (draft) => {
        capturedDrafts.push(draft);
        return 'new-ai-camp-101';
      },
      insertLocations: async (rows) => {
        capturedLocations.push(...rows);
        return rows.map((_, idx) => ({ id: `db-loc-${idx + 1}` }));
      },
      insertBooths: async (rows) => {
        capturedBooths.push(...rows);
        return rows.map((_, idx) => ({ id: `db-booth-${idx + 1}` }));
      },
      insertChecklistItems: async (rows) => {
        capturedChecklists.push(...rows);
      },
      updateWizardStep: async (campaignId, step) => {
        wizardSteps.push({ campaignId, step });
      },
      deleteCampaignById: async () => {
        deleteCalled = true;
      },
    });

    const input = makeValidSubmitInput();
    input.campaign.title = '  Summer Sampling Activation 2026  ';
    const result = await createCampaignFromAiDraftWithDeps(input, deps);

    assert.deepEqual(result, { campaignId: 'new-ai-camp-101' });
    assert.equal(deleteCalled, false);

    assert.equal(capturedDrafts.length, 1);
    assert.equal(capturedDrafts[0].title, 'Summer Sampling Activation 2026');
    assert.equal(capturedDrafts[0].status, CampaignStatus.DRAFT);
    assert.equal(capturedDrafts[0].startDate, '2026-07-01');
    assert.equal(capturedDrafts[0].endDate, '2026-07-15');

    assert.deepEqual(capturedLocations, [
      {
        campaign_id: 'new-ai-camp-101',
        name: 'Vincom Dong Khoi',
        address: '72 Le Thanh Ton, District 1',
        city: 'TP.HCM',
        deadline: null,
        default_supervisor_member_id: null,
      },
      {
        campaign_id: 'new-ai-camp-101',
        name: 'AEON Mall Long Bien',
        address: '27 Co Linh, Long Bien',
        city: 'Hà Nội',
        deadline: null,
        default_supervisor_member_id: null,
      },
    ]);

    assert.deepEqual(capturedBooths, [
      {
        location_id: 'db-loc-1',
        name: 'Main Atrium Booth',
        code: 'VDK-A01',
        description: 'Ground floor atrium',
        deadline: null,
      },
      {
        location_id: 'db-loc-1',
        name: 'Side Entrance Booth',
        code: null,
        description: null,
        deadline: null,
      },
      {
        location_id: 'db-loc-2',
        name: 'Central Court Booth',
        code: 'ALB-C01',
        description: 'Near main escalator',
        deadline: null,
      },
    ]);

    // 3 booths * 2 checklist items = 6 expanded rows, order_index 1..2 per booth
    assert.equal(capturedChecklists.length, 6);
    assert.deepEqual(capturedChecklists, [
      {
        booth_id: 'db-booth-1',
        title: 'Backdrop visible and clean',
        description: 'Take wide front photo',
        category: ChecklistCategory.BRANDING,
        is_required: true,
        order_index: 1,
      },
      {
        booth_id: 'db-booth-1',
        title: 'Sampling counter setup',
        description: null,
        category: ChecklistCategory.POSM,
        is_required: false,
        order_index: 2,
      },
      {
        booth_id: 'db-booth-2',
        title: 'Backdrop visible and clean',
        description: 'Take wide front photo',
        category: ChecklistCategory.BRANDING,
        is_required: true,
        order_index: 1,
      },
      {
        booth_id: 'db-booth-2',
        title: 'Sampling counter setup',
        description: null,
        category: ChecklistCategory.POSM,
        is_required: false,
        order_index: 2,
      },
      {
        booth_id: 'db-booth-3',
        title: 'Backdrop visible and clean',
        description: 'Take wide front photo',
        category: ChecklistCategory.BRANDING,
        is_required: true,
        order_index: 1,
      },
      {
        booth_id: 'db-booth-3',
        title: 'Sampling counter setup',
        description: null,
        category: ChecklistCategory.POSM,
        is_required: false,
        order_index: 2,
      },
    ]);

    assert.deepEqual(wizardSteps, [{ campaignId: 'new-ai-camp-101', step: 4 }]);
  });

  test('chunks locations, booths, and expanded checklist_items in batches of BATCH_CHUNK_SIZE (200)', async () => {
    const locationChunkSizes: number[] = [];
    const boothChunkSizes: number[] = [];
    const checklistChunkSizes: number[] = [];
    let totalLocationsInserted = 0;
    let totalBoothsInserted = 0;

    const largeInput = makeValidSubmitInput({
      locations: Array.from({ length: 205 }, (_, i) => ({
        tempId: `loc-${i + 1}`,
        name: `Location ${i + 1}`,
        address: `Address ${i + 1}`,
        city: 'TP.HCM',
        booths: [
          {
            tempId: `booth-${i + 1}`,
            name: `Booth ${i + 1}`,
            code: `B-${i + 1}`,
            description: '',
          },
        ],
      })),
    });

    const deps = makeDefaultDeps({
      createCampaignDraft: async () => 'chunked-camp-1',
      insertLocations: async (rows) => {
        locationChunkSizes.push(rows.length);
        const start = totalLocationsInserted;
        totalLocationsInserted += rows.length;
        return rows.map((_, idx) => ({ id: `loc-${start + idx + 1}` }));
      },
      insertBooths: async (rows) => {
        boothChunkSizes.push(rows.length);
        const start = totalBoothsInserted;
        totalBoothsInserted += rows.length;
        return rows.map((_, idx) => ({ id: `booth-${start + idx + 1}` }));
      },
      insertChecklistItems: async (rows) => {
        checklistChunkSizes.push(rows.length);
      },
    });

    const res = await createCampaignFromAiDraftWithDeps(largeInput, deps);
    assert.equal(res.campaignId, 'chunked-camp-1');
    assert.deepEqual(locationChunkSizes, [200, 5]);
    assert.deepEqual(boothChunkSizes, [200, 5]);
    assert.deepEqual(checklistChunkSizes, [200, 200, 10]);
  });

  test('rolls back draft campaign via deleteCampaignById and rethrows when insertLocations, insertBooths, or insertChecklistItems fails', async () => {
    // 1. insertLocations fails
    {
      const deletedIds: string[] = [];
      let boothsCalled = false;
      let checklistCalled = false;
      let stepCalled = false;

      const deps = makeDefaultDeps({
        createCampaignDraft: async () => 'rollback-loc-fail',
        insertLocations: async () => {
          throw new Error('Locations insert failed');
        },
        insertBooths: async () => {
          boothsCalled = true;
          return [];
        },
        insertChecklistItems: async () => {
          checklistCalled = true;
        },
        updateWizardStep: async () => {
          stepCalled = true;
        },
        deleteCampaignById: async (id) => {
          deletedIds.push(id);
        },
      });

      await assert.rejects(
        () => createCampaignFromAiDraftWithDeps(makeValidSubmitInput(), deps),
        (err: unknown) => err instanceof Error && err.message === 'Locations insert failed'
      );
      assert.deepEqual(deletedIds, ['rollback-loc-fail']);
      assert.equal(boothsCalled, false);
      assert.equal(checklistCalled, false);
      assert.equal(stepCalled, false);
    }

    // 2. insertBooths fails
    {
      const deletedIds: string[] = [];
      let checklistCalled = false;
      let stepCalled = false;

      const deps = makeDefaultDeps({
        createCampaignDraft: async () => 'rollback-booth-fail',
        insertBooths: async () => {
          throw new Error('Booths insert failed');
        },
        insertChecklistItems: async () => {
          checklistCalled = true;
        },
        updateWizardStep: async () => {
          stepCalled = true;
        },
        deleteCampaignById: async (id) => {
          deletedIds.push(id);
        },
      });

      await assert.rejects(
        () => createCampaignFromAiDraftWithDeps(makeValidSubmitInput(), deps),
        (err: unknown) => err instanceof Error && err.message === 'Booths insert failed'
      );
      assert.deepEqual(deletedIds, ['rollback-booth-fail']);
      assert.equal(checklistCalled, false);
      assert.equal(stepCalled, false);
    }

    // 3. insertChecklistItems fails
    {
      const deletedIds: string[] = [];
      let stepCalled = false;

      const deps = makeDefaultDeps({
        createCampaignDraft: async () => 'rollback-chk-fail',
        insertChecklistItems: async () => {
          throw new Error('Checklist insert failed');
        },
        updateWizardStep: async () => {
          stepCalled = true;
        },
        deleteCampaignById: async (id) => {
          deletedIds.push(id);
        },
      });

      await assert.rejects(
        () => createCampaignFromAiDraftWithDeps(makeValidSubmitInput(), deps),
        (err: unknown) => err instanceof Error && err.message === 'Checklist insert failed'
      );
      assert.deepEqual(deletedIds, ['rollback-chk-fail']);
      assert.equal(stepCalled, false);
    }

    // 4. Rollback failure itself is logged and original error is preserved
    {
      const loggedArgs: unknown[][] = [];
      const originalConsoleError = console.error;
      console.error = (...args: unknown[]) => {
        loggedArgs.push(args);
      };

      try {
        const deps = makeDefaultDeps({
          createCampaignDraft: async () => 'rollback-err-camp',
          insertBooths: async () => {
            throw new Error('Primary booth error');
          },
          deleteCampaignById: async () => {
            throw new Error('Rollback delete error');
          },
        });

        await assert.rejects(
          () => createCampaignFromAiDraftWithDeps(makeValidSubmitInput(), deps),
          (err: unknown) => err instanceof Error && err.message === 'Primary booth error'
        );
        assert.equal(loggedArgs.length, 1);
        assert.ok(String(loggedArgs[0][0]).includes('rollback-err-camp'));
      } finally {
        console.error = originalConsoleError;
      }
    }
  });

  test('continues cleanly without rollback when optional updateWizardStep throws', async () => {
    let deleteCalled = false;
    const deps = makeDefaultDeps({
      createCampaignDraft: async () => 'camp-step-tolerant-1',
      updateWizardStep: async () => {
        throw new Error('column "wizard_step" of relation "campaigns" does not exist');
      },
      deleteCampaignById: async () => {
        deleteCalled = true;
      },
    });

    const result = await createCampaignFromAiDraftWithDeps(makeValidSubmitInput(), deps);
    assert.deepEqual(result, { campaignId: 'camp-step-tolerant-1' });
    assert.equal(deleteCalled, false);
  });
});

describe('createCampaignFromAiDraftActionWithDeps & wiring contracts', () => {
  test('returns success with { id } and triggers revalidation, and normalizes auth/plan/validation errors', async () => {
    let revalidated = false;
    const okRes = await createCampaignFromAiDraftActionWithDeps(makeValidSubmitInput(), {
      runCreate: async () => ({ campaignId: 'action-camp-99' }),
      revalidate: () => {
        revalidated = true;
      },
    });
    assert.deepEqual(okRes, { success: true, data: { id: 'action-camp-99' } });
    assert.equal(revalidated, true);

    const unauthRes = await createCampaignFromAiDraftActionWithDeps(makeValidSubmitInput(), {
      runCreate: async () => {
        throw new AuthenticationError('Chưa đăng nhập');
      },
      revalidate: () => {},
    });
    assert.equal(unauthRes.success, false);
    assert.equal(unauthRes.errorCode, 'ERR_UNAUTHORIZED');

    const authzRes = await createCampaignFromAiDraftActionWithDeps(makeValidSubmitInput(), {
      runCreate: async () => {
        throw new AuthorizationError('System Admin không được tạo chiến dịch');
      },
      revalidate: () => {},
    });
    assert.equal(authzRes.success, false);
    assert.equal(authzRes.errorCode, 'ERR_FORBIDDEN');

    const upgradeRes = await createCampaignFromAiDraftActionWithDeps(makeValidSubmitInput(), {
      runCreate: async () => {
        throw new BusinessRuleError('Cần gói Pro', 'ERR_PLAN_UPGRADE_REQUIRED');
      },
      revalidate: () => {},
    });
    assert.equal(upgradeRes.success, false);
    assert.equal(upgradeRes.errorCode, 'ERR_PLAN_UPGRADE_REQUIRED');

    const validationRes = await createCampaignFromAiDraftActionWithDeps(makeValidSubmitInput(), {
      runCreate: async (payload) => {
        return createCampaignFromAiDraftWithDeps(
          { ...payload, locations: [] },
          makeDefaultDeps()
        );
      },
      revalidate: () => {},
    });
    assert.equal(validationRes.success, false);
    assert.ok(validationRes.errorCode?.startsWith('VAL_'));
  });

  test('use case restricts createAdminSupabaseClient strictly to rollback deleteCampaignById and action revalidates dashboard & campaigns paths', () => {
    const useCaseSource = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'src/application/use-cases/campaigns/create-campaign-from-ai-draft.ts'
      ),
      'utf8'
    );
    const adminMatches = useCaseSource.match(/createAdminSupabaseClient/g) ?? [];
    // 1 import + 1 call strictly inside deleteCampaignById
    assert.equal(adminMatches.length, 2);

    const actionSource = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'src/features/campaigns/actions/campaign-wizard-actions.ts'
      ),
      'utf8'
    );
    assert.ok(actionSource.includes("revalidatePath('/campaigns')"));
    assert.ok(actionSource.includes("revalidatePath('/campaigns/managed')"));
    assert.ok(actionSource.includes("revalidatePath('/dashboard')"));
    assert.ok(actionSource.includes('createCampaignFromAiDraftAction'));
  });
});
