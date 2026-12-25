import { describe, test } from 'node:test';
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
import {
  MAX_AI_BRIEF_FILE_BYTES,
  type AiBriefDraft,
} from '../src/application/validation/ai-brief-schema';
import { ChecklistCategory } from '../src/domain/enums';
import {
  AI_BRIEF_SAMPLE_SCENARIOS,
  IMAGE_COMPRESS_THRESHOLD_BYTES,
  buildCompressedImageFilename,
  compressImageFileForBrief,
  prepareBriefFileForUpload,
  shouldAutoExpandCompanyDetails,
  validateDraftForSubmission,
  validateRawBriefFilePreflight,
} from '../src/features/campaigns/lib/ai-brief-client-utils';
import { AiCampaignLockedView } from '../src/features/campaigns/components/ai/ai-campaign-locked-view';
import { AiBriefIntakeForm } from '../src/features/campaigns/components/ai/ai-brief-intake-form';
import { AiBriefPreviewEditor } from '../src/features/campaigns/components/ai/ai-brief-preview-editor';
import { AiCampaignBuilderWorkspace } from '../src/features/campaigns/components/ai/ai-campaign-builder-workspace';
import { NewCampaignModeSwitcher } from '../src/features/campaigns/components/wizard/new-campaign-mode-switcher';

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
const viCommonMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/common.json'), 'utf8')
);
const enCommonMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/common.json'), 'utf8')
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

function renderWithIntl(locale: 'vi' | 'en', element: React.ReactElement): string {
  const messages =
    locale === 'en'
      ? { campaigns: enCampaignsMessages, roles: enRolesMessages, common: enCommonMessages }
      : { campaigns: viCampaignsMessages, roles: viRolesMessages, common: viCommonMessages };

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
      React.createElement(Provider, { locale, timeZone: 'Asia/Ho_Chi_Minh', messages }, element)
    )
  );
}

function decodeHtmlEntities(html: string): string {
  return html
    .replaceAll('&amp;', '&')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&quot;', '"');
}

function isHtmlButtonDisabled(buttonHtml: string): boolean {
  const withoutClasses = buttonHtml.replace(/class="[^"]*"/g, '');
  return /\sdisabled(?:=""|(?=\s|>))/.test(withoutClasses);
}

function createValidDraft(overrides: Partial<AiBriefDraft> = {}): AiBriefDraft {
  return {
    campaign: {
      title: 'AquaFresh Summer Activation 2026',
      brandName: 'AquaFresh',
      description: 'Sampling and interactive check-in across 2 major malls.',
      companyName: 'AquaFresh Vietnam Beverage Co., Ltd',
      companyTaxCode: '',
      companyAddress: '',
      companyContactName: '',
      companyContactEmail: '',
      companyContactPhone: '',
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
            name: 'Main Atrium Booth B1',
            code: 'VDK-B1-01',
            description: 'Central escalator lobby',
          },
        ],
      },
    ],
    checklistItems: [
      {
        tempId: 'chk-1',
        title: 'Logo and branding clear and lit',
        description: 'Capture wide front photo from walkway',
        category: ChecklistCategory.BRANDING,
        isRequired: true,
      },
    ],
    assumptions: ['Synthesized standard branding verification criterion.'],
    missingInfoHints: [],
    ...overrides,
  };
}

