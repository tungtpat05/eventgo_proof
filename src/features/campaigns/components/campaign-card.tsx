'use client';

import React from 'react';
import Link from 'next/link';
import { Campaign } from '@/domain/entities';
import { StatusBadge } from '@/components/shared/status-badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';
import { Calendar, Tag, ArrowRight, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { CampaignRole, CampaignStatus } from '@/domain/enums';
import { useTranslations, useLocale } from 'next-intl';
import { getRoleLabel } from '@/lib/i18n/enum-presenters';

interface CampaignCardProps {
  campaign: Campaign;
  locationsCount?: number;
}

export function CampaignCard({ campaign, locationsCount = 0 }: CampaignCardProps) {
  const t = useTranslations('campaigns.card');
  const tRoles = useTranslations('roles');
  const locale = useLocale();

  const isDraft = campaign.status === CampaignStatus.DRAFT;
  const isManager = campaign.currentUserRole === CampaignRole.MANAGER;
  const isSupervisor = campaign.currentUserRole === CampaignRole.SUPERVISOR;
  const isApprover = campaign.currentUserRole === CampaignRole.APPROVER;

  let actionUrl = `/campaigns/${campaign.id}`;
  let actionLabel = t('btnViewDetails');
  let isPrimaryAction = false;

  if (isDraft && isManager) {
    actionUrl = `/campaigns/${campaign.id}/wizard?step=${campaign.wizardStep || 1}`;
    actionLabel = t('btnContinueSetup', { step: campaign.wizardStep || 1 });
    isPrimaryAction = true;
  } else if (isSupervisor) {
    actionUrl = '/campaigns/supervision';
    actionLabel = t('btnOpenSupervision');
  } else if (isApprover) {
    actionUrl = '/campaigns/approvals';
    actionLabel = t('btnApprovalQueue');
  } else if (isManager) {
    actionUrl = `/campaigns/${campaign.id}`;
    actionLabel = t('btnOpenWorkspace');
  }

  return (
    <Card className="hover:border-[var(--cust-fg,#18181b)]/25 transition-colors bg-[var(--cust-surface,#ffffff)] flex flex-col justify-between overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          {campaign.brandName ? (
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--cust-fg,#18181b)] bg-[var(--cust-surface-2,#f1f1f3)] px-2.5 py-0.5 rounded-full">
              <Tag className="h-3 w-3 text-[var(--cust-muted,#52525b)]" />
              <span className="truncate max-w-[160px]">{campaign.brandName}</span>
            </div>
          ) : (
            <div />
          )}
          <StatusBadge status={campaign.status} />
        </div>

        <CardTitle className="text-base font-bold text-[var(--cust-fg,#18181b)] mt-2.5 line-clamp-1">
          {campaign.title}
        </CardTitle>

        {campaign.description && (
          <CardDescription className="line-clamp-2 text-xs text-[var(--cust-muted,#52525b)] mt-1 leading-relaxed">
            {campaign.description}
          </CardDescription>
        )}
      </CardHeader>

      <CardContent className="pb-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <Badge variant="outline" className="text-[11px] font-medium">
            {getRoleLabel(campaign.currentUserRole, tRoles)}
          </Badge>

          {isDraft ? (
            <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
              {t('configStep', { step: campaign.wizardStep || 1 })}
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
              {t('operating')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--cust-muted,#52525b)]">
          <Calendar className="h-3.5 w-3.5 shrink-0" />
          <span>
            {formatDate(campaign.startDate, locale)} — {formatDate(campaign.endDate, locale)}
          </span>
        </div>
      </CardContent>

      <CardFooter className="pt-3 border-t border-[var(--cust-border,#e4e4e7)] flex items-center justify-between gap-2 bg-[var(--cust-surface-2,#f1f1f3)]/45">
        <span className="text-xs text-[var(--cust-muted,#52525b)] truncate">
          {locationsCount > 0 ? t('locationsCount', { count: locationsCount }) : campaign.companyName || t('noLocations')}
        </span>

        <Link href={actionUrl} className="shrink-0">
          <Button
            size="sm"
            variant={isPrimaryAction ? 'default' : 'outline'}
            className="text-xs h-8 gap-1.5"
          >
            {isPrimaryAction && <Sparkles className="h-3.5 w-3.5" />}
            <span>{actionLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </CardFooter>
    </Card>
  );
}
