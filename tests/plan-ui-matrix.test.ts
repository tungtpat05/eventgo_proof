import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { AppRouterContext, type AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
  PLAN_CAPABILITIES,
  PLAN_CONFIGS,
  PlanFeature,
  type PlanConfig,
} from '../src/domain/entities';
import { SubscriptionPlanTier } from '../src/domain/enums';
import {
  AdminPlansView,
  type AdminPlansViewProps,
} from '../src/features/admin/components/admin-plans-view';
import { BillingPlanGrid } from '../src/features/subscriptions/components/billing-plan-grid';
import { BillingQuotaCard } from '../src/features/subscriptions/components/billing-quota-card';
import { type UserSubscriptionSummary } from '../src/application/use-cases/subscriptions/subscription-summary';
import { SubscriptionStatus } from '../src/domain/enums';
import { buildMarketingPricingCards, type MarketingPricingCard } from '../src/features/marketing/lib/pricing-cards';
import { PricingSectionView } from '../src/features/marketing/components/pricing-section-view';

const viCommonMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/common.json'), 'utf8')
);
const enCommonMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/common.json'), 'utf8')
);
const viAdminMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/admin.json'), 'utf8')
);
const enAdminMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/admin.json'), 'utf8')
);
const viBillingMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/billing.json'), 'utf8')
);
const enBillingMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/billing.json'), 'utf8')
);
const viMarketingPricing = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/marketing.json'), 'utf8')
).pricing;
const enMarketingPricing = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/marketing.json'), 'utf8')
).pricing;

const mockRouter: AppRouterInstance = {
  back: () => {},
  forward: () => {},
  refresh: () => {},
  push: () => {},
  replace: () => {},
  prefetch: () => {},
  bfcacheId: 'test-bfcache',
};

function extractListItems(ulHtml: string): Array<{ included: string | null; html: string }> {
  const matches = ulHtml.match(/<li[\s\S]*?<\/li>/g) ?? [];
  return matches.map((li) => {
    const attrMatch = li.match(/data-included="(true|false)"/);
    return {
      included: attrMatch ? attrMatch[1] : null,
      html: li.replaceAll('&amp;', '&'),
    };
  });
}

function makePlanConfigs(): PlanConfig[] {
  return [
    { ...PLAN_CONFIGS[SubscriptionPlanTier.FREE] },
    { ...PLAN_CONFIGS[SubscriptionPlanTier.STARTER] },
    { ...PLAN_CONFIGS[SubscriptionPlanTier.PRO] },
  ];
}

function makeMarketingTranslator(dict: Record<string, string>) {
  return (key: string, values?: Record<string, string | number>) => {
    const template = dict[key] ?? key;
    if (!values) return template;
    return template.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? `{${k}}`));
  };
}

function renderAdminPlansView(
  locale: 'vi' | 'en',
  extraProps?: Record<string, unknown>
): string {
  const messages =
    locale === 'en'
      ? { admin: enAdminMessages, common: enCommonMessages }
      : { admin: viAdminMessages, common: viCommonMessages };
  const Provider = NextIntlClientProvider as unknown as React.ComponentType<{
    locale: string;
    timeZone: string;
    messages: typeof messages;
    children?: React.ReactNode;
  }>;
  const props: AdminPlansViewProps = {
    initialPlanConfigs: makePlanConfigs(),
    ...(extraProps ?? {}),
  };

  return renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: mockRouter },
      React.createElement(
        Provider,
        { locale, timeZone: 'Asia/Ho_Chi_Minh', messages },
        React.createElement(AdminPlansView, props)
      )
    )
  );
}

function renderBillingGrid(locale: 'vi' | 'en'): string {
  const messages = locale === 'en' ? { billing: enBillingMessages } : { billing: viBillingMessages };
  const Provider = NextIntlClientProvider as unknown as React.ComponentType<{
    locale: string;
    timeZone: string;
    messages: typeof messages;
    children?: React.ReactNode;
  }>;

  return renderToStaticMarkup(
    React.createElement(
      Provider,
      { locale, timeZone: 'Asia/Ho_Chi_Minh', messages },
      React.createElement(BillingPlanGrid, {
        planConfigs: makePlanConfigs(),
        currentTier: SubscriptionPlanTier.FREE,
        isCurrentSubActive: true,
        onSelectPlan: () => {},
      })
    )
  );
}