describe('AI Brief client utilities & validation', () => {
  test('validateDraftForSubmission accepts complete draft and flags every missing structural or campaign requirement', () => {
    const valid = validateDraftForSubmission(createValidDraft());
    assert.equal(valid.isValid, true);
    assert.equal(valid.zodResult.success, true);
    assert.deepEqual(valid.missingSummaryCodes, []);

    const noLocs = validateDraftForSubmission(createValidDraft({ locations: [] }));
    assert.equal(noLocs.isValid, false);
    assert.equal(noLocs.errors.noLocations, true);
    assert.ok(noLocs.missingSummaryCodes.includes('noLocations'));

    const missingAddrCity = validateDraftForSubmission(
      createValidDraft({
        locations: [
          {
            tempId: 'loc-x',
            name: 'Lotte Mall',
            address: '  ',
            city: '',
            booths: [],
          },
        ],
      })
    );
    assert.equal(missingAddrCity.isValid, false);
    assert.equal(missingAddrCity.errors.locations['loc-x'].address, 'required');
    assert.equal(missingAddrCity.errors.locations['loc-x'].city, 'required');
    assert.equal(missingAddrCity.errors.locations['loc-x'].noBooths, true);
    assert.ok(missingAddrCity.missingSummaryCodes.includes('locationAddress'));
    assert.ok(missingAddrCity.missingSummaryCodes.includes('locationCity'));
    assert.ok(missingAddrCity.missingSummaryCodes.includes('locationNoBooths'));

    const emptyChecklist = validateDraftForSubmission(
      createValidDraft({ checklistItems: [] })
    );
    assert.equal(emptyChecklist.isValid, false);
    assert.equal(emptyChecklist.errors.noChecklistItems, true);
    assert.ok(emptyChecklist.missingSummaryCodes.includes('noChecklistItems'));

    const base = createValidDraft();
    const reversedDates = validateDraftForSubmission({
      ...base,
      campaign: {
        ...base.campaign,
        startDate: '2026-07-20',
        endDate: '2026-07-10',
        companyContactEmail: 'not-an-email',
      },
    });
    assert.equal(reversedDates.isValid, false);
    assert.equal(reversedDates.errors.campaign.endDate, 'endBeforeStart');
    assert.equal(reversedDates.errors.campaign.companyContactEmail, 'invalidEmail');
    assert.equal(reversedDates.hasMissingCompanyDetails, true);

    const maxOverflowDraft = createValidDraft();
    maxOverflowDraft.campaign.companyTaxCode = '9'.repeat(101);
    maxOverflowDraft.campaign.companyContactName = 'N'.repeat(256);
    maxOverflowDraft.campaign.companyContactPhone = '0'.repeat(51);
    maxOverflowDraft.locations[0].booths[0].code = 'B'.repeat(101);

    const maxOverflow = validateDraftForSubmission(maxOverflowDraft);
    assert.equal(maxOverflow.isValid, false);
    assert.equal(maxOverflow.zodResult.success, false);
    assert.equal(maxOverflow.hasMissingCompanyDetails, true);
    assert.equal(maxOverflow.errors.campaign.companyTaxCode, 'maxLength');
    assert.equal(maxOverflow.errors.campaign.companyContactName, 'maxLength');
    assert.equal(maxOverflow.errors.campaign.companyContactPhone, 'maxLength');
    assert.equal(maxOverflow.errors.locations['loc-1'].booths['booth-1'].code, 'maxLength');
    assert.ok(maxOverflow.missingSummaryCodes.includes('companyTaxCode'));
    assert.ok(maxOverflow.missingSummaryCodes.includes('companyContactName'));
    assert.ok(maxOverflow.missingSummaryCodes.includes('companyContactPhone'));
    assert.ok(maxOverflow.missingSummaryCodes.includes('boothCode'));
  });

  test('shouldAutoExpandCompanyDetails expands when AI populated contact/legal fields or flagged missing info', () => {
    assert.equal(shouldAutoExpandCompanyDetails(createValidDraft()), false);

    const withTax = createValidDraft();
    withTax.campaign.companyTaxCode = '0312345678';
    assert.equal(shouldAutoExpandCompanyDetails(withTax), true);

    const withHint = createValidDraft({
      missingInfoHints: ['Missing company tax code and billing contact email'],
    });
    assert.equal(shouldAutoExpandCompanyDetails(withHint), true);
  });

  test('validateRawBriefFilePreflight, buildCompressedImageFilename, and prepareBriefFileForUpload enforce <= 4 MB and Canvas image compression', async () => {
    assert.equal(
      validateRawBriefFilePreflight({ name: 'empty.pdf', type: 'application/pdf', size: 0 }).ok,
      false
    );
    assert.equal(
      validateRawBriefFilePreflight({ name: 'malware.exe', type: 'application/octet-stream', size: 128 }).ok,
      false
    );
    assert.deepEqual(
      validateRawBriefFilePreflight({
        name: 'big-brief.pdf',
        type: 'application/pdf',
        size: MAX_AI_BRIEF_FILE_BYTES + 1,
      }),
      { ok: false, errorKey: 'errFileTooLarge' }
    );
    assert.deepEqual(
      validateRawBriefFilePreflight({
        name: 'photo.png',
        type: 'image/png',
        size: IMAGE_COMPRESS_THRESHOLD_BYTES + 500_000,
      }),
      { ok: true, kind: 'image', needsCompression: true }
    );

    assert.equal(buildCompressedImageFilename('event-brief.PNG'), 'event-brief.jpg');
    assert.equal(buildCompressedImageFilename('scan.webp'), 'scan.jpg');

    const smallPng = new File([new Uint8Array(1024)], 'small.png', { type: 'image/png' });
    let compressorCalled = false;
    const smallResult = await prepareBriefFileForUpload(smallPng, async (file) => {
      compressorCalled = true;
      return file;
    });
    assert.equal(smallResult.ok, true);
    assert.equal(compressorCalled, false);
    if (smallResult.ok) {
      assert.equal(smallResult.wasCompressed, false);
    }

    const heavyPng = new File(
      [new Uint8Array(IMAGE_COMPRESS_THRESHOLD_BYTES + 1024)],
      'board-photo.png',
      { type: 'image/png' }
    );
    const compressedResult = await prepareBriefFileForUpload(heavyPng, async () => {
      return new File([new Uint8Array(1_200_000)], 'board-photo.jpg', {
        type: 'image/jpeg',
      });
    });
    assert.equal(compressedResult.ok, true);
    if (compressedResult.ok) {
      assert.equal(compressedResult.wasCompressed, true);
      assert.equal(compressedResult.file.name, 'board-photo.jpg');
      assert.equal(compressedResult.file.type, 'image/jpeg');
    }

    const hugeOver4MbPng = new File(
      [new Uint8Array(MAX_AI_BRIEF_FILE_BYTES + 500_000)],
      'huge-board.png',
      { type: 'image/png' }
    );
    const stillTooLarge = await prepareBriefFileForUpload(hugeOver4MbPng, async () => {
      return new File([new Uint8Array(MAX_AI_BRIEF_FILE_BYTES + 10)], 'huge-board.jpg', {
        type: 'image/jpeg',
      });
    });
    assert.deepEqual(stillTooLarge, { ok: false, errorKey: 'errFileTooLarge' });

    // If compressed result is larger than original while original <= 4 MB, keep original untouched
    const moderatePng = new File(
      [new Uint8Array(IMAGE_COMPRESS_THRESHOLD_BYTES + 2048)],
      'moderate.png',
      { type: 'image/png' }
    );
    const inflatedResult = await prepareBriefFileForUpload(moderatePng, async () => {
      return new File([new Uint8Array(moderatePng.size + 50_000)], 'moderate.jpg', {
        type: 'image/jpeg',
      });
    });
    assert.equal(inflatedResult.ok, true);
    if (inflatedResult.ok) {
      assert.equal(inflatedResult.wasCompressed, false);
      assert.equal(inflatedResult.file, moderatePng);
      assert.equal(inflatedResult.file.name, 'moderate.png');
      assert.equal(inflatedResult.file.type, 'image/png');
    }

    // When Canvas toBlob returns null: <= 4 MB keeps original file untouched; > 4 MB fails cleanly
    const nullBlobMockDeps = {
      loadImage: async () => ({
        img: { naturalWidth: 1200, naturalHeight: 900, width: 1200, height: 900 } as HTMLImageElement,
        cleanup: () => {},
      }),
      createCanvas: () =>
        ({
          width: 0,
          height: 0,
          getContext: () =>
            ({
              fillStyle: '#ffffff',
              fillRect: () => {},
              drawImage: () => {},
            }) as unknown as CanvasRenderingContext2D,
          toBlob: (cb: BlobCallback) => cb(null),
        }) as unknown as HTMLCanvasElement,
    };

    const underCeilingResult = await compressImageFileForBrief(moderatePng, undefined, nullBlobMockDeps);
    assert.equal(underCeilingResult.compressed, false);
    assert.equal(underCeilingResult.file, moderatePng);
    assert.equal(underCeilingResult.file.name, 'moderate.png');
    assert.equal(underCeilingResult.file.type, 'image/png');

    const overCeilingPng = new File(
      [new Uint8Array(MAX_AI_BRIEF_FILE_BYTES + 4096)],
      'oversized.png',
      { type: 'image/png' }
    );
    await assert.rejects(
      () => compressImageFileForBrief(overCeilingPng, undefined, nullBlobMockDeps),
      /CANVAS_COMPRESS_FAILED/
    );

    const overCeilingPrepared = await prepareBriefFileForUpload(overCeilingPng, (f) =>
      compressImageFileForBrief(f, undefined, nullBlobMockDeps)
    );
    assert.deepEqual(overCeilingPrepared, { ok: false, errorKey: 'errImageCompressFailed' });
  });

  test('sample scenarios define 3 scenarios without 1-click jargon', () => {
    assert.equal(AI_BRIEF_SAMPLE_SCENARIOS.length, 3);
    assert.deepEqual(
      AI_BRIEF_SAMPLE_SCENARIOS.map((s) => s.id),
      ['supermarket', 'mall', 'roadshow']
    );
    const serialized = JSON.stringify({
      vi: viCampaignsMessages.aiBuilder,
      en: enCampaignsMessages.aiBuilder,
    });
    assert.equal(/1[- ]?click/i.test(serialized), false);
  });
});

