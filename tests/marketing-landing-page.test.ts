import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { PLAN_CONFIGS, type PlanConfig } from '../src/domain/entities';
import { SubscriptionPlanTier } from '../src/domain/enums';
import { BillingPlanGrid } from '../src/features/subscriptions/components/billing-plan-grid';
import {
  buildMarketingPricingCards,
  formatMarketingPriceVnd,
  resolveMarketingPlanConfigs,
} from '../src/features/marketing/lib/pricing-cards';
import { resolveHomeRedirectTarget } from '../src/features/marketing/lib/home-redirect';

const viBillingMessages = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/billing.json'), 'utf8')
);
const viMarketingPricing = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/marketing.json'), 'utf8')
).pricing;
const enMarketingPricing = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'messages/en/marketing.json'), 'utf8')
).pricing;

function makeMarketingTranslator(dict: Record<string, string>) {
  return (key: string, values?: Record<string, string | number>) => {
    const template = dict[key] ?? key;
    if (!values) return template;
    return template.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? `{${k}}`));
  };
}

function makePlanList(overrides?: Partial<Record<SubscriptionPlanTier, Partial<PlanConfig>>>): PlanConfig[] {
  return [
    { ...PLAN_CONFIGS[SubscriptionPlanTier.PRO], ...overrides?.[SubscriptionPlanTier.PRO] },
    { ...PLAN_CONFIGS[SubscriptionPlanTier.FREE], ...overrides?.[SubscriptionPlanTier.FREE] },
    { ...PLAN_CONFIGS[SubscriptionPlanTier.STARTER], ...overrides?.[SubscriptionPlanTier.STARTER] },
  ];
}

test('page.tsx checks session and renders landing view for unauthenticated visitors', () => {
  const pagePath = path.resolve(process.cwd(), 'src/app/page.tsx');
  const content = fs.readFileSync(pagePath, 'utf8');
  assert.ok(content.includes('getCurrentUserSession'), 'Must check session');
  assert.ok(content.includes("redirect('/dashboard')"), 'Must redirect authenticated users');
  assert.ok(content.includes('MarketingLandingView'), 'Must render landing view for guests');
  assert.ok(content.includes('eventgo_view_mode'), 'Must read eventgo_view_mode cookie');
  assert.ok(content.includes('resolveHomeRedirectTarget'), 'Must use resolveHomeRedirectTarget');
});

test('resolveHomeRedirectTarget respects isSystemAdmin and eventgo_view_mode cookie', () => {
  assert.equal(resolveHomeRedirectTarget(null), null);
  assert.equal(resolveHomeRedirectTarget(null, 'client'), null);
  assert.equal(resolveHomeRedirectTarget({ isSystemAdmin: true }, undefined), '/admin/dashboard');
  assert.equal(resolveHomeRedirectTarget({ isSystemAdmin: true }, 'admin'), '/admin/dashboard');
  assert.equal(resolveHomeRedirectTarget({ isSystemAdmin: true }, 'client'), '/dashboard');
  assert.equal(resolveHomeRedirectTarget({ isSystemAdmin: false }, undefined), '/dashboard');
  assert.equal(resolveHomeRedirectTarget({ isSystemAdmin: false }, 'client'), '/dashboard');
});

test('orphan legacy files and unused location actions are removed', () => {
  const orphanFiles = [
    'src/features/campaigns/components/campaign-form.tsx',
    'src/features/campaigns/actions/campaign-actions.ts',
    'src/features/booths/components/campaign-activation-button.tsx',
    'src/features/locations/components/assignment-dialog.tsx',
    'src/features/locations/components/submission-approver-select.tsx',
  ];
  for (const relPath of orphanFiles) {
    assert.ok(!fs.existsSync(path.resolve(process.cwd(), relPath)), `${relPath} must be removed`);
  }

  const locationActionsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/locations/actions/location-actions.ts'),
    'utf8'
  );
  assert.ok(!locationActionsSrc.includes('assignPersonnelAction'), 'assignPersonnelAction must be removed');
  assert.ok(!locationActionsSrc.includes('assignSubmissionApproverAction'), 'assignSubmissionApproverAction must be removed');
});