function renderBillingQuotaCard(
  locale: 'vi' | 'en',
  tier: SubscriptionPlanTier
): string {
  const messages = locale === 'en' ? { billing: enBillingMessages } : { billing: viBillingMessages };
  const Provider = NextIntlClientProvider as unknown as React.ComponentType<{
    locale: string;
    timeZone: string;
    messages: typeof messages;
    children?: React.ReactNode;
  }>;

  const planConfig = { ...PLAN_CONFIGS[tier] };
  const summary: UserSubscriptionSummary = {
    subscription:
      tier === SubscriptionPlanTier.FREE
        ? null
        : {
            id: `sub-${tier}`,
            userId: 'user-1',
            plan: tier,
            status: SubscriptionStatus.ACTIVE,
            startedAt: new Date('2026-01-01T00:00:00Z'),
            expiresAt: new Date('2026-02-01T00:00:00Z'),
            createdAt: new Date('2026-01-01T00:00:00Z'),
            updatedAt: new Date('2026-01-01T00:00:00Z'),
          },
    planConfig,
    activeCampaignCount: 1,
    remainingCampaignSlots: planConfig.maxActiveCampaigns - 1,
    daysRemaining: tier === SubscriptionPlanTier.FREE ? null : 20,
    isExpiringSoon: false,
    isExpired: false,
    canCreateCampaign: true,
  };

  return renderToStaticMarkup(
    React.createElement(
      Provider,
      { locale, timeZone: 'Asia/Ho_Chi_Minh', messages },
      React.createElement(BillingQuotaCard, { summary })
    )
  );
}

function extractTableRow(html: string, label: string): string {
  const rows = html.match(/<tr[\s\S]*?<\/tr>/g) ?? [];
  const row = rows.find((item) => item.includes(label));
  assert.ok(row, `Expected table row containing "${label}"`);
  return row;
}

function extractRowTierStates(rowHtml: string): Record<SubscriptionPlanTier, boolean> {
  const cells = rowHtml.match(/<td[\s\S]*?<\/td>/g) ?? [];
  assert.equal(cells.length, 4, `Expected 4 <td> cells in feature row, got ${cells.length}`);
  return {
    [SubscriptionPlanTier.FREE]: cells[1].includes('<svg'),
    [SubscriptionPlanTier.STARTER]: cells[2].includes('<svg'),
    [SubscriptionPlanTier.PRO]: cells[3].includes('<svg'),
  };
}

function extractBillingCards(html: string): string[] {
  const sections = html.split('<ul ');
  return sections.slice(1).map((s) => `<ul ${s.split('</ul>')[0]}</ul>`.replaceAll('&amp;', '&'));
}

