import { TransactionStatus } from '@/domain/enums';
import { BusinessRuleError } from '@/domain/errors';
import { SubscriptionRepository } from '@/domain/repositories/subscription-repository';
import { TransactionRepository } from '@/domain/repositories/transaction-repository';
import { settlePaidTransaction } from '@/application/use-cases/subscriptions/settle-paid-transaction';

export interface VerifiedPayOSWebhookData {
  orderCode: number;
  amount: number;
  code: string;
  desc?: string | null;
}

export interface HandlePayOSWebhookDeps {
  verifyWebhook: (body: unknown) => Promise<VerifiedPayOSWebhookData | null | undefined>;
  txnRepo: Pick<
    TransactionRepository,
    'getByGatewayTransactionId' | 'getByCode' | 'claimPendingTransaction' | 'getById'
  >;
  subRepo: Pick<SubscriptionRepository, 'getByUserId' | 'upsert'>;
  now?: () => Date;
}

export interface PayOSWebhookHttpResult {
  status: number;
  body: Record<string, unknown>;
}

/**
 * Processes verified PayOS webhook payloads and maps transaction state conflicts
 * (e.g. delayed webhook after manual rejection/cancellation) to HTTP 409.
 */
export async function handlePayOSWebhookWithDeps(
  requestBody: unknown,
  deps: HandlePayOSWebhookDeps
): Promise<PayOSWebhookHttpResult> {
  try {
    let verifiedData: VerifiedPayOSWebhookData | null | undefined;
    try {
      verifiedData = await deps.verifyWebhook(requestBody);
    } catch (err: unknown) {
      console.error('PayOS Webhook Signature Verification Failed:', err);
      return { status: 400, body: { error: 'Chữ ký không hợp lệ' } };
    }

    if (!verifiedData) {
      return { status: 400, body: { error: 'Thiếu dữ liệu webhook' } };
    }

    const { orderCode, amount, code, desc } = verifiedData;

    if (code === '00') {
      let matchingTxn = await deps.txnRepo.getByGatewayTransactionId(orderCode.toString());
      if (!matchingTxn) {
        matchingTxn = await deps.txnRepo.getByCode(orderCode.toString());
      }

      if (!matchingTxn) {
        console.warn(`[PayOS Webhook] Không tìm thấy transaction cho orderCode: ${orderCode}`);
        return { status: 404, body: { error: 'Không tìm thấy giao dịch tương ứng' } };
      }

      if (matchingTxn.status === TransactionStatus.SUCCESS) {
        return {
          status: 200,
          body: { success: true, message: 'Giao dịch đã được xử lý thành công trước đó.' },
        };
      }

      if (amount < matchingTxn.amount) {
        console.error(
          `[PayOS Webhook] Số tiền thanh toán không đủ. Yêu cầu: ${matchingTxn.amount}, Thực nhận: ${amount}`
        );
        return {
          status: 400,
          body: { error: `Số tiền thanh toán (${amount}) không đủ cho gói (${matchingTxn.amount})` },
        };
      }

      const settlement = await settlePaidTransaction(
        matchingTxn,
        { txnRepo: deps.txnRepo, subRepo: deps.subRepo, now: deps.now },
        `PayOS Webhook: ${desc || 'Thanh toán thành công'}`
      );

      if (settlement.alreadyProcessed) {
        return {
          status: 200,
          body: { success: true, message: 'Giao dịch đã được xử lý thành công trước đó.' },
        };
      }

      console.log(`[PayOS Webhook] Activated ${matchingTxn.plan} for user ${matchingTxn.userId}`);
    }

    return { status: 200, body: { success: true, message: 'Webhook đã xử lý thành công' } };
  } catch (error: unknown) {
    if (error instanceof BusinessRuleError) {
      return {
        status: 409,
        body: { error: error.message, code: error.code },
      };
    }

    const message = error instanceof Error ? error.message : 'Lỗi xử lý webhook';
    console.error('PayOS Webhook Handler Error:', error);
    return { status: 500, body: { error: message } };
  }
}