test('marketing components exist with required sections', () => {
  const marketingViewPath = path.resolve(process.cwd(), 'src/features/marketing/components/marketing-landing-view.tsx');
  assert.ok(fs.existsSync(marketingViewPath), 'MarketingLandingView must exist');
  const content = fs.readFileSync(marketingViewPath, 'utf8');
  assert.ok(content.includes('HeroSection'), 'Must include HeroSection');
  assert.ok(content.includes('FeatureGrid'), 'Must include FeatureGrid');
  assert.ok(content.includes('PricingSection'), 'Must include PricingSection');
});

test('hero section mounts PwaInstallButton and has no hardcoded Vietnamese UI copy', () => {
  const heroPath = path.resolve(process.cwd(), 'src/features/marketing/components/hero-section.tsx');
  assert.ok(fs.existsSync(heroPath), 'HeroSection must exist');
  const content = fs.readFileSync(heroPath, 'utf8');
  assert.ok(content.includes('PwaInstallButton'), 'Hero section must mount PwaInstallButton');
  assert.ok(!content.includes('Nghiệm Thu Gian Hàng'), 'Hero brand subtitle must be localized');
  assert.ok(!content.includes('✓ Không cần thẻ tín dụng'), 'Hero checkmarks must be localized');
});

test('login page and auth layout mount PwaInstallButton for mobile users', () => {
  const loginPath = path.resolve(process.cwd(), 'src/features/auth/components/login-form.tsx');
  const authLayoutPath = path.resolve(process.cwd(), 'src/app/(auth)/layout.tsx');
  assert.ok(fs.existsSync(loginPath), 'LoginForm must exist');
  assert.ok(fs.existsSync(authLayoutPath), 'AuthLayout must exist');

  const loginContent = fs.readFileSync(loginPath, 'utf8');
  assert.ok(loginContent.includes('PwaInstallButton'), 'LoginForm must include PwaInstallButton');

  const layoutContent = fs.readFileSync(authLayoutPath, 'utf8');
  assert.ok(layoutContent.includes('PwaInstallButton'), 'AuthLayout must include PwaInstallButton');
});

test('pricing section loads DB plan configs with fallback and drops booth limits', () => {
  const pricingPath = path.resolve(process.cwd(), 'src/features/marketing/components/pricing-section.tsx');
  assert.ok(fs.existsSync(pricingPath), 'PricingSection must exist');
  const content = fs.readFileSync(pricingPath, 'utf8');
  assert.ok(content.includes('SupabaseSubscriptionRepository'), 'PricingSection must use SupabaseSubscriptionRepository');
  assert.ok(content.includes('getPlanConfigs'), 'PricingSection must call getPlanConfigs');
  assert.ok(content.includes('resolveMarketingPlanConfigs'), 'PricingSection must wrap DB call with fallback helper');
  assert.ok(content.includes('buildMarketingPricingCards'), 'PricingSection must build cards via shared helper');
  assert.ok(!content.includes('featureBooths'), 'PricingSection must not reference featureBooths');
  assert.ok(!content.includes('499.000đ'), 'PricingSection must not hardcode 499.000đ');
  assert.ok(!content.includes('1.499.000đ'), 'PricingSection must not hardcode 1.499.000đ');
});

test('formatMarketingPriceVnd formats 0 / 2000 / 5000 by locale', () => {
  assert.equal(formatMarketingPriceVnd(0, 'vi'), '0đ');
  assert.equal(formatMarketingPriceVnd(2000, 'vi'), '2.000đ');
  assert.equal(formatMarketingPriceVnd(5000, 'vi'), '5.000đ');
  assert.equal(formatMarketingPriceVnd(0, 'en'), '0₫');
  assert.equal(formatMarketingPriceVnd(2000, 'en'), '2,000₫');
  assert.equal(formatMarketingPriceVnd(5000, 'en'), '5,000₫');
});