test('AdminPlansView matrix matches PLAN_CAPABILITIES across desktop, mobile, and uses clear PDF/Excel labels', () => {
  const enHtml = renderAdminPlansView('en');

  assert.ok(!enHtml.includes('(Planned)'), 'Must not render (Planned)');
  assert.ok(!enHtml.includes('(Excel Supported)'), 'Must not render (Excel Supported)');
  assert.ok(!/2[- ]?sheet/i.test(enHtml), 'AdminPlansView (en) must not contain 2-sheet wording');

  const expectedRows: Array<{ label: string; feature: PlanFeature }> = [
    { label: 'Preset Templates', feature: PlanFeature.PRESET_TEMPLATES },
    { label: 'A4 Photo Acceptance Report (PDF)', feature: PlanFeature.PRINT_PDF_REPORT },
    { label: 'Detailed Reconciliation Excel Export (.xlsx)', feature: PlanFeature.EXCEL_2SHEET_EXPORT },
    { label: 'Clone Campaign', feature: PlanFeature.CLONE_CAMPAIGN },
    { label: 'Multi-Campaign Aggregates', feature: PlanFeature.MULTI_CAMPAIGN_REPORT },
    { label: '24/7 Technical Support', feature: PlanFeature.SUPPORT_247 },
    { label: 'AI Brief-to-Campaign Builder', feature: PlanFeature.AI_CAMPAIGN_BUILDER },
  ];

  for (const { label, feature } of expectedRows) {
    const rowHtml = extractTableRow(enHtml, label);
    const states = extractRowTierStates(rowHtml);
    assert.deepEqual(states, {
      [SubscriptionPlanTier.FREE]: PLAN_CAPABILITIES[SubscriptionPlanTier.FREE][feature],
      [SubscriptionPlanTier.STARTER]: PLAN_CAPABILITIES[SubscriptionPlanTier.STARTER][feature],
      [SubscriptionPlanTier.PRO]: PLAN_CAPABILITIES[SubscriptionPlanTier.PRO][feature],
    }, `Desktop matrix mismatch for ${label}`);
  }

  // Mobile cards (< sm) render feature summaries per tier
  const mobileSections = enHtml.match(/<section[\s\S]*?<\/section>/g) ?? [];
  assert.equal(mobileSections.length, 3, 'Should render 3 mobile plan cards');
  assert.ok(mobileSections[0].includes('Preset Templates'));
  assert.ok(mobileSections[0].includes('A4 Photo Acceptance Report (PDF)'));
  assert.ok(!mobileSections[0].includes('Detailed Reconciliation Excel Export (.xlsx)'));
  assert.ok(!mobileSections[0].includes('AI Brief-to-Campaign Builder'));
  assert.ok(mobileSections[1].includes('Detailed Reconciliation Excel Export (.xlsx)'));
  assert.ok(mobileSections[1].includes('Clone Campaign'));
  assert.ok(!mobileSections[1].includes('Multi-Campaign Aggregates'));
  assert.ok(!mobileSections[1].includes('AI Brief-to-Campaign Builder'));
  assert.ok(mobileSections[2].includes('Multi-Campaign Aggregates'));
  assert.ok(mobileSections[2].includes('24/7 Technical Support'));
  assert.ok(mobileSections[2].includes('AI Brief-to-Campaign Builder'));

  const viHtml = renderAdminPlansView('vi');
  assert.ok(!viHtml.includes('(Dự kiến)'), 'VI view must not render (Dự kiến)');
  assert.ok(!viHtml.includes('(Excel hỗ trợ)'), 'VI view must not render (Excel hỗ trợ)');
  assert.ok(!/2[- ]?sheet/i.test(viHtml), 'AdminPlansView (vi) must not contain 2-sheet wording');
  assert.ok(viHtml.includes('Biên bản nghiệm thu A4 kèm ảnh (PDF)'));
  assert.ok(viHtml.includes('Xuất Excel đối soát chi tiết (.xlsx)'));
  assert.ok(viHtml.includes('Tạo nhanh chiến dịch từ Brief (AI)'));
});

test('AdminPlansView Edit dialog renders read-only capability summary without editable textarea', () => {
  const html = renderAdminPlansView('en', { initialEditingTier: SubscriptionPlanTier.STARTER });

  assert.ok(html.includes('role="dialog"'), 'Edit dialog must render when initialEditingTier is set');
  assert.ok(!html.includes('<textarea'), 'Edit dialog must not render editable <textarea> for features');
  assert.ok(html.includes('Preset Templates'), 'Edit dialog must list enabled Preset Templates capability');
  assert.ok(html.includes('A4 Photo Acceptance Report (PDF)'), 'Edit dialog must list enabled A4 Photo Acceptance Report (PDF) capability');
  assert.ok(html.includes('Detailed Reconciliation Excel Export (.xlsx)'), 'Edit dialog must list enabled Detailed Reconciliation Excel Export (.xlsx) capability');
  assert.ok(html.includes('Clone Campaign'), 'Edit dialog must list enabled Clone Campaign capability');
  const dialogHtml = html.slice(html.indexOf('role="dialog"'));
  assert.ok(dialogHtml.includes(enAdminMessages.plans.capabilitiesReadOnlyHint), 'Edit dialog must render read-only capability hint');
  assert.ok(!dialogHtml.includes('Multi-Campaign Aggregates'), 'STARTER Edit dialog must not list PRO-only capabilities');
  assert.ok(!dialogHtml.includes('24/7 Technical Support'), 'STARTER Edit dialog must not list PRO-only support');
  assert.ok(!dialogHtml.includes('AI Brief-to-Campaign Builder'), 'STARTER Edit dialog must not list PRO-only AI builder');
});

