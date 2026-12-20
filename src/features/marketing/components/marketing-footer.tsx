import React from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ProductBrand } from '@/components/product-brand/product-brand';
import { PwaInstallButton } from '@/components/shared/pwa-install-button';

export async function MarketingFooter() {
  const t = await getTranslations('marketing.footer');

  return (
    <footer className="mt-8 bg-[#111113] text-zinc-200 border-t border-zinc-800">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-12 sm:grid-cols-4 sm:px-6">
        <div className="sm:col-span-2 space-y-3">
          <ProductBrand
            name="EventGo Proof"
            subtitle={t('brandSubtitle')}
            variant="lime"
            darkSurface
          />
          <p className="max-w-sm text-pretty text-sm/6 text-zinc-400">
            {t('desc')}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            {t('product')}
          </p>
          <ul className="space-y-1 text-sm text-zinc-300">
            <li>
              <a href="#features" className="inline-flex min-h-[32px] items-center hover:text-white transition-colors">
                {t('navDemo')}
              </a>
            </li>
            <li>
              <a href="#pricing" className="inline-flex min-h-[32px] items-center hover:text-white transition-colors">
                {t('navPricing')}
              </a>
            </li>
            <li>
              <Link href="/login" className="inline-flex min-h-[32px] items-center hover:text-white transition-colors">
                {t('navLogin')}
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            {t('resources')}
          </p>
          <div className="flex flex-col items-start gap-2">
            <Link href="/login" className="inline-flex min-h-[32px] items-center text-sm text-zinc-300 hover:text-white transition-colors">
              {t('navStartFree')}
            </Link>
            <PwaInstallButton
              variant="ghost"
              size="sm"
              className="text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 px-2.5 h-9 border border-zinc-800"
            />
          </div>
        </div>
      </div>

      <div className="border-t border-zinc-800 px-4 py-4">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-400 text-center sm:text-left">
          <p>© {new Date().getFullYear()} EventGo Proof. {t('rightsReserved')}</p>
          <p>{t('techBadge')}</p>
        </div>
      </div>
    </footer>
  );
}
