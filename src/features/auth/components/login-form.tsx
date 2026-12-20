'use client';

import React from 'react';
import { signInWithGoogleAction } from '../actions/auth-actions';
import { PwaInstallButton } from '@/components/shared/pwa-install-button';
import { ProductMark } from '@/components/product-brand/product-brand';
import {
  CheckCircle2,
  MapPin,
  QrCode,
  Zap,
  Lock,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

interface LoginFormProps {
  error?: string;
}

// Official Google Multicolored SVG Logo (Google Brand Identity Guidelines)
function GoogleColorIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.9c2.28-2.1 3.64-5.2 3.64-9.15z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.9-3.05c-1.08.72-2.45 1.16-4.03 1.16-3.1 0-5.74-2.1-6.68-4.92H1.21v3.15C3.25 21.43 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.32 14.28c-.24-.72-.37-1.49-.37-2.28s.13-1.56.37-2.28V6.57H1.21C.44 8.11 0 9.99 0 12s.44 3.89 1.21 5.43l4.11-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.57 1.21 6.57l4.11 3.15c.94-2.82 3.58-4.97 6.68-4.97z"
      />
    </svg>
  );
}

export function LoginForm({ error }: LoginFormProps) {
  const t = useTranslations('auth.login');

  return (
    <div className="w-full flex-1 grid lg:grid-cols-12">
      {/* LEFT COLUMN: Focused Clean Login Card */}
      <div className="lg:col-span-5 flex flex-col justify-center items-center p-5 sm:p-8 lg:p-12 bg-[var(--cust-bg,#f4f4f6)]">
        <div className="w-full max-w-md rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-6 sm:p-8 shadow-[var(--cust-shadow-card)]">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)]">
              <ProductMark className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--cust-muted,#52525b)]">
                {t('brandSub')}
              </span>
            </div>
          </div>

          <div className="space-y-2 mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)]">
              {t('title')}
            </h1>
            <p className="text-sm text-[var(--cust-muted,#52525b)] leading-relaxed">
              {t('subtitle')}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800 flex items-start gap-2.5"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-200 text-rose-900 text-[11px] font-bold">
                !
              </span>
              <div className="leading-relaxed">{error}</div>
            </div>
          )}

          <form action={signInWithGoogleAction}>
            <button
              type="submit"
              className="w-full h-11 flex items-center justify-center gap-3 rounded-xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] hover:bg-[var(--cust-hover,#f0f0f3)] text-[var(--cust-fg,#18181b)] font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cust-fg,#18181b)]/20 active:scale-[0.99] cursor-pointer"
            >
              <GoogleColorIcon className="h-4.5 w-4.5 shrink-0" />
              <span>{t('googleButton')}</span>
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-[var(--cust-border,#e4e4e7)] space-y-4">
            <div className="flex items-center gap-2 text-xs text-[var(--cust-muted,#52525b)]">
              <Lock className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
              <span>{t('oauthNote')}</span>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs text-[var(--cust-muted,#52525b)] font-medium">
                {t('installAppPrompt')}
              </span>
              <PwaInstallButton
                variant="outline"
                size="sm"
                className="w-full text-xs font-semibold h-10 rounded-xl"
              />
            </div>
          </div>

          <p className="mt-6 pt-5 border-t border-[var(--cust-border,#e4e4e7)] text-center text-[11px] leading-relaxed text-[var(--cust-muted,#52525b)]">
            {t('termsNotice')}
          </p>
        </div>
      </div>

      {/* RIGHT COLUMN: Dark Ink & Lime Feature Showcase */}
      <div className="hidden lg:flex lg:col-span-7 bg-[#111113] text-white flex-col justify-between p-12 xl:p-16 border-l border-[#27272a]">
        <div className="flex items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-[#e2f051] text-xs font-semibold tracking-wide">
            <Zap className="h-3.5 w-3.5" />
            <span>{t('categoryBadge')}</span>
          </div>
          <span className="text-xs text-zinc-400 font-mono">{t('version')}</span>
        </div>

        <div className="my-auto py-8 max-w-xl space-y-6">
          <h2 className="text-3xl xl:text-4xl font-bold tracking-tight leading-tight text-white">
            {t('heroTitle')}
          </h2>
          <p className="text-zinc-300 text-sm xl:text-base leading-relaxed">
            {t('heroSubtitle')}
          </p>

          <div className="grid gap-3 pt-2">
            <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white/[0.04] border border-white/10">
              <div className="h-9 w-9 rounded-xl bg-[#e2f051] text-[#18181b] flex items-center justify-center shrink-0">
                <MapPin className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {t('features.gpsTitle')}
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  {t('features.gpsDesc')}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white/[0.04] border border-white/10">
              <div className="h-9 w-9 rounded-xl bg-white/10 text-[#e2f051] flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {t('features.checklistTitle')}
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  {t('features.checklistDesc')}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-4 rounded-2xl bg-white/[0.04] border border-white/10">
              <div className="h-9 w-9 rounded-xl bg-white/10 text-white flex items-center justify-center shrink-0">
                <QrCode className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {t('features.payosTitle')}
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  {t('features.payosDesc')}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-white/10 grid grid-cols-3 gap-6">
          <div>
            <div className="text-base xl:text-lg font-bold text-[#e2f051] tracking-tight tabular-nums">
              {t('metrics.realtime')}
            </div>
            <div className="text-xs text-zinc-400 mt-0.5">{t('metrics.realtimeSub')}</div>
          </div>
          <div>
            <div className="text-base xl:text-lg font-bold text-white tracking-tight tabular-nums">
              {t('metrics.multiLocation')}
            </div>
            <div className="text-xs text-zinc-400 mt-0.5">{t('metrics.multiLocationSub')}</div>
          </div>
          <div>
            <div className="text-base xl:text-lg font-bold text-white tracking-tight tabular-nums">
              {t('metrics.automation')}
            </div>
            <div className="text-xs text-zinc-400 mt-0.5">{t('metrics.automationSub')}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
