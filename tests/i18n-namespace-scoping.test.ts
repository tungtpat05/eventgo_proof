import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_MESSAGE_NAMESPACES,
  getMessagesForNamespaces,
} from '../src/i18n/request';

function readJson(relPath: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8'));
}

test('getMessagesForNamespaces returns only requested namespaces for the given locale', async () => {
  const messages = await getMessagesForNamespaces('en', ['common', 'errors']);
  assert.deepEqual(Object.keys(messages).sort(), ['common', 'errors']);
  assert.deepEqual(messages.common, readJson('messages/en/common.json'));
  assert.deepEqual(messages.errors, readJson('messages/en/errors.json'));
  assert.equal('marketing' in messages, false);
  assert.equal('admin' in messages, false);
  assert.equal('campaigns' in messages, false);
});

test('getMessagesForNamespaces loads Vietnamese marketing namespace accurately and deduplicates inputs', async () => {
  const messages = await getMessagesForNamespaces('vi', ['marketing', 'marketing']);
  assert.deepEqual(Object.keys(messages), ['marketing']);
  assert.deepEqual(messages.marketing, readJson('messages/vi/marketing.json'));
});

test('getMessagesForNamespaces falls back to defaultLocale (vi) for invalid or untrusted locales', async () => {
  const viCommon = readJson('messages/vi/common.json');

  const invalidMessages = await getMessagesForNamespaces('fr', ['common']);
  assert.deepEqual(Object.keys(invalidMessages), ['common']);
  assert.deepEqual(invalidMessages.common, viCommon);

  const traversalMessages = await getMessagesForNamespaces('../../etc', ['common']);
  assert.deepEqual(Object.keys(traversalMessages), ['common']);
  assert.deepEqual(traversalMessages.common, viCommon);
});

test('getMessagesForNamespaces loads all 11 namespaces when given ALL_MESSAGE_NAMESPACES', async () => {
  const messages = await getMessagesForNamespaces('en', ALL_MESSAGE_NAMESPACES);
  assert.deepEqual(Object.keys(messages).sort(), [...ALL_MESSAGE_NAMESPACES].sort());
});

test('RootLayout only passes minimal core namespaces to NextIntlClientProvider', () => {
  const rootLayout = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/layout.tsx'),
    'utf8'
  );
  assert.ok(rootLayout.includes('getMessagesForNamespaces'), 'RootLayout must load scoped namespaces');
  assert.ok(!rootLayout.includes('getMessages()'), 'RootLayout must not serialize all 11 namespaces globally');
  assert.ok(rootLayout.includes("'common'"), 'RootLayout must include common namespace');
  assert.ok(rootLayout.includes("'errors'"), 'RootLayout must include errors namespace');
  assert.ok(!rootLayout.includes("'marketing'"), 'RootLayout must not include marketing namespace');
  assert.ok(!rootLayout.includes("'campaigns'"), 'RootLayout must not include campaigns namespace');
  assert.ok(!rootLayout.includes("'admin'"), 'RootLayout must not include admin namespace');
});

test('route-group layouts wrap children in scoped NextIntlClientProvider', () => {
  const layoutExpectations: Array<{ file: string; required: string[]; forbidden: string[] }> = [
    {
      file: 'src/app/(auth)/layout.tsx',
      required: ['common', 'auth', 'roles', 'errors'],
      forbidden: ['campaigns', 'operations', 'admin', 'marketing', 'billing', 'reports'],
    },
    {
      file: 'src/app/(dashboard)/layout.tsx',
      required: ['common', 'roles', 'campaigns', 'operations', 'locations', 'billing', 'reports', 'errors'],
      forbidden: ['admin', 'marketing', 'auth'],
    },
    {
      file: 'src/app/(admin)/admin/layout.tsx',
      required: ['common', 'admin', 'roles', 'errors'],
      forbidden: ['campaigns', 'operations', 'locations', 'billing', 'reports', 'marketing', 'auth'],
    },
  ];

  for (const { file, required, forbidden } of layoutExpectations) {
    const content = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
    assert.ok(content.includes('NextIntlClientProvider'), `${file} must render NextIntlClientProvider`);
    assert.ok(content.includes('getMessagesForNamespaces'), `${file} must call getMessagesForNamespaces`);
    for (const ns of required) {
      assert.ok(content.includes(`'${ns}'`), `${file} must include namespace '${ns}'`);
    }
    for (const ns of forbidden) {
      assert.ok(!content.includes(`'${ns}'`), `${file} must not include namespace '${ns}'`);
    }
  }
});

test('all marketing landing components are Server Components and marketing messages stay server-side', () => {
  const translatedSections = [
    'src/features/marketing/components/hero-section.tsx',
    'src/features/marketing/components/booth-preview-card.tsx',
    'src/features/marketing/components/feature-grid.tsx',
    'src/features/marketing/components/pricing-section.tsx',
    'src/features/marketing/components/faq-section.tsx',
    'src/features/marketing/components/marketing-footer.tsx',
  ];

  const landingViewPath = 'src/features/marketing/components/marketing-landing-view.tsx';
  const landingView = fs.readFileSync(path.resolve(process.cwd(), landingViewPath), 'utf8');
  assert.ok(!landingView.trimStart().startsWith("'use client'"), `${landingViewPath} should be a Server Component`);

  for (const rel of translatedSections) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.ok(!content.trimStart().startsWith("'use client'"), `${rel} should be a Server Component`);
    assert.ok(!content.trimStart().startsWith('"use client"'), `${rel} should be a Server Component`);
    assert.ok(!content.includes('useTranslations('), `${rel} should not call useTranslations`);
    assert.ok(content.includes('getTranslations('), `${rel} should call getTranslations`);
  }

  const homePage = fs.readFileSync(path.resolve(process.cwd(), 'src/app/page.tsx'), 'utf8');
  assert.ok(!homePage.includes('NextIntlClientProvider'), 'HomePage should keep marketing messages server-side');
  assert.ok(homePage.includes("redirect('/admin/dashboard')"), 'HomePage must preserve admin redirect');
  assert.ok(homePage.includes("redirect('/dashboard')"), 'HomePage must preserve dashboard redirect');
});