test('BillingPlanGrid renders all 9 ordered matrix rows inside all 3 cards matching PLAN_CAPABILITIES and zero booth strings', () => {
  const tiers = [
    SubscriptionPlanTier.FREE,
    SubscriptionPlanTier.STARTER,
    SubscriptionPlanTier.PRO,
  ] as const;

  for (const locale of ['vi', 'en'] as const) {
    const html = renderBillingGrid(locale);
    const msgs = locale === 'en' ? enBillingMessages.plans : viBillingMessages.plans;

    assert.equal(
      msgs.featureAiCampaignBuilder,
      locale === 'en' ? 'AI Brief-to-Campaign Builder' : 'Tạo nhanh chiến dịch từ Brief (AI)'
    );
    assert.ok(!/gian hàng|booth/i.test(html), `BillingPlanGrid (${locale}) must not mention booth`);
    assert.ok(!/2[- ]?sheet/i.test(html), `BillingPlanGrid (${locale}) must not contain 2-sheet wording`);

    const cards = extractBillingCards(html);
    assert.equal(cards.length, 3, 'BillingPlanGrid must render 3 cards');

    cards.forEach((cardHtml, tierIdx) => {
      const tier = tiers[tierIdx];
      const items = extractListItems(cardHtml);
      assert.equal(items.length, 9, `BillingPlanGrid ${tier} (${locale}) must render all 9 matrix rows`);

      const expectedRows: Array<{ text: string; included: boolean }> = [
        { text: String(PLAN_CONFIGS[tier].maxActiveCampaigns), included: true },
        { text: msgs.featureGpsReview, included: true },
        { text: msgs.featurePresetTemplates, included: PLAN_CAPABILITIES[tier][PlanFeature.PRESET_TEMPLATES] },
        { text: msgs.featurePrintPdf, included: PLAN_CAPABILITIES[tier][PlanFeature.PRINT_PDF_REPORT] },
        { text: msgs.featureExcelExport, included: PLAN_CAPABILITIES[tier][PlanFeature.EXCEL_2SHEET_EXPORT] },
        { text: msgs.featureCloneCampaign, included: PLAN_CAPABILITIES[tier][PlanFeature.CLONE_CAMPAIGN] },
        { text: msgs.featureMultiCampaign, included: PLAN_CAPABILITIES[tier][PlanFeature.MULTI_CAMPAIGN_REPORT] },
        { text: msgs.featureSupport, included: PLAN_CAPABILITIES[tier][PlanFeature.SUPPORT_247] },
        { text: msgs.featureAiCampaignBuilder, included: PLAN_CAPABILITIES[tier][PlanFeature.AI_CAMPAIGN_BUILDER] },
      ];

      expectedRows.forEach((expected, rowIdx) => {
        const item = items[rowIdx];
        assert.equal(
          item.included,
          String(expected.included),
          `BillingPlanGrid ${tier} (${locale}) row ${rowIdx + 1} data-included mismatch`
        );
        assert.ok(
          item.html.includes(expected.text),
          `BillingPlanGrid ${tier} (${locale}) row ${rowIdx + 1} expected "${expected.text}", got "${item.html}"`
        );
        const expectedSrLabel = expected.included
          ? msgs.featureIncludedLabel
          : msgs.featureExcludedLabel;
        assert.ok(
          item.html.includes(expectedSrLabel),
          `BillingPlanGrid ${tier} (${locale}) row ${rowIdx + 1} must include accessible label "${expectedSrLabel}"`
        );
      });
    });
  }
});