describe('AI Brief Builder UI components (SSR VI & EN)', () => {
  test('NewCampaignModeSwitcher renders manual & AI tabs with PRO badge and zero raw keys', () => {
    for (const locale of ['vi', 'en'] as const) {
      const msgs = locale === 'en' ? enCampaignsMessages : viCampaignsMessages;
      const html = renderWithIntl(
        locale,
        React.createElement(NewCampaignModeSwitcher, {
          mode: 'ai',
          canUseAiBuilder: false,
        })
      );

      assert.ok(html.includes('href="/campaigns/new?mode=manual"'));
      assert.ok(html.includes('href="/campaigns/new?mode=ai"'));
      assert.ok(html.includes(msgs.modeSwitcher.manualTab));
      assert.ok(html.includes(msgs.modeSwitcher.aiTab));
      assert.ok(html.includes(msgs.modeSwitcher.proBadge));
      assert.ok(!html.includes('campaigns.modeSwitcher.'));
    }
  });

  test('AiCampaignLockedView renders PRO lock copy, /settings/billing CTA, and manual fallback in vi and en without raw keys', () => {
    for (const locale of ['vi', 'en'] as const) {
      const msgs = locale === 'en' ? enCampaignsMessages.aiBuilder : viCampaignsMessages.aiBuilder;
      const html = renderWithIntl(locale, React.createElement(AiCampaignLockedView));

      assert.ok(html.includes(msgs.locked.badge));
      assert.ok(html.includes(msgs.locked.title));
      assert.ok(html.includes(msgs.locked.description));
      assert.ok(html.includes('href="/settings/billing"'));
      assert.ok(html.includes(msgs.locked.upgradeCta));
      assert.ok(html.includes('href="/campaigns/new?mode=manual"'));
      assert.ok(html.includes(msgs.locked.manualFallback));
      assert.ok(!html.includes('campaigns.aiBuilder.'));
    }
  });

  test('AiBriefIntakeForm renders locale-matched optional .docx link, 3 sample chips without 1-click jargon, <= 4 MB dropzone, and submit button', () => {
    for (const locale of ['vi', 'en'] as const) {
      const msgs = locale === 'en' ? enCampaignsMessages.aiBuilder : viCampaignsMessages.aiBuilder;
      const html = renderWithIntl(
        locale,
        React.createElement(AiBriefIntakeForm, {
          briefText: 'a'.repeat(1234),
          onBriefTextChange: () => {},
          onDraftParsed: () => {},
        })
      );

      const expectedTemplateHref =
        locale === 'en'
          ? '/templates/EventGo_Event_Brief_Template_EN.docx'
          : '/templates/EventGo_Event_Brief_Template_VI.docx';

      const expectedCountHint =
        locale === 'en' ? '1,234/30,000' : '1.234/30.000';
      assert.ok(
        html.includes(expectedCountHint),
        `Expected deterministic ${locale} counter "${expectedCountHint}" in HTML`
      );
      assert.ok(html.includes(`href="${expectedTemplateHref}"`));
      assert.ok(html.includes(msgs.intake.optionalTemplateLink));
      assert.ok(html.includes(msgs.intake.sampleHeading));
      assert.ok(html.includes(msgs.samples.supermarket.label));
      assert.ok(html.includes(msgs.samples.mall.label));
      assert.ok(html.includes(msgs.samples.roadshow.label));
      assert.ok(decodeHtmlEntities(html).includes(msgs.intake.dropzoneSizeHint));
      assert.ok(html.includes('4 MB'));
      assert.ok(html.includes(msgs.intake.submitBtn));
      assert.equal(/1[- ]?click/i.test(html), false);
      assert.ok(!html.includes('campaigns.aiBuilder.'));
    }
  });

  test('AiBriefPreviewEditor renders missing-fields stop banner and disables submit when locations, address/city, booths, or checklistItems are empty', () => {
    const brokenCases: Array<{ label: string; draft: AiBriefDraft }> = [
      {
        label: 'empty locations',
        draft: createValidDraft({ locations: [] }),
      },
      {
        label: 'empty address and city',
        draft: createValidDraft({
          locations: [
            {
              tempId: 'loc-1',
              name: 'Vincom Dong Khoi',
              address: '',
              city: '',
              booths: [{ tempId: 'b-1', name: 'Booth A', code: '', description: '' }],
            },
          ],
        }),
      },
      {
        label: 'empty booths',
        draft: createValidDraft({
          locations: [
            {
              tempId: 'loc-1',
              name: 'Vincom Dong Khoi',
              address: '72 Le Thanh Ton',
              city: 'TP.HCM',
              booths: [],
            },
          ],
        }),
      },
      {
        label: 'empty checklistItems',
        draft: createValidDraft({ checklistItems: [] }),
      },
    ];

    for (const locale of ['vi', 'en'] as const) {
      const msgs = locale === 'en' ? enCampaignsMessages.aiBuilder : viCampaignsMessages.aiBuilder;
      for (const testCase of brokenCases) {
        const html = renderWithIntl(
          locale,
          React.createElement(AiBriefPreviewEditor, {
            draft: testCase.draft,
            onDraftChange: () => {},
            onRequestRescan: () => {},
          })
        );

        assert.ok(
          html.includes(msgs.preview.missingBannerTitle),
          `${testCase.label} (${locale}) must render missing-fields stop banner`
        );

        const buttons = html.match(/<button[\s\S]*?<\/button>/g) ?? [];
        const submitBtn = buttons.find((b) =>
          decodeHtmlEntities(b).includes(msgs.preview.createDraftBtn)
        );
        assert.ok(submitBtn, `${testCase.label} (${locale}) must render submit button`);
        assert.ok(
          isHtmlButtonDisabled(submitBtn),
          `${testCase.label} (${locale}) must disable submit button until fixed`
        );
      }
    }
  });

  test('AiBriefPreviewEditor enables submit on valid draft, uses SelectMenu & CheckboxControl, and auto-expands company details when populated', () => {
    const populatedCompanyDraft = createValidDraft();
    populatedCompanyDraft.campaign.companyTaxCode = '0312345678';
    populatedCompanyDraft.campaign.companyContactEmail = 'billing@aquafresh.vn';

    const html = renderWithIntl(
      'en',
      React.createElement(AiBriefPreviewEditor, {
        draft: populatedCompanyDraft,
        onDraftChange: () => {},
        onRequestRescan: () => {},
      })
    );

    assert.ok(!html.includes(enCampaignsMessages.aiBuilder.preview.missingBannerTitle));
    assert.ok(!html.includes('<select'), 'Must use SelectMenu instead of native <select>');
    assert.ok(!html.includes('type="checkbox"'), 'Must use CheckboxControl instead of native checkbox');
    assert.ok(html.includes('0312345678'), 'Populated company details accordion must auto-expand');
    assert.ok(html.includes('billing@aquafresh.vn'));

    const buttons = html.match(/<button[\s\S]*?<\/button>/g) ?? [];
    const submitBtn = buttons.find((b) =>
      decodeHtmlEntities(b).includes(enCampaignsMessages.aiBuilder.preview.createDraftBtn)
    );
    assert.ok(submitBtn);
    assert.equal(isHtmlButtonDisabled(submitBtn), false);
  });

  test('AiBriefPreviewEditor renders inline errors, summary banner, and blocks submit when company max lengths or booth code max length are exceeded', () => {
    const overflowDraft = createValidDraft();
    overflowDraft.campaign.companyTaxCode = '9'.repeat(101);
    overflowDraft.campaign.companyContactName = 'N'.repeat(256);
    overflowDraft.campaign.companyContactPhone = '0'.repeat(51);
    overflowDraft.locations[0].booths[0].code = 'B'.repeat(101);

    for (const locale of ['vi', 'en'] as const) {
      const msgs = locale === 'en' ? enCampaignsMessages.aiBuilder.preview : viCampaignsMessages.aiBuilder.preview;
      const html = renderWithIntl(
        locale,
        React.createElement(AiBriefPreviewEditor, {
          draft: overflowDraft,
          onDraftChange: () => {},
          onRequestRescan: () => {},
        })
      );

      assert.ok(html.includes(msgs.missingBannerTitle));
      assert.ok(html.includes(msgs.errCompanyTaxCodeMax));
      assert.ok(html.includes(msgs.errContactNameMax));
      assert.ok(html.includes(msgs.errContactPhoneMax));
      assert.ok(html.includes(msgs.errBoothCodeMax));

      const buttons = html.match(/<button[\s\S]*?<\/button>/g) ?? [];
      const submitBtn = buttons.find((b) =>
        decodeHtmlEntities(b).includes(msgs.createDraftBtn)
      );
      assert.ok(submitBtn);
      assert.equal(isHtmlButtonDisabled(submitBtn), true);
    }
  });

  test('AiCampaignBuilderWorkspace renders header breadcrumb, h1, and initial intake form in vi and en', () => {
    for (const locale of ['vi', 'en'] as const) {
      const msgs = locale === 'en' ? enCampaignsMessages : viCampaignsMessages;
      const html = renderWithIntl(locale, React.createElement(AiCampaignBuilderWorkspace));

      assert.ok(html.includes('href="/campaigns/managed"'));
      assert.ok(html.includes(msgs.wizard.header.managedCampaigns));
      assert.ok(html.includes(msgs.aiBuilder.locked.title));
      assert.ok(html.includes(msgs.aiBuilder.intake.submitBtn));
      assert.ok(!html.includes('campaigns.aiBuilder.'));
      assert.ok(!html.includes('campaigns.wizard.'));
    }
  });
});

