'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { Download, X, Share2, PlusSquare, Smartphone, MoreVertical, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// Module-level cache so if beforeinstallprompt fired earlier, any newly mounted button can access it
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((listener) => listener());
  });

  window.addEventListener('appinstalled', () => {
    globalDeferredPrompt = null;
    promptListeners.forEach((listener) => listener());
  });
}

const emptySubscribe = () => () => {};

function subscribePrompt(listener: () => void) {
  promptListeners.add(listener);
  return () => {
    promptListeners.delete(listener);
  };
}

function getPromptSnapshot() {
  return globalDeferredPrompt;
}

function subscribeStandalone(listener: () => void) {
  const mql = window.matchMedia('(display-mode: standalone)');
  mql.addEventListener('change', listener);
  return () => mql.removeEventListener('change', listener);
}

function getStandaloneSnapshot() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function getIsIosSnapshot() {
  const ua = window.navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)
  );
}

export interface PwaInstallButtonProps {
  variant?: 'default' | 'outline' | 'secondary' | 'ghost';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  className?: string;
  showIcon?: boolean;
  label?: string;
  hideIfStandalone?: boolean;
}

export function PwaInstallButton({
  variant = 'default',
  size = 'sm',
  className,
  showIcon = true,
  label,
  hideIfStandalone = true,
}: PwaInstallButtonProps) {
  const t = useTranslations('common.pwa');
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const deferredPrompt = useSyncExternalStore(
    subscribePrompt,
    getPromptSnapshot,
    () => null
  );
  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    () => false
  );
  const isIos = useSyncExternalStore(
    emptySubscribe,
    getIsIosSnapshot,
    () => false
  );
  const [showModal, setShowModal] = useState(false);

  if (!isMounted) return null;
  if (hideIfStandalone && isStandalone) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          globalDeferredPrompt = null;
          promptListeners.forEach((listener) => listener());
        }
      } catch {
        setShowModal(true);
      }
    } else {
      setShowModal(true);
    }
  };

  const buttonText = label || t('installApp');

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={handleClick}
        className={cn(
          'cursor-pointer transition-all duration-200 font-semibold gap-1.5 shrink-0',
          className
        )}
        title={t('installPromptTitle')}
      >
        {showIcon && <Download className="w-4 h-4" />}
        <span>{buttonText}</span>
      </Button>

      {/* Instructional Modal for iOS or Browsers without automatic trigger */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in"
          onClick={() => setShowModal(false)}
        >
          <div
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900 animate-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-5 flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-base leading-tight">
                    {t('installPromptTitle')}
                  </h3>
                  <p className="text-xs text-blue-100 mt-0.5">
                    {t('installPromptDesc')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-white/80 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Guide Content */}
            <div className="p-5 space-y-4 text-xs sm:text-sm">
              {isIos ? (
                <div className="space-y-3">
                  <div className="font-semibold text-slate-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600" />
                    <span>{t('iosGuideTitle')}</span>
                  </div>
                  <ol className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-slate-700">
                    <li className="flex items-start gap-2">
                      <span className="font-bold text-blue-600">1.</span>
                      <span>
                        {t('iosStep1')}{' '}
                        <Share2 className="w-3.5 h-3.5 inline text-blue-600 mx-0.5" />
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="font-bold text-blue-600">2.</span>
                      <span>
                        {t('iosStep2')}{' '}
                        <PlusSquare className="w-3.5 h-3.5 inline text-blue-600 mx-0.5" />
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="font-bold text-blue-600">3.</span>
                      <span>{t('iosStep3')}</span>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="font-semibold text-slate-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-blue-600" />
                    <span>{t('androidGuideTitle')}</span>
                  </div>
                  <ol className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 text-slate-700">
                    <li className="flex items-start gap-2">
                      <span className="font-bold text-blue-600">1.</span>
                      <span>
                        {t('androidStep1')}{' '}
                        <MoreVertical className="w-3.5 h-3.5 inline text-slate-600 mx-0.5" />
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="font-bold text-blue-600">2.</span>
                      <span>{t('androidStep2')}</span>
                    </li>
                  </ol>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowModal(false)}
                  className="w-full sm:w-auto text-xs font-semibold cursor-pointer"
                >
                  {t('close')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

