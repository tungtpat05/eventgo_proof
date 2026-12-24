import { PLAN_CONFIGS } from '@/domain/entities';
import { TransactionStatus } from '@/domain/enums';
import { AuthorizationError, BusinessRuleError } from '@/domain/errors';
import { SubscriptionRepository } from '@/domain/repositories/subscription-repository';
import { TransactionRepository } from '@/domain/repositories/transaction-repository';
import { settlePaidTransaction } from '@/application/use-cases/subscriptions/settle-paid-transaction';

export interface PayOSLinkInfo {
  status: string;
  amount?: number;
  orderCode?: number | string;
}

export interface CheckPaymentStatusDeps {
  currentUserId: string;
  txnRepo: Pick<TransactionRepository, 'getByCode' | 'claimPendingTransaction' | 'getById'>;
  subRepo: Pick<SubscriptionRepository, 'getByUserId' | 'upsert'>;
  getPayOSInfo: (orderCode: number) => Promise<PayOSLinkInfo | null>;
  now?: () => Date;
}

export interface CheckPaymentStatusResult {
  isPaid: boolean;
  status: string;
  message?: string;
  settledNow?: boolean;
}

/**
 * Verifies a pending subscription transaction against PayOS using strict orderCode binding
 * before atomically settling the transaction and activating/extending the subscription.
 */
export async function checkSubscriptionPaymentStatusWithDeps(
  params: {
    orderCode: number;
    transactionCode: string;
  },
  deps: CheckPaymentStatusDeps
): Promise<CheckPaymentStatusResult> {
  // 1. Require existing transaction owned by currentUserId before querying PayOS
  const txn = await deps.txnRepo.getByCode(params.transactionCode).catch(() => null);
  if (!txn) {
    return {
      isPaid: false,
      status: 'NOT_FOUND',
      message: 'Không tìm thấy giao dịch.',
    };
  }

  if (txn.userId !== deps.currentUserId) {
    throw new AuthorizationError('Bạn không có quyền kiểm tra trạng thái giao dịch này.');
  }

  if (txn.status === TransactionStatus.SUCCESS) {
    return {
      isPaid: true,
      status: 'PAID',
      message: 'Giao dịch đã hoàn tất và kích hoạt thành công!',
      settledNow: false,
    };
  }

  // 2. Bind client-supplied orderCode strictly to txn.gatewayTransactionId
  const expectedGatewayId = txn.gatewayTransactionId?.trim();
  if (!expectedGatewayId || String(params.orderCode) !== expectedGatewayId) {
    throw new BusinessRuleError(
      'Mã đơn thanh toán không khớp với giao dịch.',
      'ERR_ORDER_CODE_MISMATCH'
    );
  }

  const expectedOrderCode = Number(expectedGatewayId);
  if (!Number.isFinite(expectedOrderCode) || expectedOrderCode <= 0) {
    throw new BusinessRuleError(
      'Mã đơn thanh toán không hợp lệ.',
      'ERR_INVALID_ORDER_CODE'
    );
  }

  if (txn.status !== TransactionStatus.PENDING) {
    return {
      isPaid: false,
      status: txn.status,
    };
  }

  // 3. Query PayOS using the server-bound gatewayTransactionId
  const payosInfo = await deps.getPayOSInfo(expectedOrderCode);
  if (!payosInfo) {
    return { isPaid: false, status: 'PENDING' };
  }

  if (payosInfo.status === 'PAID') {
    if (payosInfo.orderCode !== undefined && String(payosInfo.orderCode) !== expectedGatewayId) {
      throw new BusinessRuleError(
        'Mã đơn phản hồi từ cổng thanh toán không khớp với giao dịch.',
        'ERR_ORDER_CODE_MISMATCH'
      );
    }

    if ((payosInfo.amount ?? 0) < txn.amount) {
      throw new BusinessRuleError(
        `Số tiền thanh toán (${payosInfo.amount ?? 0}) không đủ cho gói (${txn.amount}).`,
        'ERR_INSUFFICIENT_PAYMENT'
      );
    }

    const settlement = await settlePaidTransaction(
      txn,
      { txnRepo: deps.txnRepo, subRepo: deps.subRepo, now: deps.now },
      'PayOS VietQR: Thanh toán thành công (Đối soát tự động)'
    );

    return {
      isPaid: true,
      status: 'PAID',
      settledNow: !settlement.alreadyProcessed,
      message:
        settlement.alreadyProcessed || !settlement.newExpiresAt
          ? 'Giao dịch đã hoàn tất và kích hoạt thành công!'
          : `Đã kích hoạt thành công ${PLAN_CONFIGS[txn.plan].name} đến ${settlement.newExpiresAt.toLocaleDateString('vi-VN')}!`,
    };
  }

  if (payosInfo.status === 'CANCELLED' || payosInfo.status === 'EXPIRED') {
    return { isPaid: false, status: payosInfo.status };
  }

  return { isPaid: false, status: 'PENDING' };
}