describe('Campaign entry-point pages & RSC parallelization contracts', () => {
  test('campaigns/managed/page.tsx includes /campaigns/new?mode=ai CTA with PRO badge and accessible buttonVariants', () => {
    const managedSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/(dashboard)/campaigns/managed/page.tsx'),
      'utf8'
    );
    assert.ok(managedSrc.includes('/campaigns/new?mode=ai'));
    assert.ok(managedSrc.includes('aiCreateBtn'));
    assert.ok(managedSrc.includes('buttonVariants'));
    assert.ok(managedSrc.includes('Badge'));
  });

  test('campaigns/new/page.tsx parallelizes session/searchParams/translations and gates AI builder with PlanFeature.AI_CAMPAIGN_BUILDER', () => {
    const newPageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/(dashboard)/campaigns/new/page.tsx'),
      'utf8'
    );
    assert.ok(newPageSrc.includes('Promise.all(['));
    assert.ok(newPageSrc.includes('getCurrentUserSession()'));
    assert.ok(newPageSrc.includes('getEffectiveUserPlanTierUseCase'));
    assert.ok(newPageSrc.includes('PlanFeature.AI_CAMPAIGN_BUILDER'));
    assert.ok(newPageSrc.includes('NewCampaignModeSwitcher'));
    assert.ok(newPageSrc.includes('AiCampaignLockedView'));
    assert.ok(newPageSrc.includes('AiCampaignBuilderWorkspace'));
  });
});
