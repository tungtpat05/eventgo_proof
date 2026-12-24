import { UserProfile } from '@/domain/entities';
import { TransactionStatus } from '@/domain/enums';
import { BusinessRuleError, NotFoundError, ValidationError } from '@/domain/errors';
import { SubscriptionRepository } from '@/domain/repositories/subscription-repository';
import { TransactionRepository } from '@/domain/repositories/transaction-repository';
import { settlePaidTransaction } from '@/application/use-cases/subscriptions/settle-paid-transaction';

export type ManualTransactionDecision = 'APPROVE' | 'REJECT';

export interface ManualTransactionReviewDeps {
  assertAdmin: () => Promise<UserProfile>;
  txnRepo: Pick<TransactionRepository, 'getById' | 'claimPendingTransaction'>;
  subRepo: Pick<SubscriptionRepository, 'getByUserId' | 'upsert'>;
  now?: () => Date;
}

export interface ManualTransactionReviewResult {
  transactionId: string;
  status: TransactionStatus;
  alreadyProcessed?: boolean;
  newExpiresAt?: Date;
}

/**
 * Pure injectable handler for admin manual approval or rejection of PENDING transactions.
 */
export async function reviewManualTransactionWithDeps(
  params: {
    transactionId: string;
    decision: ManualTransactionDecision;
    notes?: string;
  },
  deps: ManualTransactionReviewDeps
): Promise<ManualTransactionReviewResult> {
  const admin = await deps.assertAdmin();

  const trimmedId = params.transactionId.trim();
  if (!trimmedId) {
    throw new ValidationError('Mã giao dịch không hợp lệ.');
  }

  if (params.decision !== 'APPROVE' && params.decision !== 'REJECT') {
    throw new ValidationError('Quyết định xử lý giao dịch không hợp lệ.');
  }

  const trimmedNotes = params.notes?.trim() ?? '';
  if (params.decision === 'REJECT' && !trimmedNotes) {
    throw new ValidationError('Vui lòng nhập lý do từ chối giao dịch.');
  }

  const txn = await deps.txnRepo.getById(trimmedId);
  if (!txn) {
    throw new NotFoundError('Giao dịch', trimmedId);
  }

  if (txn.status !== TransactionStatus.PENDING) {
    throw new BusinessRuleError(
      'Giao dịch không còn ở trạng thái chờ xử lý.',
      'ERR_TRANSACTION_NOT_PENDING'
    );
  }

  const actorLabel = admin.email || admin.id;

  if (params.decision === 'REJECT') {
    const rejectNote = `Admin từ chối (${actorLabel}): ${trimmedNotes}`;
    const claimed = await deps.txnRepo.claimPendingTransaction(
      txn.id,
      TransactionStatus.FAILED,
      { notes: rejectNote }
    );
    if (!claimed) {
      throw new BusinessRuleError(
        'Giao dịch không còn ở trạng thái chờ xử lý.',
        'ERR_TRANSACTION_NOT_PENDING'
      );
    }

    return {
      transactionId: txn.id,
      status: TransactionStatus.FAILED,
    };
  }

  if (params.decision === 'APPROVE') {
    const approveNote = trimmedNotes
      ? `Admin duyệt thủ công (${actorLabel}): ${trimmedNotes}`
      : `Admin duyệt thủ công (${actorLabel})`;

    const settlement = await settlePaidTransaction(
      txn,
      {
        txnRepo: deps.txnRepo,
        subRepo: deps.subRepo,
        now: deps.now,
      },
      approveNote
    );

    return {
      transactionId: txn.id,
      status: TransactionStatus.SUCCESS,
      alreadyProcessed: settlement.alreadyProcessed,
      newExpiresAt: settlement.newExpiresAt,
    };
  }

  throw new ValidationError('Quyết định xử lý giao dịch không hợp lệ.');
}
