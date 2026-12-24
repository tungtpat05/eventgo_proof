'use client';

import React, { useEffect, useState } from 'react';
import { Download, X, Share2, PlusSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslations } from 'next-intl';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaInstallBanner() {
  const t = useTranslations('common');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    const isRunningStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    if (isRunningStandalone) return;

    const dismissedAt = localStorage.getItem('eventgo_pwa_dismissed_at');
    if (dismissedAt) {
      const daysSinceDismiss = (Date.now() - parseInt(dismissedAt, 10)) / (1000 * 60 * 60 * 24);
      if (daysSinceDismiss < 7) {
        return;
      }
    }

    const ua = window.navigator.userAgent;
    const isIosDevice = /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsVisible(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    let iosTimer: number | undefined;
    if (isIosDevice) {
      iosTimer = window.setTimeout(() => {
        setIsIos(true);
        setIsVisible(true);
      }, 0);
    }

    return () => {
      if (iosTimer !== undefined) {
        window.clearTimeout(iosTimer);
      }
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsVisible(false);
      }
      setDeferredPrompt(null);
    } else if (isIos) {
      setShowIosGuide(true);
    }
  };

  const handleDismiss = () => {
    setIsVisible(false);
    localStorage.setItem('eventgo_pwa_dismissed_at', Date.now().toString());
  };

  if (!isVisible) {
    return null;
  }

  return (
    <div className="bg-[#18181b] text-white border-b border-white/10 px-4 py-2.5 relative z-40 print:hidden">
      <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192x192.png" alt="EventGo App" className="w-6 h-6 rounded-md" />
          </div>
          <div>
            <h4 className="text-sm font-semibold leading-tight text-white">
              {t('pwa.bannerTitle')}
            </h4>
            <p className="text-xs text-zinc-300 mt-0.5">
              {t('pwa.bannerDesc')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <Button
            type="button"
            variant="brand"
            size="sm"
            onClick={handleInstallClick}
            className="h-8 text-xs font-semibold gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            {t('pwa.installNow')}
          </Button>

          <button
            type="button"
            onClick={handleDismiss}
            className="text-zinc-400 hover:text-white p-1.5 rounded-lg transition-colors cursor-pointer"
            aria-label={t('pwa.dismissAria')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showIosGuide && (
        <div className="mt-2.5 pt-2.5 border-t border-white/10 text-xs text-zinc-300 max-w-[1440px] mx-auto flex flex-wrap items-center gap-2">
          <span>{t('pwa.iosBannerLabel')}</span>
          <span className="flex items-center gap-1 font-medium text-white">
            {t('pwa.iosBannerStep1Prefix')} <Share2 className="w-3.5 h-3.5 inline text-[#e2f051]" /> {t('pwa.iosBannerStep1Suffix')}
          </span>
          <span>→</span>
          <span className="flex items-center gap-1 font-medium text-white">
            {t('pwa.iosBannerStep2Prefix')} <PlusSquare className="w-3.5 h-3.5 inline text-[#e2f051]" /> {t('pwa.iosBannerStep2Suffix')}
          </span>
        </div>
      )}
    </div>
  );
}
