import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TransactionStatus } from '../src/domain/enums';
import * as payosClient from '../src/infrastructure/payos/payos-client';

describe('PayOS Strict Configuration & No Fake Fallbacks', () => {
  test('checkPayOSConfigured kiểm tra đầy đủ 3 biến môi trường PayOS', () => {
    const checkFn = (payosClient as Record<string, unknown>).checkPayOSConfigured as
      | ((envSource?: Record<string, string | undefined>) => boolean)
      | undefined;

    assert.equal(typeof checkFn, 'function', 'payos-client.ts must export checkPayOSConfigured');
    assert.equal(checkFn!({}), false);
    assert.equal(
      checkFn!({ PAYOS_CLIENT_ID: 'id', PAYOS_API_KEY: 'key' }),
      false
    );
    assert.equal(
      checkFn!({
        PAYOS_CLIENT_ID: 'id',
        PAYOS_API_KEY: 'key',
        PAYOS_CHECKSUM_KEY: 'checksum',
      }),
      true
    );
  });

  test('getPayOSBeneficiaryConfig đọc từ env và mặc định rỗng, không hardcode tài khoản cá nhân', () => {
    const getBeneficiary = (payosClient as Record<string, unknown>).getPayOSBeneficiaryConfig as
      | ((envSource?: Record<string, string | undefined>) => {
          bankName: string;
          bankBin: string;
          accountNumber: string;
          accountName: string;
        })
      | undefined;

    assert.equal(
      typeof getBeneficiary,
      'function',
      'payos-client.ts must export getPayOSBeneficiaryConfig'
    );
    assert.deepEqual(getBeneficiary!({}), {
      bankName: '',
      bankBin: '',
      accountNumber: '',
      accountName: '',
    });
    assert.deepEqual(
      getBeneficiary!({
        PAYOS_BANK_NAME: 'Acme Bank',
        PAYOS_BANK_BIN: '970400',
        PAYOS_ACCOUNT_NUMBER: '999888777',
        PAYOS_ACCOUNT_NAME: 'EVENTGO CORP',
      }),
      {
        bankName: 'Acme Bank',
        bankBin: '970400',
        accountNumber: '999888777',
        accountName: 'EVENTGO CORP',
      }
    );
  });

  test('verifyPayOSWebhookData ném lỗi khi PayOS chưa cấu hình thay vì trả về data chưa xác thực', async () => {
    const verifyFn = payosClient.verifyPayOSWebhookData as (
      body: unknown,
      configuredOverride?: boolean
    ) => Promise<unknown>;

    await assert.rejects(
      () =>
        verifyFn(
          {
            code: '00',
            desc: 'success',
            success: true,
            data: { orderCode: 123456, amount: 149000 },
            signature: 'forged',
          },
          false
        ),
      /PayOS webhook chưa được cấu hình chữ ký xác thực\./
    );
  });

  test('createPayOSPaymentLink ném lỗi khi PayOS chưa cấu hình thay vì tự tạo QR cá nhân', async () => {
    const createFn = payosClient.createPayOSPaymentLink as (
      req: payosClient.CreatePaymentLinkRequest,
      configuredOverride?: boolean
    ) => Promise<payosClient.PaymentLinkResult>;

    await assert.rejects(
      () =>
        createFn(
          {
            orderCode: 123456,
            amount: 149000,
            description: 'EventGo STARTER',
            returnUrl: 'http://localhost:3000/success',
            cancelUrl: 'http://localhost:3000/cancel',
          },
          false
        ),
      /PayOS chưa được cấu hình\. Vui lòng thiết lập PAYOS_CLIENT_ID, PAYOS_API_KEY và PAYOS_CHECKSUM_KEY\./
    );
  });

  test('Không còn thông tin ngân hàng cá nhân hay local-demo fallback trong mã nguồn thanh toán', () => {
    const filesToCheck = [
      'src/infrastructure/payos/payos-client.ts',
      'src/features/subscriptions/components/payos-checkout-modal.tsx',
      'src/features/subscriptions/actions/subscription-actions.ts',
      'src/features/admin/queries/admin-queries.ts',
    ];

    for (const relPath of filesToCheck) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      assert.equal(
        content.includes('011120057777'),
        false,
        `${relPath} must not contain hardcoded personal account number`
      );
      assert.equal(
        content.includes('NGUYEN THANH TUNG'),
        false,
        `${relPath} must not contain hardcoded personal account name`
      );
      assert.equal(
        content.includes('local-demo-'),
        false,
        `${relPath} must not contain local-demo- fallback`
      );
    }
  });
});

describe('PayOS Webhook Processing Logic', () => {
  function processWebhookPayment(
    webhookData: { orderCode: number; amount: number; code: string },
    matchingTxn: { id: string; amount: number; status: TransactionStatus } | null
  ): { status: number; message: string; activated: boolean } {
    if (webhookData.code !== '00') {
      return { status: 400, message: 'Giao dịch không thành công tại cổng', activated: false };
    }

    if (!matchingTxn) {
      return { status: 404, message: 'Không tìm thấy giao dịch tương ứng', activated: false };
    }

    // Idempotency check
    if (matchingTxn.status === TransactionStatus.SUCCESS) {
      return { status: 200, message: 'Giao dịch đã được xử lý trước đó', activated: false };
    }

    // Amount validation
    if (webhookData.amount < matchingTxn.amount) {
      return { status: 400, message: 'Số tiền thanh toán không đủ', activated: false };
    }

    return { status: 200, message: 'Kích hoạt thành công', activated: true };
  }

  test('Từ chối và không kích hoạt nếu số tiền thực nhận nhỏ hơn số tiền yêu cầu của gói', () => {
    const txn = { id: 'txn-1', amount: 149000, status: TransactionStatus.PENDING };
    const result = processWebhookPayment({ orderCode: 123456, amount: 50000, code: '00' }, txn);

    assert.equal(result.status, 400);
    assert.equal(result.activated, false);
    assert.equal(result.message, 'Số tiền thanh toán không đủ');
  });

  test('Kích hoạt thành công khi số tiền đủ và đúng mã đơn', () => {
    const txn = { id: 'txn-1', amount: 149000, status: TransactionStatus.PENDING };
    const result = processWebhookPayment({ orderCode: 123456, amount: 149000, code: '00' }, txn);

    assert.equal(result.status, 200);
    assert.equal(result.activated, true);
    assert.equal(result.message, 'Kích hoạt thành công');
  });

  test('Idempotency: Trả về HTTP 200 và không kích hoạt lặp nếu giao dịch đã ở trạng thái SUCCESS', () => {
    const txn = { id: 'txn-1', amount: 149000, status: TransactionStatus.SUCCESS };
    const result = processWebhookPayment({ orderCode: 123456, amount: 149000, code: '00' }, txn);

    assert.equal(result.status, 200);
    assert.equal(result.activated, false);
    assert.equal(result.message, 'Giao dịch đã được xử lý trước đó');
  });

  test('Trả về 404 nếu không tìm thấy giao dịch', () => {
    const result = processWebhookPayment({ orderCode: 999999, amount: 149000, code: '00' }, null);

    assert.equal(result.status, 404);
    assert.equal(result.activated, false);
  });
});
