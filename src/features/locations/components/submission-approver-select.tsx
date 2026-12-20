'use client';

import { useState, useTransition } from 'react';
import { CampaignMember } from '@/domain/entities';
import { assignSubmissionApproverAction } from '../actions/location-actions';
import { SelectMenu } from '@/components/ui/select-menu';

interface SubmissionApproverSelectProps {
  campaignId: string;
  submissionId: string;
  currentApproverMemberId: string;
  approvers: CampaignMember[];
}

export function SubmissionApproverSelect({
  campaignId,
  submissionId,
  currentApproverMemberId,
  approvers,
}: SubmissionApproverSelectProps) {
  const [value, setValue] = useState(currentApproverMemberId);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-1 min-w-[160px]">
      <SelectMenu
        size="sm"
        value={value}
        disabled={pending}
        onValueChange={(nextValue) => {
          setValue(nextValue);
          setError(null);
          startTransition(async () => {
            const result = await assignSubmissionApproverAction(campaignId, submissionId, nextValue);
            if (result.error) {
              setValue(currentApproverMemberId);
              setError(result.error);
            }
          });
        }}
        options={approvers.map((member) => ({
          value: member.id,
          label: member.fullName,
        }))}
      />
      {error && <p className="text-[11px] text-rose-700">{error}</p>}
    </div>
  );
}