test('resolveMarketingPlanConfigs falls back cleanly to PLAN_CONFIGS on error or empty list', async () => {
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(args);
  };

  try {
    const onError = await resolveMarketingPlanConfigs(async () => {
      throw new Error('DB unavailable');
    });
    assert.deepEqual(
      onError.map((c) => c.tier),
      [SubscriptionPlanTier.FREE, SubscriptionPlanTier.STARTER, SubscriptionPlanTier.PRO]
    );
    assert.equal(onError[1].priceMonthlyVnd, PLAN_CONFIGS[SubscriptionPlanTier.STARTER].priceMonthlyVnd);
    assert.equal(warnings.length, 1);
    assert.equal(warnings[0][1], 'DB unavailable');

    const onEmpty = await resolveMarketingPlanConfigs(async () => []);
    assert.deepEqual(
      onEmpty.map((c) => c.tier),
      [SubscriptionPlanTier.FREE, SubscriptionPlanTier.STARTER, SubscriptionPlanTier.PRO]
    );
  } finally {
    console.warn = originalWarn;
  }
});

test('buildMarketingPricingCards orders tiers, preserves CTAs, switches isPopular highlight, and omits booth quotas', () => {
  const starterPopular = buildMarketingPricingCards(
    makePlanList({
      [SubscriptionPlanTier.FREE]: { priceMonthlyVnd: 0, maxActiveCampaigns: 2, isPopular: false },
      [SubscriptionPlanTier.STARTER]: { priceMonthlyVnd: 2000, maxActiveCampaigns: 7, isPopular: true },
      [SubscriptionPlanTier.PRO]: { priceMonthlyVnd: 5000, maxActiveCampaigns: 25, isPopular: false },
    }),
    'vi',
    makeMarketingTranslator(viMarketingPricing)
  );

  assert.deepEqual(
    starterPopular.map((c) => c.tier),
    [SubscriptionPlanTier.FREE, SubscriptionPlanTier.STARTER, SubscriptionPlanTier.PRO]
  );
  assert.deepEqual(
    starterPopular.map((c) => c.href),
    ['/login', '/login?plan=starter', '/login?plan=pro']
  );
  assert.deepEqual(
    starterPopular.map((c) => c.price),
    ['0đ', '2.000đ', '5.000đ']
  );
  assert.equal(starterPopular[0].highlighted, false);
  assert.equal(starterPopular[1].highlighted, true);
  assert.equal(starterPopular[1].badge, viMarketingPricing.popularBadge);
  assert.equal(starterPopular[2].highlighted, false);
  assert.equal(starterPopular[2].badge, undefined);
  assert.equal(starterPopular[0].featureItems.length, 9);
  assert.equal(starterPopular[1].featureItems.length, 9);
  assert.equal(starterPopular[2].featureItems.length, 9);
  assert.equal(viMarketingPricing.featureAiCampaignBuilder, 'Tạo nhanh chiến dịch từ Brief (AI)');
  assert.equal(enMarketingPricing.featureAiCampaignBuilder, 'AI Brief-to-Campaign Builder');
  assert.ok(starterPopular[0].features.includes(viMarketingPricing.featurePrintPdf));
  assert.ok(!starterPopular[0].features.includes(viMarketingPricing.featureExcelExport));
  assert.ok(!starterPopular[0].features.includes(viMarketingPricing.featureAiCampaignBuilder));
  assert.ok(starterPopular[1].features.some((f) => f.includes('7')));
  assert.ok(starterPopular[1].features.includes(viMarketingPricing.featureExcelExport));
  assert.ok(starterPopular[1].features.includes(viMarketingPricing.featureCloneCampaign));
  assert.ok(!starterPopular[1].features.includes(viMarketingPricing.featureSupport));
  assert.ok(!starterPopular[1].features.includes(viMarketingPricing.featureAiCampaignBuilder));
  assert.ok(starterPopular[2].features.some((f) => f.includes('25')));
  assert.ok(starterPopular[2].features.includes(viMarketingPricing.featureMultiCampaign));
  assert.ok(starterPopular[2].features.includes(viMarketingPricing.featureSupport));
  assert.ok(starterPopular[2].features.includes(viMarketingPricing.featureAiCampaignBuilder));
  for (const card of starterPopular) {
    assert.ok(
      card.featureItems.every((f) => !/gian hàng|booth|2[- ]?sheet/i.test(f.label)),
      `Card ${card.tier} must not list booth quotas or 2-sheet wording: ${card.featureItems.map((i) => i.label).join(', ')}`
    );
  }

  const proPopular = buildMarketingPricingCards(
    makePlanList({
      [SubscriptionPlanTier.STARTER]: { isPopular: false },
      [SubscriptionPlanTier.PRO]: { isPopular: true, priceMonthlyVnd: 9000 },
    }),
    'en',
    makeMarketingTranslator(enMarketingPricing)
  );
  assert.equal(proPopular[1].highlighted, false);
  assert.equal(proPopular[1].badge, undefined);
  assert.equal(proPopular[2].highlighted, true);
  assert.equal(proPopular[2].badge, enMarketingPricing.popularBadge);
  assert.equal(proPopular[2].price, '9,000₫');
});

