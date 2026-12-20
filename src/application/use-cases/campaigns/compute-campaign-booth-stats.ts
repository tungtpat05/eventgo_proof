import { Booth } from '@/domain/entities';
import { SubmissionStatus } from '@/domain/enums';

export interface CampaignBoothStats {
  totalBooths: number;
  submittedCount: number;
  approvedCount: number;
  pendingReviewsCount: number;
  missingStaffCount: number;
}

type BoothStaffingFields = Pick<
  Booth,
  'supervisorMemberId' | 'isSupervisorPending' | 'approverMemberId' | 'isApproverPending'
>;

export function computeCampaignBoothStats(
  allBooths: BoothStaffingFields[],
  submissionStatuses: Array<{ status: SubmissionStatus }>,
  isManager: boolean
): CampaignBoothStats {
  const missingStaffCount = isManager
    ? allBooths.filter(
        (b) =>
          !(b.supervisorMemberId || b.isSupervisorPending) ||
          !(b.approverMemberId || b.isApproverPending)
      ).length
    : 0;

  let approvedCount = 0;
  let pendingReviewsCount = 0;

  for (const row of submissionStatuses) {
    if (row.status === SubmissionStatus.APPROVED) {
      approvedCount++;
    } else if (row.status === SubmissionStatus.SUBMITTED) {
      pendingReviewsCount++;
    }
  }

  return {
    totalBooths: allBooths.length,
    submittedCount: submissionStatuses.length,
    approvedCount,
    pendingReviewsCount,
    missingStaffCount,
  };
}
