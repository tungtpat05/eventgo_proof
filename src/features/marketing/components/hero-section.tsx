import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductBrand } from '@/components/product-brand/product-brand';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { PwaInstallButton } from '@/components/shared/pwa-install-button';
import { BoothPreviewCard } from './booth-preview-card';
import { MarketingMobileNav } from './marketing-mobile-nav';
import { getTranslations } from 'next-intl/server';

export async function HeroSection() {
  const [t, tStats, tCommon] = await Promise.all([
    getTranslations('marketing.hero'),
    getTranslations('marketing.stats'),
    getTranslations('common.nav'),
  ]);

  return (
    <div className="relative">
      {/* Crisp Sticky Navigation Header — Zero horizontal overflow at 375px */}
      <header className="sticky top-0 z-30 border-b border-[var(--cust-border-strong,#e4e4e7)] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="shrink-0 outline-hidden">
            <ProductBrand
              name="EventGo Proof"
              variant="lime"
              className="whitespace-nowrap"
            />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--cust-muted,#52525b)]">
            <a href="#features" className="hover:text-[var(--cust-fg,#18181b)] transition-colors">
              {t('navFeatures')}
            </a>
            <a href="#pricing" className="hover:text-[var(--cust-fg,#18181b)] transition-colors">
              {t('navPricing')}
            </a>
            <a href="#faq" className="hover:text-[var(--cust-fg,#18181b)] transition-colors">
              {t('navFaq')}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher variant="neutral" />

            <PwaInstallButton
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex h-9 text-xs"
            />

            <Link href="/login" className="hidden sm:inline-flex">
              <Button variant="ghost" size="sm" className="h-9 text-sm whitespace-nowrap">
                {t('loginButton')}
              </Button>
            </Link>

            <Link href="/login" className="hidden sm:inline-flex shrink-0">
              <Button
                variant="brand"
                size="sm"
                className="h-9 px-3 sm:px-4 text-xs sm:text-sm whitespace-nowrap"
              >
                {t('startFreeButton')}
              </Button>
            </Link>

            <MarketingMobileNav
              featuresLabel={t('navFeatures')}
              pricingLabel={t('navPricing')}
              faqLabel={t('navFaq')}
              loginLabel={t('loginButton')}
              startFreeLabel={t('startFreeButton')}
              openMenuLabel={tCommon('openMenu')}
              closeMenuLabel={tCommon('closeMenu')}
            />
          </div>
        </div>
      </header>

      {/* Option A: Clean 2-Column Hero */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-16">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.12fr_1fr]">
          <div className="space-y-5 text-left">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-3 py-1 text-xs font-medium text-[var(--cust-fg,#18181b)]">
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-[var(--cust-brand-tile,#e2f051)] border border-[var(--cust-border-strong,#e4e4e7)]"
              />
              <span>{t('badge')}</span>
            </div>

            <h1 className="text-balance text-3xl sm:text-5xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] leading-[1.12]">
              {t('title')} — {t('titleHighlight')}
            </h1>

            <p className="text-pretty max-w-[54ch] text-base/7 text-[var(--cust-muted,#52525b)]">
              {t('description')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href="/login">
                <Button variant="brand" size="lg" className="gap-2">
                  <span>{t('startFreeButton')}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </Link>

              <a href="#demo-preview">
                <Button variant="outline" size="lg">
                  {t('viewDemoButton')}
                </Button>
              </a>

              <PwaInstallButton variant="outline" size="lg" />
            </div>

            <p className="flex items-center gap-2 text-xs text-[var(--cust-muted,#52525b)] pt-1">
              <Check className="size-3.5 shrink-0 text-[var(--cust-fg,#18181b)]" aria-hidden="true" />
              <span>{t('featureChecks')}</span>
            </p>
          </div>

          <div id="demo-preview" className="scroll-mt-20">
            <BoothPreviewCard />
          </div>
        </div>

        {/* Clean 4-Metric Hairline Strip */}
        <div className="mt-12 sm:mt-16 grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[var(--cust-border,#f0f0f3)] rounded-2xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white">
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-2xl sm:text-3xl font-bold tabular-nums text-[var(--cust-fg,#18181b)]">500+</p>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{tStats('campaignsLabel')}</p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-2xl sm:text-3xl font-bold tabular-nums text-[var(--cust-fg,#18181b)]">15,000+</p>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{tStats('boothsLabel')}</p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-2xl sm:text-3xl font-bold tabular-nums text-[var(--cust-fg,#18181b)]">5x</p>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{tStats('speedLabel')}</p>
          </div>
          <div className="p-4 sm:p-5 space-y-1">
            <p className="text-2xl sm:text-3xl font-bold tabular-nums text-[var(--cust-fg,#18181b)]">100%</p>
            <p className="text-xs font-medium text-[var(--cust-muted,#52525b)]">{tStats('fraudLabel')}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