function renderBillingPlanGrid(planConfigs: PlanConfig[]): string {
  const Provider = NextIntlClientProvider as unknown as React.ComponentType<{
    locale: string;
    timeZone: string;
    messages: { billing: typeof viBillingMessages };
    children?: React.ReactNode;
  }>;
  return renderToStaticMarkup(
    React.createElement(
      Provider,
      { locale: 'vi', timeZone: 'Asia/Ho_Chi_Minh', messages: { billing: viBillingMessages } },
      React.createElement(BillingPlanGrid, {
        planConfigs,
        currentTier: SubscriptionPlanTier.FREE,
        isCurrentSubActive: true,
        onSelectPlan: () => {},
      })
    )
  );
}

test('BillingPlanGrid highlights whichever tier has isPopular true and removes booth limits', () => {
  const starterPopularConfigs = makePlanList({
    [SubscriptionPlanTier.STARTER]: { isPopular: true, priceMonthlyVnd: 2000 },
    [SubscriptionPlanTier.PRO]: { isPopular: false, priceMonthlyVnd: 5000 },
  });

  const starterHtml = renderBillingPlanGrid(starterPopularConfigs);

  assert.ok(!/gian hàng|booths/i.test(starterHtml), 'BillingPlanGrid must not display booth quota text');
  const starterPopularIdx = starterHtml.indexOf(viBillingMessages.plans.popularBadge);
  const starterNameIdx = starterHtml.indexOf(viBillingMessages.tiers.STARTER.name);
  const proNameIdx = starterHtml.indexOf(viBillingMessages.tiers.PRO.name);
  assert.ok(starterPopularIdx > -1, 'popularBadge must render');
  assert.ok(starterPopularIdx < starterNameIdx, 'popularBadge must appear on STARTER card');
  assert.ok(starterNameIdx < proNameIdx, 'STARTER must appear before PRO');

  const proPopularConfigs = makePlanList({
    [SubscriptionPlanTier.STARTER]: { isPopular: false, priceMonthlyVnd: 2000 },
    [SubscriptionPlanTier.PRO]: { isPopular: true, priceMonthlyVnd: 5000 },
  });
  const proHtml = renderBillingPlanGrid(proPopularConfigs);
  const proPopularIdx = proHtml.indexOf(viBillingMessages.plans.popularBadge);
  const proCardStarterNameIdx = proHtml.indexOf(viBillingMessages.tiers.STARTER.name);
  const proCardProNameIdx = proHtml.indexOf(viBillingMessages.tiers.PRO.name);
  assert.ok(
    proPopularIdx > proCardStarterNameIdx && proPopularIdx < proCardProNameIdx,
    'popularBadge must move to PRO card when PRO.isPopular is true'
  );
});

