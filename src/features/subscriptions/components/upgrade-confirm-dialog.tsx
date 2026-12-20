'use client';

import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Sparkles, ArrowRight, Loader2 } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';

interface UpgradeConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  planName: string;
  price: number;
  onConfirm: () => void;
  isPending?: boolean;
}

export function UpgradeConfirmDialog({
  isOpen,
  onClose,
  planName,
  price,
  onConfirm,
  isPending = false,
}: UpgradeConfirmDialogProps) {
  const t = useTranslations('billing.upgradeDialog');
  const locale = useLocale();

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[var(--cust-fg,#18181b)] flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            {t('title')}
          </DialogTitle>
          <DialogDescription className="text-xs text-[var(--cust-muted,#52525b)]">
            {t('subtitle', { plan: planName })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 py-3 text-xs sm:text-sm text-[var(--cust-muted,#52525b)]">
          <div className="bg-[var(--cust-surface-2,#f1f1f3)] border border-[var(--cust-border,#e4e4e7)] rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-[var(--cust-fg,#18181b)]">
              <span>{t('newPlan')}</span>
              <span>{planName}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>{t('priceLabel')}</span>
              <span className="font-bold text-[var(--cust-fg,#18181b)] tabular-nums">
                {t('priceValue', { price: price.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN') })}
              </span>
            </div>
          </div>

          <p className="text-xs text-[var(--cust-muted,#52525b)] leading-relaxed">
            {t('explanation', { plan: planName })}
          </p>
        </div>

        <DialogFooter className="flex sm:justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {t('btnCancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onConfirm}
            disabled={isPending}
            className="gap-1.5"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowRight className="h-3.5 w-3.5" />
            )}
            {t('btnProceed')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
