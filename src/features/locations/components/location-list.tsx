'use client';

import React from 'react';
import Link from 'next/link';
import { Location } from '@/domain/entities';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';
import { MapPin, Calendar, Store, ArrowRight } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';

interface LocationListProps {
  locations: Location[];
}

export function LocationList({ locations }: LocationListProps) {
  const t = useTranslations('locations.list');
  const locale = useLocale();

  if (locations.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-10 text-center bg-[var(--cust-surface,#ffffff)] shadow-[var(--cust-shadow-card)]">
        <MapPin className="mx-auto h-8 w-8 text-[var(--cust-muted,#52525b)]/60 mb-2" />
        <p className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">{t('emptyTitle')}</p>
        <p className="text-xs text-[var(--cust-muted,#52525b)] mt-1 mb-4">
          {t('emptyDesc')}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {locations.map((loc) => (
        <div
          key={loc.id}
          className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 shadow-[var(--cust-shadow-card)] hover:border-[var(--cust-fg,#18181b)]/25 transition-colors flex flex-col justify-between"
        >
          <div>
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <span className="inline-flex items-center rounded-full bg-[var(--cust-surface-2,#f1f1f3)] px-2.5 py-0.5 text-xs font-semibold text-[var(--cust-fg,#18181b)]">
                {loc.city}
              </span>
            </div>

            <h3 className="font-bold text-[var(--cust-fg,#18181b)] text-base line-clamp-1">
              {loc.name}
            </h3>
            <p className="text-xs text-[var(--cust-muted,#52525b)] line-clamp-2 mt-1 flex items-start gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{loc.address}</span>
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--cust-border,#e4e4e7)] space-y-2.5 text-xs text-[var(--cust-muted,#52525b)]">
            {loc.deadline && (
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                <span>{t('deadline', { date: formatDate(loc.deadline, locale) })}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs flex items-center gap-1.5 tabular-nums">
                <Store className="h-3.5 w-3.5" />
                {t('boothCount', { count: loc.booths?.length || 0 })}
              </span>

              <Link href={`/campaigns/${loc.campaignId}`}>
                <Button size="sm" variant="outline" className="text-xs h-8 px-3 gap-1">
                  {t('btnViewDetail')}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
