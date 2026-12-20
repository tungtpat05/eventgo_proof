import React from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getTranslations } from 'next-intl/server';
import { cn } from '@/lib/utils';

export async function PricingSection() {
  const t = await getTranslations('marketing.pricing');

  const plans = [
    {
      name: t('freePlan'),
      price: t('freePrice'),
      desc: t('freeDesc'),
      highlighted: false,
      href: '/login',
      features: [
        t('featureCampaigns', { count: 2 }),
        t('featureBooths', { count: 10 }),
        t('featurePhotos'),
        t('featureReports'),
      ],
      buttonText: t('planFreeCta'),
    },
    {
      name: t('starterPlan'),
      price: t('starterPrice'),
      desc: t('starterDesc'),
      highlighted: true,
      badge: t('popularBadge'),
      href: '/login?plan=starter',
      features: [
        t('featureCampaigns', { count: 5 }),
        t('featureBooths', { count: 50 }),
        t('featurePhotos'),
        t('featureReports'),
        t('featureSupport'),
      ],
      buttonText: t('planStarterCta'),
    },
    {
      name: t('proPlan'),
      price: t('proPrice'),
      desc: t('proDesc'),
      highlighted: false,
      href: '/login?plan=pro',
      features: [
        t('featureCampaigns', { count: 20 }),
        t('featureBooths', { count: 200 }),
        t('featurePhotos'),
        t('featureReports'),
        t('featureSupport'),
      ],
      buttonText: t('planProCta'),
    },
  ];

  return (
    <section id="pricing" className="py-12 sm:py-16 scroll-mt-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <header className="text-center space-y-2 max-w-2xl mx-auto">
          <div className="inline-flex items-center rounded-full border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-3 py-1 text-xs font-medium text-[var(--cust-fg,#18181b)]">
            {t('b2bBadge')}
          </div>
          <h2 className="text-balance text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
            {t('title')}
          </h2>
          <p className="text-pretty text-sm/6 text-[var(--cust-muted,#52525b)]">
            {t('subtitle')}
          </p>
        </header>

        {/* Subgrid 3-column Pricing following layouts/pricing.md */}
        <div className="mx-auto mt-8 sm:mt-10 grid max-w-lg grid-cols-1 gap-4 lg:max-w-none lg:grid-cols-3">
          {plans.map((plan, idx) => {
            const isHighlighted = plan.highlighted;
            return (
              <article
                key={idx}
                className={cn(
                  'row-span-7 grid grid-rows-subgrid gap-y-0 rounded-2xl py-6 *:px-6 shadow-[var(--cust-shadow-card)]',
                  isHighlighted
                    ? 'bg-[#18181b] text-white'
                    : 'bg-white text-[var(--cust-fg,#18181b)] border border-[var(--cust-border-strong,#e4e4e7)]'
                )}
              >
                <div className="flex items-center justify-between gap-2 pb-2">
                  <h3 className="text-lg font-semibold">{plan.name}</h3>
                  {plan.badge && (
                    <span className="rounded-full bg-[var(--cust-brand-tile,#e2f051)] px-2.5 py-0.5 text-xs font-semibold text-[var(--cust-brand-ink,#18181b)]">
                      {plan.badge}
                    </span>
                  )}
                </div>

                <p className={cn('pb-4 text-pretty text-sm', isHighlighted ? 'text-zinc-300' : 'text-[var(--cust-muted,#52525b)]')}>
                  {plan.desc}
                </p>

                <div className="flex items-baseline gap-1 pb-1">
                  <span className="text-3xl font-bold tabular-nums">{plan.price}</span>
                  <span className={cn('text-sm', isHighlighted ? 'text-zinc-300' : 'text-[var(--cust-muted,#52525b)]')}>
                    {t('perMonth')}
                  </span>
                </div>

                <p className={cn('pb-5 text-xs', isHighlighted ? 'text-zinc-400' : 'text-[var(--cust-muted,#52525b)]')}>
                  {isHighlighted ? t('b2bBadge') : '\u00A0'}
                </p>

                <p
                  className={cn(
                    'border-t pt-4 pb-3 text-sm font-medium',
                    isHighlighted ? 'border-white/15 text-zinc-200' : 'border-[var(--cust-border-strong,#e4e4e7)] text-[var(--cust-fg,#18181b)]'
                  )}
                >
                  {t('includedLabel')}
                </p>

                <ul className="space-y-2.5 pb-6 text-sm">
                  {plan.features.map((feature, fIdx) => (
                    <li key={fIdx} className="flex items-start gap-2">
                      <Check
                        className={cn(
                          'size-4 shrink-0 mt-0.5',
                          isHighlighted ? 'text-[var(--cust-brand-tile,#e2f051)]' : 'text-[var(--cust-fg,#18181b)]'
                        )}
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                <div>
                  <Link href={plan.href} className="block w-full">
                    <Button
                      variant={isHighlighted ? 'brand' : 'secondary'}
                      className="h-12 w-full text-sm font-semibold"
                    >
                      {plan.buttonText}
                    </Button>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
