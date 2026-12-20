'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MarketingMobileNavProps {
  featuresLabel: string;
  pricingLabel: string;
  faqLabel: string;
  loginLabel: string;
  startFreeLabel: string;
  openMenuLabel: string;
  closeMenuLabel: string;
}

export function MarketingMobileNav({
  featuresLabel,
  pricingLabel,
  faqLabel,
  loginLabel,
  startFreeLabel,
  openMenuLabel,
  closeMenuLabel,
}: MarketingMobileNavProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? closeMenuLabel : openMenuLabel}
        aria-expanded={open}
        className="inline-flex size-9 items-center justify-center rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-surface-hover,#f8f8fa)] cursor-pointer"
      >
        {open ? <X className="size-4" /> : <Menu className="size-4" />}
      </button>

      {open && (
        <div className="absolute inset-x-0 top-16 z-40 border-b border-[var(--cust-border-strong,#e4e4e7)] bg-white px-4 py-3 shadow-[var(--cust-shadow-popover)]">
          <nav className="flex flex-col gap-1">
            <a
              href="#features"
              onClick={() => setOpen(false)}
              className="flex h-10 items-center rounded-xl px-3 text-sm font-medium text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-item-hover,#f1f1f3)]"
            >
              {featuresLabel}
            </a>
            <a
              href="#pricing"
              onClick={() => setOpen(false)}
              className="flex h-10 items-center rounded-xl px-3 text-sm font-medium text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-item-hover,#f1f1f3)]"
            >
              {pricingLabel}
            </a>
            <a
              href="#faq"
              onClick={() => setOpen(false)}
              className="flex h-10 items-center rounded-xl px-3 text-sm font-medium text-[var(--cust-fg,#18181b)] hover:bg-[var(--cust-item-hover,#f1f1f3)]"
            >
              {faqLabel}
            </a>
            <div className="my-1.5 border-t border-[var(--cust-border,#f0f0f3)]" />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link href="/login" onClick={() => setOpen(false)} className="w-full">
                <Button variant="outline" size="sm" className="w-full h-10">
                  {loginLabel}
                </Button>
              </Link>
              <Link href="/login" onClick={() => setOpen(false)} className="w-full">
                <Button variant="brand" size="sm" className="w-full h-10">
                  {startFreeLabel}
                </Button>
              </Link>
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