test('PLAN_CONFIGS, BillingQuotaCard, AdminPlansView, and specs keep only maxActiveCampaigns quota and PayOS', () => {
  assert.equal(PLAN_CONFIGS[SubscriptionPlanTier.FREE].priceMonthlyVnd, 0);
  assert.equal(PLAN_CONFIGS[SubscriptionPlanTier.STARTER].priceMonthlyVnd, 2000);
  assert.equal(PLAN_CONFIGS[SubscriptionPlanTier.PRO].priceMonthlyVnd, 5000);
  assert.equal(PLAN_CONFIGS[SubscriptionPlanTier.STARTER].isPopular, true);
  assert.equal(PLAN_CONFIGS[SubscriptionPlanTier.PRO].isPopular, false);
  for (const config of Object.values(PLAN_CONFIGS)) {
    for (const feature of config.features) {
      assert.ok(
        !/booths?|người tham gia|dung lượng/i.test(feature),
        `PLAN_CONFIGS.${config.tier} must not mention secondary limits: "${feature}"`
      );
    }
  }

  const quotaCard = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/subscriptions/components/billing-quota-card.tsx'),
    'utf8'
  );
  assert.ok(!quotaCard.includes('benefitUnlimitedBooths'), 'BillingQuotaCard must not render benefitUnlimitedBooths');

  const adminPlans = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/admin/components/admin-plans-view.tsx'),
    'utf8'
  );
  for (const removed of ['storageQuota', 'storageNotApplied', 'membersCount', 'locationsAndBooths', 'memberUnit', 'locationUnit']) {
    assert.ok(!adminPlans.includes(removed), `AdminPlansView must not render ${removed}`);
  }

  const featuresSpec = fs.readFileSync(
    path.resolve(process.cwd(), 'docs/project-info/FEATURES_SPEC.md'),
    'utf8'
  );
  assert.ok(!/sepay|enterprise|giới hạn booth|số booth tối đa|dung lượng ảnh/i.test(featuresSpec), 'FEATURES_SPEC.md must drop SePay/ENTERPRISE and secondary quotas');

  const archGuide = fs.readFileSync(
    path.resolve(process.cwd(), 'docs/project-info/ARCHITECTURE_AND_DEVELOPER_GUIDE.md'),
    'utf8'
  );
  assert.ok(!/sepay|enterprise/i.test(archGuide), 'ARCHITECTURE_AND_DEVELOPER_GUIDE.md must drop SePay/ENTERPRISE');

  const viMarketing = fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/marketing.json'), 'utf8');
  const enMarketing = fs.readFileSync(path.resolve(process.cwd(), 'messages/en/marketing.json'), 'utf8');
  assert.ok(!/499\.000|1\.499\.000|featureBooths|2[- ]?sheet/i.test(viMarketing), 'vi/marketing.json must drop legacy prices, featureBooths, and 2-sheet wording');
  assert.ok(!/499,000|1,499,000|featureBooths|2[- ]?sheet/i.test(enMarketing), 'en/marketing.json must drop legacy prices, featureBooths, and 2-sheet wording');
  for (const config of Object.values(PLAN_CONFIGS)) {
    for (const feature of config.features) {
      assert.ok(!/2[- ]?sheet/i.test(feature), `PLAN_CONFIGS.${config.tier} must not mention 2-sheet: "${feature}"`);
    }
  }
});

test('evidence demo card has no hardcoded Vietnamese or unlocalized technical jargon', () => {
  const demoPath = path.resolve(process.cwd(), 'src/features/marketing/components/booth-preview-card.tsx');
  assert.ok(fs.existsSync(demoPath), 'BoothPreviewCard must exist');
  const content = fs.readFileSync(demoPath, 'utf8');
  assert.ok(!content.includes('Chống gian lận: Camera thiết bị trực tiếp'), 'Anti-fraud badge must be localized');
  assert.ok(!content.includes('100% Tiêu chí tuân thủ đã phê duyệt'), 'Compliance ratio must be localized');
  assert.ok(!content.includes('5 / 5 Checklist Đạt'), 'Checklist pass must be localized');
  assert.ok(!content.includes('JPEG 0.85 Client Compressed'), 'Dev jargon must be replaced');
});