test('buildMarketingPricingCards and PricingSectionView render all 9 ordered matrix rows matching PLAN_CAPABILITIES in vi and en', () => {
  const configs = makePlanConfigs();
  const tiers = [
    SubscriptionPlanTier.FREE,
    SubscriptionPlanTier.STARTER,
    SubscriptionPlanTier.PRO,
  ] as const;

  for (const [locale, dict] of [
    ['vi', viMarketingPricing],
    ['en', enMarketingPricing],
  ] as const) {
    assert.equal(
      dict.featureAiCampaignBuilder,
      locale === 'en' ? 'AI Brief-to-Campaign Builder' : 'Tạo nhanh chiến dịch từ Brief (AI)'
    );
    const cards: MarketingPricingCard[] = buildMarketingPricingCards(
      configs,
      locale,
      makeMarketingTranslator(dict)
    );

    cards.forEach((card, idx) => {
      const tier = tiers[idx];
      assert.equal(card.featureItems.length, 9, `Marketing ${tier} (${locale}) must have 9 featureItems`);
      const expectedIncluded = [
        true,
        true,
        PLAN_CAPABILITIES[tier][PlanFeature.PRESET_TEMPLATES],
        PLAN_CAPABILITIES[tier][PlanFeature.PRINT_PDF_REPORT],
        PLAN_CAPABILITIES[tier][PlanFeature.EXCEL_2SHEET_EXPORT],
        PLAN_CAPABILITIES[tier][PlanFeature.CLONE_CAMPAIGN],
        PLAN_CAPABILITIES[tier][PlanFeature.MULTI_CAMPAIGN_REPORT],
        PLAN_CAPABILITIES[tier][PlanFeature.SUPPORT_247],
        PLAN_CAPABILITIES[tier][PlanFeature.AI_CAMPAIGN_BUILDER],
      ];
      assert.deepEqual(
        card.featureItems.map((i) => i.included),
        expectedIncluded,
        `Marketing ${tier} (${locale}) included flags must match PLAN_CAPABILITIES`
      );
      assert.deepEqual(
        card.features,
        card.featureItems.filter((i) => i.included).map((i) => i.label),
        `Marketing ${tier} (${locale}) legacy features array must equal included labels`
      );
      assert.ok(
        card.featureItems.every((f) => !/gian hàng|booth|2[- ]?sheet/i.test(f.label)),
        `Marketing card ${card.tier} (${locale}) must not mention booth or 2-sheet`
      );
    });

    const sectionHtml = renderToStaticMarkup(
      React.createElement(PricingSectionView, {
        plans: cards,
        labels: {
          b2bBadge: dict.b2bBadge,
          title: dict.title,
          subtitle: dict.subtitle,
          perMonth: dict.perMonth,
          includedLabel: dict.includedLabel,
          featureIncludedLabel: dict.featureIncludedLabel,
          featureExcludedLabel: dict.featureExcludedLabel,
        },
      })
    );

    assert.ok(!/gian hàng|booth/i.test(sectionHtml), `PricingSectionView (${locale}) must not mention booth`);
    assert.ok(!/2[- ]?sheet/i.test(sectionHtml), `PricingSectionView (${locale}) must not mention 2-sheet`);

    const ulBlocks = extractBillingCards(sectionHtml);
    assert.equal(ulBlocks.length, 3, 'PricingSectionView must render 3 plan lists');

    ulBlocks.forEach((ulHtml, tierIdx) => {
      const tier = tiers[tierIdx];
      const items = extractListItems(ulHtml);
      assert.equal(items.length, 9, `PricingSectionView ${tier} (${locale}) must render 9 <li> rows`);
      const expectedRows = [
        { text: String(PLAN_CONFIGS[tier].maxActiveCampaigns), included: true },
        { text: dict.featureGpsReview, included: true },
        { text: dict.featurePresetTemplates, included: PLAN_CAPABILITIES[tier][PlanFeature.PRESET_TEMPLATES] },
        { text: dict.featurePrintPdf, included: PLAN_CAPABILITIES[tier][PlanFeature.PRINT_PDF_REPORT] },
        { text: dict.featureExcelExport, included: PLAN_CAPABILITIES[tier][PlanFeature.EXCEL_2SHEET_EXPORT] },
        { text: dict.featureCloneCampaign, included: PLAN_CAPABILITIES[tier][PlanFeature.CLONE_CAMPAIGN] },
        { text: dict.featureMultiCampaign, included: PLAN_CAPABILITIES[tier][PlanFeature.MULTI_CAMPAIGN_REPORT] },
        { text: dict.featureSupport, included: PLAN_CAPABILITIES[tier][PlanFeature.SUPPORT_247] },
        { text: dict.featureAiCampaignBuilder, included: PLAN_CAPABILITIES[tier][PlanFeature.AI_CAMPAIGN_BUILDER] },
      ];
      expectedRows.forEach((expected, rowIdx) => {
        const item = items[rowIdx];
        assert.equal(item.included, String(expected.included));
        assert.ok(item.html.includes(expected.text));
        assert.ok(
          item.html.includes(
            expected.included ? dict.featureIncludedLabel : dict.featureExcludedLabel
          )
        );
      });
    });
  }
});

