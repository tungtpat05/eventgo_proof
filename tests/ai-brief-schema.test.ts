import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ChecklistCategory } from '../src/domain/enums';
import {
  MAX_AI_BRIEF_FILE_BYTES,
  MAX_AI_BRIEF_TEXT_CHARS,
  aiBriefDraftSchema,
  aiBriefGeminiSchema,
  aiDraftSubmitSchema,
  hydrateAiBriefDraft,
  type AiBriefGeminiOutput,
} from '../src/application/validation/ai-brief-schema';

function createValidSubmitPayload() {
  return {
    campaign: {
      title: 'Summer Sampling Activation 2026',
      brandName: 'AquaFresh',
      description: 'Activation and sampling across key supermarkets in HCMC.',
      companyName: 'AquaFresh Vietnam Co., Ltd',
      companyTaxCode: '0312345678',
      companyAddress: '123 Nguyen Hue, District 1, HCMC',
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
        address: '72 Le Thanh Ton, Ben Nghe, District 1',
        city: 'TP.HCM',
        booths: [
          {
            tempId: 'booth-1',
            name: 'Main Atrium Booth A',
            code: 'VDK-A01',
            description: 'Ground floor atrium near main entrance',
          },
        ],
      },
    ],
    checklistItems: [
      {
        tempId: 'chk-1',
        title: 'Backdrop branding visible and clean',
        description: 'Capture wide front photo showing full brand logo',
        category: ChecklistCategory.BRANDING,
        isRequired: true,
      },
    ],
    assumptions: ['Inferred TP.HCM for District 1 venue'],
    missingInfoHints: [],
  };
}

