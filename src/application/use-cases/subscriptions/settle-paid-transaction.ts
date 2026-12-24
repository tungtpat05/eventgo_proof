import { Transaction } from '@/domain/entities';
import { SubscriptionStatus, TransactionStatus } from '@/domain/enums';
import { BusinessRuleError } from '@/domain/errors';
import { SubscriptionRepository } from '@/domain/repositories/subscription-repository';
import { TransactionRepository } from '@/domain/repositories/transaction-repository';

const SUBSCRIPTION_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

export interface SettlePaidTransactionDeps {
  txnRepo: Pick<TransactionRepository, 'claimPendingTransaction' | 'getById'>;
  subRepo: Pick<SubscriptionRepository, 'getByUserId' | 'upsert'>;
  now?: () => Date;
}

export interface SettlePaidTransactionResult {
  alreadyProcessed: boolean;
  newExpiresAt?: Date;
}

/**
 * Atomically settles a PENDING transaction to SUCCESS and activates or extends
 * the user's subscription for 30 days. Safe under concurrent webhook/polling/admin calls.
 */
export async function settlePaidTransaction(
  txn: Transaction,
  deps: SettlePaidTransactionDeps,
  notes: string
): Promise<SettlePaidTransactionResult> {
  if (txn.status === TransactionStatus.SUCCESS) {
    return { alreadyProcessed: true };
  }

  const now = (deps.now ?? (() => new Date()))();
  const nowMs = now.getTime();

  const claimed = await deps.txnRepo.claimPendingTransaction(txn.id, TransactionStatus.SUCCESS, {
    paidAt: now,
    notes,
  });

  if (!claimed) {
    const latest = await deps.txnRepo.getById(txn.id);
    if (latest?.status === TransactionStatus.SUCCESS) {
      return { alreadyProcessed: true };
    }
    throw new BusinessRuleError(
      'Giao dịch không còn ở trạng thái chờ xử lý.',
      'ERR_TRANSACTION_NOT_PENDING'
    );
  }

  const currentSub = await deps.subRepo.getByUserId(txn.userId);
  const newExpiresAt =
    currentSub &&
    currentSub.plan === txn.plan &&
    currentSub.expiresAt &&
    currentSub.expiresAt.getTime() > nowMs
      ? new Date(currentSub.expiresAt.getTime() + SUBSCRIPTION_PERIOD_MS)
      : new Date(nowMs + SUBSCRIPTION_PERIOD_MS);

  await deps.subRepo.upsert({
    userId: txn.userId,
    plan: txn.plan,
    status: SubscriptionStatus.ACTIVE,
    expiresAt: newExpiresAt,
  });

  return { alreadyProcessed: false, newExpiresAt };
}