test('BillingQuotaCard renders tier-specific benefits aligned with new PDF/Excel wording in vi and en', () => {
  for (const locale of ['vi', 'en'] as const) {
    const msgs = locale === 'en' ? enBillingMessages.quota : viBillingMessages.quota;

    const freeHtml = renderBillingQuotaCard(locale, SubscriptionPlanTier.FREE).replaceAll('&amp;', '&');
    assert.ok(!/2[- ]?sheet/i.test(freeHtml));
    assert.ok(freeHtml.includes(msgs.benefitReportBase), `FREE (${locale}) must render base A4 PDF & preset templates benefit`);
    assert.ok(!freeHtml.includes('Excel'), `FREE (${locale}) must not mention Excel`);
    assert.ok(
      !freeHtml.includes(locale === 'en' ? 'Multi-campaign' : 'đa chiến dịch'),
      `FREE (${locale}) must not mention multi-campaign`
    );
    assert.ok(!freeHtml.includes(msgs.benefitAiCampaignBuilder), `FREE (${locale}) must not render AI builder benefit`);

    const starterHtml = renderBillingQuotaCard(locale, SubscriptionPlanTier.STARTER).replaceAll('&amp;', '&');
    assert.ok(!/2[- ]?sheet/i.test(starterHtml));
    assert.ok(starterHtml.includes(msgs.benefitReportBase), `STARTER (${locale}) must render base A4 PDF & preset templates benefit`);
    assert.ok(starterHtml.includes(msgs.benefitExcelAndClone), `STARTER (${locale}) must render Excel & Clone benefit`);
    assert.ok(
      !starterHtml.includes(locale === 'en' ? 'Multi-campaign' : 'đa chiến dịch'),
      `STARTER (${locale}) must not mention multi-campaign`
    );
    assert.ok(!starterHtml.includes(msgs.benefitAiCampaignBuilder), `STARTER (${locale}) must not render AI builder benefit`);

    const proHtml = renderBillingQuotaCard(locale, SubscriptionPlanTier.PRO).replaceAll('&amp;', '&');
    assert.ok(!/2[- ]?sheet/i.test(proHtml));
    assert.ok(proHtml.includes(msgs.benefitReportBase), `PRO (${locale}) must render base A4 PDF & preset templates benefit`);
    assert.ok(proHtml.includes(msgs.benefitExcelAndClone), `PRO (${locale}) must render Excel & Clone benefit`);
    assert.ok(proHtml.includes(msgs.benefitMultiCampaign), `PRO (${locale}) must render Multi-campaign aggregate benefit`);
    assert.ok(proHtml.includes(msgs.benefitAiCampaignBuilder), `PRO (${locale}) must render AI builder benefit`);
  }
});
