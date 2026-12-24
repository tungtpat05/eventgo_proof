'use client';

import { useState, useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { setLocaleAction } from '@/i18n/actions';
import { Locale } from '@/i18n/config';
import { cn } from '@/lib/utils';

export interface LanguageSwitcherProps {
  variant?: 'default' | 'neutral';
}

export function LanguageSwitcher({ variant = 'neutral' }: LanguageSwitcherProps) {
  const currentLocale = useLocale() as Locale;
  const t = useTranslations('common');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingLocale, setPendingLocale] = useState<Locale | null>(null);

  const isNeutral = variant === 'neutral';

  const handleSelect = (nextLocale: Locale) => {
    if (nextLocale === currentLocale || isPending) return;
    setPendingLocale(nextLocale);
    startTransition(async () => {
      await setLocaleAction(nextLocale);
      router.refresh();
      setPendingLocale(null);
    });
  };

  return (
    <div
      role="group"
      aria-label={t('user.switchLanguageAria')}
      className={cn(
        'inline-flex items-center p-0.5 select-none',
        isNeutral
          ? 'h-9 rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white'
          : 'h-9 rounded-full bg-[var(--cust-bg,#f4f4f6)] border border-[var(--cust-border-strong,#e4e4e7)]'
      )}
    >
      <button
        type="button"
        onClick={() => handleSelect('en')}
        disabled={isPending || currentLocale === 'en'}
        aria-pressed={currentLocale === 'en'}
        title={currentLocale === 'en' ? t('user.englishActive') : t('user.switchToEnglish')}
        className={cn(
          'flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default',
          isNeutral
            ? 'h-7.5 min-w-[34px] px-2 rounded-lg text-xs font-medium'
            : 'min-w-[34px] h-7.5 px-2 rounded-full text-xs font-semibold',
          currentLocale === 'en'
            ? 'bg-[var(--cust-secondary,#e7e8ec)] text-[var(--cust-primary,#18181b)] font-semibold'
            : 'text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]'
        )}
      >
        {isPending && pendingLocale === 'en' ? (
          <Loader2 className="h-3 w-3 animate-spin text-[var(--cust-fg,#18181b)]" />
        ) : (
          'EN'
        )}
      </button>

      <button
        type="button"
        onClick={() => handleSelect('vi')}
        disabled={isPending || currentLocale === 'vi'}
        aria-pressed={currentLocale === 'vi'}
        title={currentLocale === 'vi' ? t('user.vietnameseActive') : t('user.switchToVietnamese')}
        className={cn(
          'flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default',
          isNeutral
            ? 'h-7.5 min-w-[34px] px-2 rounded-lg text-xs font-medium'
            : 'min-w-[34px] h-7.5 px-2 rounded-full text-xs font-semibold',
          currentLocale === 'vi'
            ? 'bg-[var(--cust-secondary,#e7e8ec)] text-[var(--cust-primary,#18181b)] font-semibold'
            : 'text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]'
        )}
      >
        {isPending && pendingLocale === 'vi' ? (
          <Loader2 className="h-3 w-3 animate-spin text-[var(--cust-fg,#18181b)]" />
        ) : (
          'VI'
        )}
      </button>
    </div>
  );
}