describe('AI Brief Zod Schemas & Draft Hydration', () => {
  test('exports expected upload and text size ceilings', () => {
    assert.equal(MAX_AI_BRIEF_FILE_BYTES, 4 * 1024 * 1024);
    assert.equal(MAX_AI_BRIEF_TEXT_CHARS, 30000);
  });

  test('aiBriefGeminiSchema parses partial Gemini output and requires explicit isRecognizableBrief', () => {
    const missingFlag = aiBriefGeminiSchema.safeParse({
      campaign: {
        title: 'Vincom Sampling',
        brandName: 'BrandX',
        companyName: 'Client Co',
        startDate: '',
        endDate: '',
      },
      locations: [],
      checklistItems: [],
      assumptions: [],
      missingInfoHints: [],
    });
    assert.equal(missingFlag.success, false);

    const parsed = aiBriefGeminiSchema.parse({
      isRecognizableBrief: true,
      campaign: {
        title: 'Vincom Sampling',
        brandName: 'BrandX',
        companyName: 'Client Co',
        startDate: '',
        endDate: '',
      },
      locations: [],
      checklistItems: [
        {
          title: 'Logo placement',
          description: 'Front photo',
          category: ChecklistCategory.BRANDING,
          isRequired: true,
        },
      ],
      assumptions: ['Dates left blank for user entry'],
      missingInfoHints: ['No locations specified in brief'],
    });

    assert.equal(parsed.isRecognizableBrief, true);
    assert.equal(parsed.locations.length, 0);
    assert.equal(parsed.campaign.description, '');
    assert.equal(parsed.campaign.companyTaxCode, '');

    const rejected = aiBriefGeminiSchema.parse({
      isRecognizableBrief: false,
      campaign: {
        title: '',
        brandName: '',
        companyName: '',
      },
      locations: [],
      checklistItems: [],
      assumptions: [],
      missingInfoHints: ['Input is not an event brief'],
    });
    assert.equal(rejected.isRecognizableBrief, false);
  });

  test('hydrateAiBriefDraft accepts empty locations and blank address/city, assigns unique tempIds, and strips isRecognizableBrief', () => {
    const geminiOutput: AiBriefGeminiOutput = aiBriefGeminiSchema.parse({
      isRecognizableBrief: true,
      campaign: {
        title: 'Mall Roadshow',
        brandName: 'FreshDrink',
        description: '',
        companyName: 'FreshDrink JSC',
        companyTaxCode: '',
        companyAddress: '',
        companyContactName: '',
        companyContactEmail: '',
        companyContactPhone: '',
        startDate: '',
        endDate: '',
      },
      locations: [
        {
          name: 'Vincom Thao Dien',
          address: '',
          city: '',
          booths: [
            { name: 'Booth 1', code: '', description: '' },
            { name: 'Booth 2', code: 'B2', description: 'Near escalator' },
          ],
        },
      ],
      checklistItems: [
        {
          title: 'Standee intact',
          description: 'Take full-height photo',
          category: ChecklistCategory.POSM,
          isRequired: true,
        },
      ],
      assumptions: ['Generated standard POSM checklist'],
      missingInfoHints: ['Street address and city missing for Vincom Thao Dien'],
    });

    let seq = 0;
    const draft = hydrateAiBriefDraft(geminiOutput, () => `tmp-${++seq}`);

    assert.equal('isRecognizableBrief' in draft, false);
    assert.equal(draft.locations[0].tempId, 'tmp-1');
    assert.equal(draft.locations[0].address, '');
    assert.equal(draft.locations[0].city, '');
    assert.equal(draft.locations[0].booths[0].tempId, 'tmp-2');
    assert.equal(draft.locations[0].booths[1].tempId, 'tmp-3');
    assert.equal(draft.checklistItems[0].tempId, 'tmp-4');
    assert.deepEqual(draft.assumptions, ['Generated standard POSM checklist']);
    assert.deepEqual(draft.missingInfoHints, ['Street address and city missing for Vincom Thao Dien']);
    assert.equal(aiBriefDraftSchema.safeParse(draft).success, true);

    const emptyLocDraft = hydrateAiBriefDraft(
      aiBriefGeminiSchema.parse({
        isRecognizableBrief: true,
        campaign: {
          title: 'Checklist Only Brief',
          brandName: 'BrandY',
          companyName: 'CompanyY',
        },
        locations: [],
        checklistItems: [],
        assumptions: [],
        missingInfoHints: ['No locations or checklist provided'],
      })
    );
    assert.equal(emptyLocDraft.locations.length, 0);
    assert.equal('isRecognizableBrief' in emptyLocDraft, false);
    assert.equal(aiBriefDraftSchema.safeParse(emptyLocDraft).success, true);
  });

  test('aiDraftSubmitSchema accepts complete edited payload including empty optional contact email and 1-day campaign', () => {
    const payload = createValidSubmitPayload();
    payload.campaign.companyContactEmail = '';
    payload.campaign.endDate = payload.campaign.startDate;

    const result = aiDraftSubmitSchema.safeParse(payload);
    assert.equal(result.success, true);
  });

  test('aiDraftSubmitSchema rejects empty locations, missing city/address, empty booths, empty checklistItems, and invalid dates', () => {
    // 1. Empty locations
    const noLocations = createValidSubmitPayload();
    noLocations.locations = [];
    assert.equal(aiDraftSubmitSchema.safeParse(noLocations).success, false);

    // 2. Empty city
    const emptyCity = createValidSubmitPayload();
    emptyCity.locations[0].city = '   ';
    assert.equal(aiDraftSubmitSchema.safeParse(emptyCity).success, false);

    // 3. Empty address
    const emptyAddress = createValidSubmitPayload();
    emptyAddress.locations[0].address = '';
    assert.equal(aiDraftSubmitSchema.safeParse(emptyAddress).success, false);

    // 4. Empty booths on a location
    const noBooths = createValidSubmitPayload();
    noBooths.locations[0].booths = [];
    assert.equal(aiDraftSubmitSchema.safeParse(noBooths).success, false);

    // 5. Empty checklistItems
    const noChecklist = createValidSubmitPayload();
    noChecklist.checklistItems = [];
    assert.equal(aiDraftSubmitSchema.safeParse(noChecklist).success, false);

    // 6. endDate < startDate
    const reversedDates = createValidSubmitPayload();
    reversedDates.campaign.startDate = '2026-07-15';
    reversedDates.campaign.endDate = '2026-07-01';
    assert.equal(aiDraftSubmitSchema.safeParse(reversedDates).success, false);

    // 7. Invalid calendar date
    const impossibleDate = createValidSubmitPayload();
    impossibleDate.campaign.endDate = '2026-02-30';
    assert.equal(aiDraftSubmitSchema.safeParse(impossibleDate).success, false);

    // 8. Invalid email
    const badEmail = createValidSubmitPayload();
    badEmail.campaign.companyContactEmail = 'invalid-email';
    assert.equal(aiDraftSubmitSchema.safeParse(badEmail).success, false);

    // 9. Short campaign title / brandName / companyName
    const shortTitle = createValidSubmitPayload();
    shortTitle.campaign.title = 'AB';
    assert.equal(aiDraftSubmitSchema.safeParse(shortTitle).success, false);
  });
});
