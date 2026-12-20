'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

export interface WizardStepperProps {
  currentStep: number;
  onStepClick?: (step: number) => void;
  maxAccessibleStep?: number;
}

export function WizardStepper({
  currentStep,
  onStepClick,
  maxAccessibleStep = 5,
}: WizardStepperProps) {
  const t = useTranslations('campaigns.wizard.stepper');

  const steps = [
    { step: 1, label: t('step1') },
    { step: 2, label: t('step2') },
    { step: 3, label: t('step3') },
    { step: 4, label: t('step4') },
    { step: 5, label: t('step5') },
  ];

  const activeItem = steps.find((s) => s.step === currentStep) || steps[0];

  return (
    <div className="w-full bg-[var(--cust-surface,#ffffff)] rounded-2xl border border-[var(--cust-border,#e4e4e7)] p-4 sm:p-5 shadow-[var(--cust-shadow-card)] space-y-3 sm:space-y-0">
      <div className="flex items-center justify-between relative">
        {steps.map((item, index) => {
          const isCompleted = item.step < currentStep;
          const isActive = item.step === currentStep;
          const isClickable = item.step <= maxAccessibleStep && onStepClick;

          return (
            <React.Fragment key={item.step}>
              <div
                onClick={() => {
                  if (isClickable) onStepClick(item.step);
                }}
                className={cn(
                  'flex items-center gap-3 z-10 transition-all select-none',
                  isClickable ? 'cursor-pointer group' : 'cursor-default'
                )}
              >
                <div
                  className={cn(
                    'flex h-8.5 w-8.5 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all tabular-nums',
                    isCompleted && 'bg-emerald-50 text-emerald-700 border-2 border-emerald-600',
                    isActive && 'bg-[#18181b] text-[#e2f051] ring-4 ring-[#e2f051]/45',
                    !isCompleted &&
                      !isActive &&
                      'bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-muted,#52525b)] border border-[var(--cust-border,#e4e4e7)]'
                  )}
                >
                  {isCompleted ? <Check className="h-4 w-4 stroke-[2.5]" /> : item.step}
                </div>

                <div className="hidden md:block text-left">
                  <span
                    className={cn(
                      'block text-[10px] font-semibold uppercase tracking-wider',
                      isActive ? 'text-[var(--cust-fg,#18181b)]' : 'text-[var(--cust-muted,#52525b)]'
                    )}
                  >
                    {t('stepPrefix', { step: item.step })}
                  </span>
                  <span
                    className={cn(
                      'text-xs font-semibold block leading-tight',
                      isActive
                        ? 'text-[var(--cust-fg,#18181b)]'
                        : 'text-[var(--cust-muted,#52525b)] group-hover:text-[var(--cust-fg,#18181b)]'
                    )}
                  >
                    {item.label}
                  </span>
                </div>
              </div>

              {index < steps.length - 1 && (
                <div
                  className={cn(
                    'flex-1 h-0.5 mx-1.5 sm:mx-3 transition-colors',
                    item.step < currentStep ? 'bg-emerald-500' : 'bg-[var(--cust-border,#e4e4e7)]'
                  )}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Mobile current step label so 375px view shows clear step context */}
      <div className="md:hidden pt-2 border-t border-[var(--cust-border,#e4e4e7)] flex items-center justify-between text-xs">
        <span className="font-semibold text-[var(--cust-muted,#52525b)]">
          {t('stepPrefix', { step: activeItem.step })}
        </span>
        <span className="font-bold text-[var(--cust-fg,#18181b)]">{activeItem.label}</span>
      </div>
    </div>
  );
}
