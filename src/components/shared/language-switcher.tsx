'use client';

import { useState, useTransition } from 'react';
import { useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { setLocaleAction } from '@/i18n/actions';
import { Locale } from '@/i18n/config';
import { cn } from '@/lib/utils';

export interface LanguageSwitcherProps {
  variant?: 'default' | 'neutral';
}

export function LanguageSwitcher({ variant = 'default' }: LanguageSwitcherProps) {
  const currentLocale = useLocale() as Locale;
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
      aria-label="Chuyển đổi ngôn ngữ / Switch language"
      className={cn(
        'inline-flex items-center p-0.5 select-none',
        isNeutral
          ? 'h-9 rounded-lg border border-[var(--ad-border-strong,#e4e4e7)] bg-[var(--ad-surface,#ffffff)]'
          : 'rounded-full bg-slate-100 border border-slate-200/80 shadow-2xs'
      )}
    >
      {/* English button (Left) */}
      <button
        type="button"
        onClick={() => handleSelect('en')}
        disabled={isPending || currentLocale === 'en'}
        aria-pressed={currentLocale === 'en'}
        title={currentLocale === 'en' ? 'English (Active)' : 'Switch to English'}
        className={cn(
          'flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default',
          isNeutral
            ? 'h-8 min-w-[34px] px-2 rounded-md text-xs font-medium'
            : 'min-w-[34px] sm:min-w-[36px] h-6 sm:h-6.5 px-2 rounded-full text-[11px] font-bold',
          currentLocale === 'en'
            ? isNeutral
              ? 'bg-[var(--ad-secondary,#e7e8ec)] text-[var(--ad-primary,#181818)]'
              : 'bg-white text-blue-600 shadow-xs'
            : isNeutral
            ? 'text-[var(--ad-muted,#6e6e73)] hover:text-[var(--ad-fg,#2c2c2c)]'
            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
        )}
      >
        {isPending && pendingLocale === 'en' ? (
          <Loader2 className={cn('h-3 w-3 animate-spin', isNeutral ? 'text-[var(--ad-fg,#2c2c2c)]' : 'text-blue-600')} />
        ) : (
          'EN'
        )}
      </button>

      {/* Tiếng Việt button (Right) */}
      <button
        type="button"
        onClick={() => handleSelect('vi')}
        disabled={isPending || currentLocale === 'vi'}
        aria-pressed={currentLocale === 'vi'}
        title={currentLocale === 'vi' ? 'Tiếng Việt (Đang dùng)' : 'Chuyển sang Tiếng Việt'}
        className={cn(
          'flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default',
          isNeutral
            ? 'h-8 min-w-[34px] px-2 rounded-md text-xs font-medium'
            : 'min-w-[34px] sm:min-w-[36px] h-6 sm:h-6.5 px-2 rounded-full text-[11px] font-bold',
          currentLocale === 'vi'
            ? isNeutral
              ? 'bg-[var(--ad-secondary,#e7e8ec)] text-[var(--ad-primary,#181818)]'
              : 'bg-white text-blue-600 shadow-xs'
            : isNeutral
            ? 'text-[var(--ad-muted,#6e6e73)] hover:text-[var(--ad-fg,#2c2c2c)]'
            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
        )}
      >
        {isPending && pendingLocale === 'vi' ? (
          <Loader2 className={cn('h-3 w-3 animate-spin', isNeutral ? 'text-[var(--ad-fg,#2c2c2c)]' : 'text-blue-600')} />
        ) : (
          'VI'
        )}
      </button>
    </div>
  );
}
