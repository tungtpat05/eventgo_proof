import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('page.tsx checks session and renders landing view for unauthenticated visitors', () => {
  const pagePath = path.resolve(process.cwd(), 'src/app/page.tsx');
  const content = fs.readFileSync(pagePath, 'utf8');
  assert.ok(content.includes('getCurrentUserSession'), 'Must check session');
  assert.ok(content.includes("redirect('/dashboard')"), 'Must redirect authenticated users');
  assert.ok(content.includes('MarketingLandingView'), 'Must render landing view for guests');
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

test('pricing section plans carry specific intent hrefs and translated badges', () => {
  const pricingPath = path.resolve(process.cwd(), 'src/features/marketing/components/pricing-section.tsx');
  assert.ok(fs.existsSync(pricingPath), 'PricingSection must exist');
  const content = fs.readFileSync(pricingPath, 'utf8');
  assert.ok(!content.includes("badge: 'Phổ biến nhất'"), 'Badge must be localized');
  assert.ok(!content.includes('<span>Bảng giá B2B</span>'), 'B2B badge must be localized');
  assert.ok(content.includes('href: \'/login?plan=starter\''), 'Starter plan must have intent link');
  assert.ok(content.includes('href: \'/login?plan=pro\''), 'Pro plan must have intent link');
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
