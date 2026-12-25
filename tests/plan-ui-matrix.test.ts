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
import { buildMarketingPricingCards } from '../src/features/marketing/lib/pricing-cards';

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

test('AdminPlansView matrix matches PLAN_CAPABILITIES across desktop, mobile, and omits legacy Planned/Excel labels', () => {
  const enHtml = renderAdminPlansView('en');

  assert.ok(!enHtml.includes('(Planned)'), 'Must not render (Planned)');
  assert.ok(!enHtml.includes('(Excel Supported)'), 'Must not render (Excel Supported)');

  const expectedRows: Array<{ label: string; feature: PlanFeature }> = [
    { label: 'Preset Templates', feature: PlanFeature.PRESET_TEMPLATES },
    { label: 'A4 Print PDF', feature: PlanFeature.PRINT_PDF_REPORT },
    { label: 'Excel 2 Sheet Export', feature: PlanFeature.EXCEL_2SHEET_EXPORT },
    { label: 'Clone Campaign', feature: PlanFeature.CLONE_CAMPAIGN },
    { label: 'Multi-Campaign Aggregates', feature: PlanFeature.MULTI_CAMPAIGN_REPORT },
    { label: '24/7 Technical Support', feature: PlanFeature.SUPPORT_247 },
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
  assert.ok(mobileSections[0].includes('A4 Print PDF'));
  assert.ok(!mobileSections[0].includes('Excel 2 Sheet Export'));
  assert.ok(mobileSections[1].includes('Excel 2 Sheet Export'));
  assert.ok(mobileSections[1].includes('Clone Campaign'));
  assert.ok(!mobileSections[1].includes('Multi-Campaign Aggregates'));
  assert.ok(mobileSections[2].includes('Multi-Campaign Aggregates'));
  assert.ok(mobileSections[2].includes('24/7 Technical Support'));

  const viHtml = renderAdminPlansView('vi');
  assert.ok(!viHtml.includes('(Dự kiến)'), 'VI view must not render (Dự kiến)');
  assert.ok(!viHtml.includes('(Excel hỗ trợ)'), 'VI view must not render (Excel hỗ trợ)');
});

test('AdminPlansView Edit dialog renders read-only capability summary without editable textarea', () => {
  const html = renderAdminPlansView('en', { initialEditingTier: SubscriptionPlanTier.STARTER });

  assert.ok(html.includes('role="dialog"'), 'Edit dialog must render when initialEditingTier is set');
  assert.ok(!html.includes('<textarea'), 'Edit dialog must not render editable <textarea> for features');
  assert.ok(html.includes('Preset Templates'), 'Edit dialog must list enabled Preset Templates capability');
  assert.ok(html.includes('A4 Print PDF'), 'Edit dialog must list enabled A4 Print PDF capability');
  assert.ok(html.includes('Excel 2 Sheet Export'), 'Edit dialog must list enabled Excel 2 Sheet Export capability');
  assert.ok(html.includes('Clone Campaign'), 'Edit dialog must list enabled Clone Campaign capability');
  const dialogHtml = html.slice(html.indexOf('role="dialog"'));
  assert.ok(dialogHtml.includes(enAdminMessages.plans.capabilitiesReadOnlyHint), 'Edit dialog must render read-only capability hint');
  assert.ok(!dialogHtml.includes('Multi-Campaign Aggregates'), 'STARTER Edit dialog must not list PRO-only capabilities');
  assert.ok(!dialogHtml.includes('24/7 Technical Support'), 'STARTER Edit dialog must not list PRO-only support');
});

test('BillingPlanGrid renders distinct PLAN_CAPABILITIES feature sets per tier and zero booth strings', () => {
  for (const locale of ['vi', 'en'] as const) {
    const html = renderBillingGrid(locale);
    const msgs = locale === 'en' ? enBillingMessages.plans : viBillingMessages.plans;

    assert.ok(!/gian hàng|booth/i.test(html), `BillingPlanGrid (${locale}) must not mention booth`);

    const cards = extractBillingCards(html);
    assert.equal(cards.length, 3, 'BillingPlanGrid must render 3 cards');
    const [freeCard, starterCard, proCard] = cards;

    // FREE
    assert.ok(freeCard.includes(msgs.featurePresetAndPdf));
    assert.ok(!freeCard.includes(msgs.featureExcelAndClone));
    assert.ok(!freeCard.includes(msgs.featureMultiCampaign));
    assert.ok(!freeCard.includes(msgs.featureSupport));

    // STARTER
    assert.ok(starterCard.includes(msgs.featurePresetAndPdf));
    assert.ok(starterCard.includes(msgs.featureExcelAndClone));
    assert.ok(!starterCard.includes(msgs.featureMultiCampaign));
    assert.ok(!starterCard.includes(msgs.featureSupport));

    // PRO
    assert.ok(proCard.includes(msgs.featurePresetAndPdf));
    assert.ok(proCard.includes(msgs.featureExcelAndClone));
    assert.ok(proCard.includes(msgs.featureMultiCampaign));
    assert.ok(proCard.includes(msgs.featureSupport));
  }
});

test('buildMarketingPricingCards aligns STARTER vs PRO feature bullets with PLAN_CAPABILITIES in vi and en', () => {
  const configs = makePlanConfigs();

  for (const [locale, dict] of [
    ['vi', viMarketingPricing],
    ['en', enMarketingPricing],
  ] as const) {
    const cards = buildMarketingPricingCards(configs, locale, makeMarketingTranslator(dict));
    const [freeCard, starterCard, proCard] = cards;

    assert.ok(freeCard.features.includes(dict.featurePresetAndPdf));
    assert.ok(!freeCard.features.includes(dict.featureExcelAndClone));
    assert.ok(!freeCard.features.includes(dict.featureMultiCampaign));
    assert.ok(!freeCard.features.includes(dict.featureSupport));

    assert.ok(starterCard.features.includes(dict.featurePresetAndPdf));
    assert.ok(starterCard.features.includes(dict.featureExcelAndClone));
    assert.ok(!starterCard.features.includes(dict.featureMultiCampaign));
    assert.ok(!starterCard.features.includes(dict.featureSupport));

    assert.ok(proCard.features.includes(dict.featurePresetAndPdf));
    assert.ok(proCard.features.includes(dict.featureExcelAndClone));
    assert.ok(proCard.features.includes(dict.featureMultiCampaign));
    assert.ok(proCard.features.includes(dict.featureSupport));

    for (const card of cards) {
      assert.ok(
        card.features.every((f) => !/gian hàng|booth/i.test(f)),
        `Marketing card ${card.tier} (${locale}) must not mention booth`
      );
    }
  }
});

test('BillingQuotaCard renders tier-specific benefits aligned with PLAN_CAPABILITIES in vi and en', () => {
  for (const locale of ['vi', 'en'] as const) {
    const msgs = locale === 'en' ? enBillingMessages.quota : viBillingMessages.quota;

    const freeHtml = renderBillingQuotaCard(locale, SubscriptionPlanTier.FREE).replaceAll('&amp;', '&');
    assert.ok(freeHtml.includes(msgs.benefitReportBase), `FREE (${locale}) must render base A4 PDF & preset templates benefit`);
    assert.ok(!freeHtml.includes('Excel'), `FREE (${locale}) must not mention Excel`);
    assert.ok(
      !freeHtml.includes(locale === 'en' ? 'Multi-campaign' : 'đa chiến dịch'),
      `FREE (${locale}) must not mention multi-campaign`
    );

    const starterHtml = renderBillingQuotaCard(locale, SubscriptionPlanTier.STARTER).replaceAll('&amp;', '&');
    assert.ok(starterHtml.includes(msgs.benefitReportBase), `STARTER (${locale}) must render base A4 PDF & preset templates benefit`);
    assert.ok(starterHtml.includes(msgs.benefitExcelAndClone), `STARTER (${locale}) must render Excel 2-sheet & Clone benefit`);
    assert.ok(
      !starterHtml.includes(locale === 'en' ? 'Multi-campaign' : 'đa chiến dịch'),
      `STARTER (${locale}) must not mention multi-campaign`
    );

    const proHtml = renderBillingQuotaCard(locale, SubscriptionPlanTier.PRO).replaceAll('&amp;', '&');
    assert.ok(proHtml.includes(msgs.benefitReportBase), `PRO (${locale}) must render base A4 PDF & preset templates benefit`);
    assert.ok(proHtml.includes(msgs.benefitExcelAndClone), `PRO (${locale}) must render Excel 2-sheet & Clone benefit`);
    assert.ok(proHtml.includes(msgs.benefitMultiCampaign), `PRO (${locale}) must render Multi-campaign aggregate benefit`);
  }
});
