'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { assignPersonnelAction } from '../actions/location-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectMenu } from '@/components/ui/select-menu';
import { UserCheck, Loader2, CheckCircle2 } from 'lucide-react';
import { CampaignMember } from '@/domain/entities';

export interface AssignmentPanelProps {
  locationId: string;
  supervisors?: CampaignMember[];
  approvers?: CampaignMember[];
  currentSupervisorMemberId?: string | null;
  currentApproverMemberId?: string | null;
  currentDeadline?: string | null;
}

export function AssignmentPanel({
  locationId,
  supervisors = [],
  approvers = [],
  currentSupervisorMemberId,
  currentApproverMemberId,
  currentDeadline,
}: AssignmentPanelProps) {
  const tCamp = useTranslations('campaigns');
  const tRoles = useTranslations('roles');

  const [supervisorMemberId, setSupervisorMemberId] = useState(currentSupervisorMemberId || '');
  const [approverMemberId, setApproverMemberId] = useState(currentApproverMemberId || '');
  const [deadline, setDeadline] = useState(currentDeadline || '');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage(null);

    const res = await assignPersonnelAction(
      locationId,
      supervisorMemberId || null,
      approverMemberId || null,
      deadline || null
    );
    setIsLoading(false);

    if (res.success) {
      setMessage({ text: tCamp('assignment.success') });
    } else {
      setMessage({ text: res.error || tCamp('assignment.error'), isError: true });
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface,#ffffff)] p-5 space-y-4 shadow-[var(--cust-shadow-card)]"
    >
      <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--cust-border,#e4e4e7)]">
        <UserCheck className="h-4.5 w-4.5 text-[var(--cust-fg,#18181b)]" />
        <h3 className="font-bold text-[var(--cust-fg,#18181b)] text-sm">
          {tCamp('assignment.title')}
        </h3>
      </div>

      {message && (
        <div
          className={`rounded-xl p-3 text-xs flex items-center gap-2 border ${
            message.isError
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          {!message.isError && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
          {tRoles('roles.SUPERVISOR')}
        </label>
        <SelectMenu
          value={supervisorMemberId}
          onValueChange={setSupervisorMemberId}
          options={[
            { value: '', label: tCamp('assignment.unassigned') },
            ...supervisors.map((member) => ({
              value: member.id,
              label: `${member.fullName} (${member.email})`,
            })),
          ]}
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
          {tRoles('roles.APPROVER')}
        </label>
        <SelectMenu
          value={approverMemberId}
          onValueChange={setApproverMemberId}
          options={[
            { value: '', label: tCamp('assignment.unassigned') },
            ...approvers.map((member) => ({
              value: member.id,
              label: `${member.fullName} (${member.email})`,
            })),
          ]}
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
          {tCamp('assignment.deadlineField')}
        </label>
        <Input
          type="datetime-local"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
        />
      </div>

      <Button type="submit" size="sm" className="w-full h-10" disabled={isLoading}>
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            {tCamp('assignment.saving')}
          </>
        ) : (
          tCamp('assignment.save')
        )}
      </Button>
    </form>
  );
}
