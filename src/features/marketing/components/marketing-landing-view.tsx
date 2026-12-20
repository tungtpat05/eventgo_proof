import React from 'react';
import { HeroSection } from './hero-section';
import { FeatureGrid } from './feature-grid';
import { PricingSection } from './pricing-section';
import { FaqSection } from './faq-section';
import { MarketingFooter } from './marketing-footer';

export function MarketingLandingView() {
  return (
    <div className="customer-shell min-h-screen bg-[var(--cust-bg,#f4f4f6)] text-[var(--cust-fg,#18181b)] flex flex-col font-sans selection:bg-[var(--cust-brand-tile,#e2f051)] selection:text-[#18181b]">
      <main className="flex-1">
        <HeroSection />
        <FeatureGrid />
        <PricingSection />
        <FaqSection />
      </main>
      <MarketingFooter />
    </div>
  );
}
