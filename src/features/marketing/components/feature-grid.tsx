import React from 'react';
import { Camera, CheckCircle2, Layers, FileSpreadsheet } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

export async function FeatureGrid() {
  const t = await getTranslations('marketing.features');

  const features = [
    {
      icon: Camera,
      title: t('f1Title'),
      desc: t('f1Desc'),
    },
    {
      icon: CheckCircle2,
      title: t('f2Title'),
      desc: t('f2Desc'),
    },
    {
      icon: Layers,
      title: t('f3Title'),
      desc: t('f3Desc'),
    },
    {
      icon: FileSpreadsheet,
      title: t('f4Title'),
      desc: t('f4Desc'),
    },
  ];

  return (
    <section id="features" className="py-12 sm:py-16 scroll-mt-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-balance text-2xl sm:text-3xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
            {t('title')}
          </h2>
          <p className="text-pretty text-sm/6 sm:text-base/7 text-[var(--cust-muted,#52525b)]">
            {t('subtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {features.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <article
                key={idx}
                className="rounded-2xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white p-5 sm:p-6 shadow-[var(--cust-shadow-card)] flex items-start gap-4"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--cust-bg,#f4f4f6)] text-[var(--cust-fg,#18181b)]">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="space-y-1 min-w-0">
                  <h3 className="text-base font-semibold text-[var(--cust-fg,#18181b)]">
                    {feature.title}
                  </h3>
                  <p className="text-pretty text-sm/6 text-[var(--cust-muted,#52525b)]">
                    {feature.desc}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
