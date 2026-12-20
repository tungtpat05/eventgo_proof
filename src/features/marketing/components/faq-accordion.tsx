'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface FaqItemData {
  q: string;
  a: string;
}

export function FaqAccordion({ items }: { items: FaqItemData[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="divide-y divide-[var(--cust-border,#f0f0f3)] rounded-2xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white shadow-[var(--cust-shadow-card)]">
      {items.map((faq, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={idx}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? null : idx)}
              className="group flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[var(--cust-fg,#18181b)] outline-hidden"
            >
              <span className="text-pretty group-hover:opacity-80 transition-opacity">{faq.q}</span>
              <ChevronDown
                className={cn(
                  'size-4 shrink-0 text-[var(--cust-muted,#52525b)] transition-transform duration-200',
                  isOpen && 'rotate-180 text-[var(--cust-fg,#18181b)]'
                )}
                aria-hidden="true"
              />
            </button>
            {isOpen && (
              <div className="px-5 pb-4 text-pretty text-sm/6 text-[var(--cust-muted,#52525b)]">
                {faq.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
