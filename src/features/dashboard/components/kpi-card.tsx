import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface KpiCardProps {
  title: string;
  value: number | string;
  description?: string;
  icon: LucideIcon;
  colorVariant?: 'blue' | 'emerald' | 'amber' | 'purple' | 'red';
}

export function KpiCard({
  title,
  value,
  description,
  icon: Icon,
  colorVariant = 'blue',
}: KpiCardProps) {
  const colorMap = {
    blue: 'bg-[var(--cust-surface-2,#f1f1f3)] text-[var(--cust-fg,#18181b)] border-[var(--cust-border,#e4e4e7)]',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    purple: 'bg-[var(--cust-brand-tile,#e2f051)]/40 text-[var(--cust-fg,#18181b)] border-[#d3e140]',
    red: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <Card className="transition-colors hover:border-[var(--cust-fg,#18181b)]/20">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-medium text-[var(--cust-muted,#52525b)]">
          {title}
        </CardTitle>
        <div className={cn('flex h-8 w-8 items-center justify-center rounded-xl border', colorMap[colorVariant])}>
          <Icon className="h-4 w-4" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold tracking-tight text-[var(--cust-fg,#18181b)] tabular-nums">
          {value}
        </div>
        {description && (
          <p className="text-xs text-[var(--cust-muted,#52525b)] mt-1">{description}</p>
        )}
      </CardContent>
    </Card>
  );
}
