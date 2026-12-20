import React from 'react';
import { getTranslations } from 'next-intl/server';
import { FaqAccordion } from './faq-accordion';

export async function FaqSection() {
  const t = await getTranslations('marketing.faq');

  const faqs = [
    { q: t('q1'), a: t('a1') },
    { q: t('q2'), a: t('a2') },
    { q: t('q3'), a: t('a3') },
  ];

  return (
    <section id="faq" className="py-12 sm:py-16 scroll-mt-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 space-y-6">
        <div className="text-center space-y-2">
          <h2 className="text-balance text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
            {t('title')}
          </h2>
          <p className="text-pretty text-sm text-[var(--cust-muted,#52525b)]">
            {t('subtitle')}
          </p>
        </div>

        <FaqAccordion items={faqs} />
      </div>
    </section>
  );
}
