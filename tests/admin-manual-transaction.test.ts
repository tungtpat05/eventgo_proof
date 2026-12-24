import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  PaymentGatewayProvider,
  SubscriptionPlanTier,
  SubscriptionStatus,
  TransactionStatus,
} from '../src/domain/enums';
import type { Subscription, Transaction, UserProfile } from '../src/domain/entities';
import { BusinessRuleError, NotFoundError, ValidationError } from '../src/domain/errors';
import { SupabaseTransactionRepository } from '../src/infrastructure/repositories/supabase-transaction-repository';
import { settlePaidTransaction } from '../src/application/use-cases/subscriptions/settle-paid-transaction';
import {
  reviewManualTransactionWithDeps,
  type ManualTransactionDecision,
} from '../src/features/admin/lib/manual-transaction-review';
import { checkSubscriptionPaymentStatusWithDeps } from '../src/features/subscriptions/lib/check-payment-status';
import { handlePayOSWebhookWithDeps } from '../src/features/subscriptions/lib/handle-payos-webhook';

const DAY_MS = 24 * 60 * 60 * 1000;

function makeTransaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'txn-1',
    transactionCode: 'TXN_PRO_123456',
    userId: 'user-1',
    plan: SubscriptionPlanTier.PRO,
    amount: 299000,
    currency: 'VND',
    provider: PaymentGatewayProvider.PAYOS_VIETQR,
    status: TransactionStatus.PENDING,
    paymentUrl: null,
    qrCodeUrl: null,
    gatewayTransactionId: '123456',
    notes: null,
    paidAt: null,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    ...overrides,
  };
}

function makeAdmin(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'admin-1',
    email: 'admin@eventgo.vn',
    fullName: 'System Admin',
    avatarUrl: null,
    isSystemAdmin: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

describe('settlePaidTransaction use case', () => {
  test('short-circuits idempotently when transaction is already SUCCESS', async () => {
    let claimCalled = false;
    let upsertCalled = false;

    const result = await settlePaidTransaction(
      makeTransaction({ status: TransactionStatus.SUCCESS }),
      {
        txnRepo: {
          async claimPendingTransaction() {
            claimCalled = true;
            return null;
          },
          async getById() {
            return null;
          },
        },
        subRepo: {
          async getByUserId() {
            return null;
          },
          async upsert() {
            upsertCalled = true;
            throw new Error('should not upsert');
          },
        },
      },
      'Webhook note'
    );

    assert.deepEqual(result, { alreadyProcessed: true });
    assert.equal(claimCalled, false);
    assert.equal(upsertCalled, false);
  });

  test('returns alreadyProcessed=true when concurrent claim misses and latest row is SUCCESS', async () => {
    let upsertCalled = false;
    const txn = makeTransaction({ status: TransactionStatus.PENDING });

    const result = await settlePaidTransaction(
      txn,
      {
        txnRepo: {
          async claimPendingTransaction() {
            return null;
          },
          async getById() {
            return makeTransaction({ status: TransactionStatus.SUCCESS });
          },
        },
        subRepo: {
          async getByUserId() {
            return null;
          },
          async upsert() {
            upsertCalled = true;
            throw new Error('should not upsert');
          },
        },
      },
      'Concurrent note'
    );

    assert.deepEqual(result, { alreadyProcessed: true });
    assert.equal(upsertCalled, false);
  });

  test('throws ERR_TRANSACTION_NOT_PENDING when concurrent claim misses and latest row is FAILED or CANCELLED', async () => {
    for (const latestStatus of [TransactionStatus.FAILED, TransactionStatus.CANCELLED]) {
      let upsertCalled = false;
      const txn = makeTransaction({ status: TransactionStatus.PENDING });

      await assert.rejects(
        () =>
          settlePaidTransaction(
            txn,
            {
              txnRepo: {
                async claimPendingTransaction() {
                  return null;
                },
                async getById() {
                  return makeTransaction({ status: latestStatus });
                },
              },
              subRepo: {
                async getByUserId() {
                  return null;
                },
                async upsert() {
                  upsertCalled = true;
                  throw new Error('should not upsert');
                },
              },
            },
            'Concurrent reject note'
          ),
        (err: unknown) => {
          assert.ok(err instanceof BusinessRuleError);
          assert.equal(err.code, 'ERR_TRANSACTION_NOT_PENDING');
          return true;
        }
      );

      assert.equal(upsertCalled, false);
    }
  });

  test('extends active same-tier subscription cumulatively by 30 days', async () => {
    const fixedNow = new Date('2026-12-10T00:00:00.000Z');
    const existingExpiry = new Date('2026-12-25T00:00:00.000Z');
    const expectedExpiry = new Date(existingExpiry.getTime() + 30 * DAY_MS);

    let claimedArgs: unknown[] = [];
    let upsertedPayload: unknown = null;

    const txn = makeTransaction({ plan: SubscriptionPlanTier.PRO });

    const result = await settlePaidTransaction(
      txn,
      {
        now: () => fixedNow,
        txnRepo: {
          async claimPendingTransaction(id, status, extra) {
            claimedArgs = [id, status, extra];
            return makeTransaction({ ...txn, status, paidAt: extra?.paidAt ?? null, notes: extra?.notes ?? null });
          },
          async getById() {
            return txn;
          },
        },
        subRepo: {
          async getByUserId(): Promise<Subscription> {
            return {
              id: 'sub-1',
              userId: txn.userId,
              plan: SubscriptionPlanTier.PRO,
              status: SubscriptionStatus.ACTIVE,
              startedAt: new Date('2026-11-25T00:00:00.000Z'),
              expiresAt: existingExpiry,
              createdAt: new Date('2026-11-25T00:00:00.000Z'),
              updatedAt: new Date('2026-11-25T00:00:00.000Z'),
            };
          },
          async upsert(params) {
            upsertedPayload = params;
            return {
              id: 'sub-1',
              userId: params.userId,
              plan: params.plan,
              status: params.status,
              startedAt: fixedNow,
              expiresAt: params.expiresAt ?? null,
              createdAt: fixedNow,
              updatedAt: fixedNow,
            };
          },
        },
      },
      'Same-tier renewal'
    );

    assert.equal(result.alreadyProcessed, false);
    assert.equal(result.newExpiresAt?.getTime(), expectedExpiry.getTime());
    assert.equal(claimedArgs[0], txn.id);
    assert.equal(claimedArgs[1], TransactionStatus.SUCCESS);
    assert.deepEqual(upsertedPayload, {
      userId: txn.userId,
      plan: SubscriptionPlanTier.PRO,
      status: SubscriptionStatus.ACTIVE,
      expiresAt: expectedExpiry,
    });
  });

  test('starts fresh 30-day period on upgrade, expired subscription, or null subscription', async () => {
    const fixedNow = new Date('2026-12-10T00:00:00.000Z');
    const expectedExpiry = new Date(fixedNow.getTime() + 30 * DAY_MS);

    const existingCases: Array<Subscription | null> = [
      null,
      {
        id: 'sub-expired',
        userId: 'user-1',
        plan: SubscriptionPlanTier.PRO,
        status: SubscriptionStatus.EXPIRED,
        startedAt: new Date('2026-10-01T00:00:00.000Z'),
        expiresAt: new Date('2026-11-01T00:00:00.000Z'),
        createdAt: new Date('2026-10-01T00:00:00.000Z'),
        updatedAt: new Date('2026-11-01T00:00:00.000Z'),
      },
      {
        id: 'sub-upgrade',
        userId: 'user-1',
        plan: SubscriptionPlanTier.STARTER,
        status: SubscriptionStatus.ACTIVE,
        startedAt: new Date('2026-12-01T00:00:00.000Z'),
        expiresAt: new Date('2026-12-30T00:00:00.000Z'),
        createdAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    ];

    for (const currentSub of existingCases) {
      let upsertedPayload: unknown = null;
      const txn = makeTransaction({ plan: SubscriptionPlanTier.PRO });

      const result = await settlePaidTransaction(
        txn,
        {
          now: () => fixedNow,
          txnRepo: {
            async claimPendingTransaction() {
              return makeTransaction({ status: TransactionStatus.SUCCESS });
            },
            async getById() {
              return txn;
            },
          },
          subRepo: {
            async getByUserId() {
              return currentSub;
            },
            async upsert(params) {
              upsertedPayload = params;
              return {
                id: 'sub-new',
                userId: params.userId,
                plan: params.plan,
                status: params.status,
                startedAt: fixedNow,
                expiresAt: params.expiresAt ?? null,
                createdAt: fixedNow,
                updatedAt: fixedNow,
              };
            },
          },
        },
        'Fresh period'
      );

      assert.equal(result.alreadyProcessed, false);
      assert.equal(result.newExpiresAt?.getTime(), expectedExpiry.getTime());
      assert.deepEqual(upsertedPayload, {
        userId: txn.userId,
        plan: SubscriptionPlanTier.PRO,
        status: SubscriptionStatus.ACTIVE,
        expiresAt: expectedExpiry,
      });
    }
  });
});

describe('reviewManualTransactionWithDeps', () => {
  test('rejects non-admin callers before reading or mutating transactions', async () => {
    let getByIdCalled = false;

    await assert.rejects(
      () =>
        reviewManualTransactionWithDeps(
          { transactionId: 'txn-1', decision: 'APPROVE' },
          {
            async assertAdmin() {
              throw new Error('Yêu cầu quyền Quản trị viên hệ thống (403 Forbidden).');
            },
            txnRepo: {
              async getById() {
                getByIdCalled = true;
                return null;
              },
              async claimPendingTransaction() {
                return null;
              },
            },
            subRepo: {
              async getByUserId() {
                return null;
              },
              async upsert() {
                throw new Error('should not upsert');
              },
            },
          }
        ),
      /403 Forbidden/
    );

    assert.equal(getByIdCalled, false);
  });

  test('rejects when transaction does not exist', async () => {
    await assert.rejects(
      () =>
        reviewManualTransactionWithDeps(
          { transactionId: 'missing-id', decision: 'APPROVE' },
          {
            async assertAdmin() {
              return makeAdmin();
            },
            txnRepo: {
              async getById() {
                return null;
              },
              async claimPendingTransaction() {
                return null;
              },
            },
            subRepo: {
              async getByUserId() {
                return null;
              },
              async upsert() {
                throw new Error('should not upsert');
              },
            },
          }
        ),
      (err: unknown) => err instanceof NotFoundError
    );
  });

  test('rejects non-PENDING transactions on both APPROVE and REJECT', async () => {
    for (const status of [
      TransactionStatus.SUCCESS,
      TransactionStatus.FAILED,
      TransactionStatus.CANCELLED,
      TransactionStatus.REFUNDED,
    ]) {
      for (const decision of ['APPROVE', 'REJECT'] as const) {
        await assert.rejects(
          () =>
            reviewManualTransactionWithDeps(
              {
                transactionId: 'txn-1',
                decision,
                notes: decision === 'REJECT' ? 'Invalid transfer receipt' : undefined,
              },
              {
                async assertAdmin() {
                  return makeAdmin();
                },
                txnRepo: {
                  async getById() {
                    return makeTransaction({ status });
                  },
                  async claimPendingTransaction() {
                    throw new Error('should not claim non-pending txn');
                  },
                },
                subRepo: {
                  async getByUserId() {
                    return null;
                  },
                  async upsert() {
                    throw new Error('should not upsert');
                  },
                },
              }
            ),
          (err: unknown) => {
            assert.ok(err instanceof BusinessRuleError);
            assert.equal(err.code, 'ERR_TRANSACTION_NOT_PENDING');
            return true;
          }
        );
      }
    }
  });

  test('requires non-empty rejection reason on REJECT', async () => {
    for (const blankNote of [undefined, '', '   ']) {
      await assert.rejects(
        () =>
          reviewManualTransactionWithDeps(
            { transactionId: 'txn-1', decision: 'REJECT', notes: blankNote },
            {
              async assertAdmin() {
                return makeAdmin();
              },
              txnRepo: {
                async getById() {
                  return makeTransaction({ status: TransactionStatus.PENDING });
                },
                async claimPendingTransaction() {
                  throw new Error('should not claim without reason');
                },
              },
              subRepo: {
                async getByUserId() {
                  return null;
                },
                async upsert() {
                  throw new Error('should not upsert');
                },
              },
            }
          ),
        (err: unknown) => err instanceof ValidationError
      );
    }
  });

  test('marks PENDING transaction as FAILED with audit note on REJECT without activating subscription', async () => {
    const txn = makeTransaction({ status: TransactionStatus.PENDING });
    const claimCalls: Array<{ id: string; status: TransactionStatus; notes?: string }> = [];
    let upsertCalled = false;

    const res = await reviewManualTransactionWithDeps(
      { transactionId: txn.id, decision: 'REJECT', notes: 'Không thấy tiền về tài khoản' },
      {
        async assertAdmin() {
          return makeAdmin({ email: 'ops@eventgo.vn' });
        },
        txnRepo: {
          async getById() {
            return txn;
          },
          async claimPendingTransaction(id, status, extra) {
            claimCalls.push({ id, status, notes: extra?.notes });
            return makeTransaction({ ...txn, status, notes: extra?.notes ?? null });
          },
        },
        subRepo: {
          async getByUserId() {
            return null;
          },
          async upsert() {
            upsertCalled = true;
            throw new Error('should not upsert on reject');
          },
        },
      }
    );

    assert.equal(res.transactionId, txn.id);
    assert.equal(res.status, TransactionStatus.FAILED);
    assert.equal(upsertCalled, false);
    assert.equal(claimCalls.length, 1);
    assert.equal(claimCalls[0].id, txn.id);
    assert.equal(claimCalls[0].status, TransactionStatus.FAILED);
    assert.ok(claimCalls[0].notes?.includes('ops@eventgo.vn'));
    assert.ok(claimCalls[0].notes?.includes('Không thấy tiền về tài khoản'));
  });

  test('settles PENDING transaction and activates subscription on APPROVE', async () => {
    const fixedNow = new Date('2026-12-10T00:00:00.000Z');
    const expectedExpiry = new Date(fixedNow.getTime() + 30 * DAY_MS);
    const txn = makeTransaction({ status: TransactionStatus.PENDING, plan: SubscriptionPlanTier.STARTER });

    let claimedNotes: string | undefined;
    let upsertedPlan: SubscriptionPlanTier | undefined;

    const res = await reviewManualTransactionWithDeps(
      { transactionId: txn.id, decision: 'APPROVE', notes: 'Đã đối soát sao kê MB' },
      {
        now: () => fixedNow,
        async assertAdmin() {
          return makeAdmin({ email: 'finance@eventgo.vn' });
        },
        txnRepo: {
          async getById() {
            return txn;
          },
          async claimPendingTransaction(id, status, extra) {
            assert.equal(id, txn.id);
            assert.equal(status, TransactionStatus.SUCCESS);
            claimedNotes = extra?.notes;
            return makeTransaction({ ...txn, status: TransactionStatus.SUCCESS, paidAt: fixedNow, notes: extra?.notes ?? null });
          },
        },
        subRepo: {
          async getByUserId() {
            return null;
          },
          async upsert(params) {
            upsertedPlan = params.plan;
            return {
              id: 'sub-1',
              userId: params.userId,
              plan: params.plan,
              status: params.status,
              startedAt: fixedNow,
              expiresAt: params.expiresAt ?? null,
              createdAt: fixedNow,
              updatedAt: fixedNow,
            };
          },
        },
      }
    );

    assert.equal(res.transactionId, txn.id);
    assert.equal(res.status, TransactionStatus.SUCCESS);
    assert.equal(res.newExpiresAt?.getTime(), expectedExpiry.getTime());
    assert.equal(upsertedPlan, SubscriptionPlanTier.STARTER);
    assert.ok(claimedNotes?.includes('finance@eventgo.vn'));
    assert.ok(claimedNotes?.includes('Đã đối soát sao kê MB'));
  });

  test('rejects invalid decision payload with ValidationError before reading transaction', async () => {
    let getByIdCalled = false;

    await assert.rejects(
      () =>
        reviewManualTransactionWithDeps(
          {
            transactionId: 'txn-1',
            decision: 'INVALID' as unknown as ManualTransactionDecision,
          },
          {
            async assertAdmin() {
              return makeAdmin();
            },
            txnRepo: {
              async getById() {
                getByIdCalled = true;
                return null;
              },
              async claimPendingTransaction() {
                return null;
              },
            },
            subRepo: {
              async getByUserId() {
                return null;
              },
              async upsert() {
                throw new Error('should not upsert');
              },
            },
          }
        ),
      (err: unknown) => err instanceof ValidationError
    );

    assert.equal(getByIdCalled, false);
  });
});

describe('checkSubscriptionPaymentStatusWithDeps', () => {
  test('returns NOT_FOUND when transaction does not exist without calling PayOS', async () => {
    let payosCalled = false;

    const result = await checkSubscriptionPaymentStatusWithDeps(
      { orderCode: 999999, transactionCode: 'TXN_MISSING' },
      {
        currentUserId: 'user-1',
        txnRepo: {
          async getByCode() {
            return null;
          },
          async claimPendingTransaction() {
            throw new Error('should not claim');
          },
          async getById() {
            return null;
          },
        },
        subRepo: {
          async getByUserId() {
            return null;
          },
          async upsert() {
            throw new Error('should not upsert');
          },
        },
        async getPayOSInfo() {
          payosCalled = true;
          return { status: 'PAID', amount: 299000, orderCode: 999999 };
        },
      }
    );

    assert.equal(payosCalled, false);
    assert.equal(result.isPaid, false);
    assert.equal(result.status, 'NOT_FOUND');
  });

  test('propagates repository errors from getByCode instead of returning NOT_FOUND', async () => {
    let payosCalled = false;

    await assert.rejects(
      () =>
        checkSubscriptionPaymentStatusWithDeps(
          { orderCode: 111111, transactionCode: 'TXN_DB_ERR' },
          {
            currentUserId: 'user-1',
            txnRepo: {
              async getByCode() {
                throw new Error('Database connection timed out');
              },
              async claimPendingTransaction() {
                throw new Error('should not claim');
              },
              async getById() {
                return null;
              },
            },
            subRepo: {
              async getByUserId() {
                return null;
              },
              async upsert() {
                throw new Error('should not upsert');
              },
            },
            async getPayOSInfo() {
              payosCalled = true;
              return { status: 'PAID', amount: 299000, orderCode: 111111 };
            },
          }
        ),
      /Database connection timed out/
    );

    assert.equal(payosCalled, false);
  });

  test('rejects cross-order replay when client orderCode does not match txn.gatewayTransactionId', async () => {
    let payosCalled = false;
    let claimCalled = false;
    let upsertCalled = false;

    const pendingTxn = makeTransaction({
      userId: 'user-1',
      status: TransactionStatus.PENDING,
      gatewayTransactionId: '111111',
      transactionCode: 'TXN_PRO_111111',
      amount: 299000,
    });

    await assert.rejects(
      () =>
        checkSubscriptionPaymentStatusWithDeps(
          { orderCode: 222222, transactionCode: 'TXN_PRO_111111' },
          {
            currentUserId: 'user-1',
            txnRepo: {
              async getByCode() {
                return pendingTxn;
              },
              async claimPendingTransaction() {
                claimCalled = true;
                return null;
              },
              async getById() {
                return pendingTxn;
              },
            },
            subRepo: {
              async getByUserId() {
                return null;
              },
              async upsert() {
                upsertCalled = true;
                throw new Error('should not upsert');
              },
            },
            async getPayOSInfo() {
              payosCalled = true;
              return { status: 'PAID', amount: 299000, orderCode: 222222 };
            },
          }
        ),
      (err: unknown) => {
        assert.ok(err instanceof BusinessRuleError);
        assert.equal(err.code, 'ERR_ORDER_CODE_MISMATCH');
        return true;
      }
    );

    assert.equal(payosCalled, false);
    assert.equal(claimCalled, false);
    assert.equal(upsertCalled, false);
  });

  test('rejects when PayOS response orderCode mismatches txn.gatewayTransactionId', async () => {
    let claimCalled = false;
    let upsertCalled = false;

    const pendingTxn = makeTransaction({
      userId: 'user-1',
      status: TransactionStatus.PENDING,
      gatewayTransactionId: '111111',
      transactionCode: 'TXN_PRO_111111',
      amount: 299000,
    });

    await assert.rejects(
      () =>
        checkSubscriptionPaymentStatusWithDeps(
          { orderCode: 111111, transactionCode: 'TXN_PRO_111111' },
          {
            currentUserId: 'user-1',
            txnRepo: {
              async getByCode() {
                return pendingTxn;
              },
              async claimPendingTransaction() {
                claimCalled = true;
                return null;
              },
              async getById() {
                return pendingTxn;
              },
            },
            subRepo: {
              async getByUserId() {
                return null;
              },
              async upsert() {
                upsertCalled = true;
                throw new Error('should not upsert');
              },
            },
            async getPayOSInfo(queriedOrderCode) {
              assert.equal(queriedOrderCode, 111111);
              return { status: 'PAID', amount: 299000, orderCode: 999999 };
            },
          }
        ),
      (err: unknown) => {
        assert.ok(err instanceof BusinessRuleError);
        assert.equal(err.code, 'ERR_ORDER_CODE_MISMATCH');
        return true;
      }
    );

    assert.equal(claimCalled, false);
    assert.equal(upsertCalled, false);
  });

  test('settles matching PAID transaction using txn.gatewayTransactionId', async () => {
    const fixedNow = new Date('2026-12-10T00:00:00.000Z');
    const pendingTxn = makeTransaction({
      userId: 'user-1',
      status: TransactionStatus.PENDING,
      gatewayTransactionId: '111111',
      transactionCode: 'TXN_PRO_111111',
      amount: 299000,
      plan: SubscriptionPlanTier.PRO,
    });

    let queriedCode: number | undefined;
    let upserted = false;

    const result = await checkSubscriptionPaymentStatusWithDeps(
      { orderCode: 111111, transactionCode: 'TXN_PRO_111111' },
      {
        currentUserId: 'user-1',
        now: () => fixedNow,
        txnRepo: {
          async getByCode() {
            return pendingTxn;
          },
          async claimPendingTransaction(id, status, extra) {
            return makeTransaction({
              ...pendingTxn,
              id,
              status,
              paidAt: extra?.paidAt ?? null,
              notes: extra?.notes ?? null,
            });
          },
          async getById() {
            return pendingTxn;
          },
        },
        subRepo: {
          async getByUserId() {
            return null;
          },
          async upsert(params) {
            upserted = true;
            return {
              id: 'sub-1',
              userId: params.userId,
              plan: params.plan,
              status: params.status,
              startedAt: fixedNow,
              expiresAt: params.expiresAt ?? null,
              createdAt: fixedNow,
              updatedAt: fixedNow,
            };
          },
        },
        async getPayOSInfo(code) {
          queriedCode = code;
          return { status: 'PAID', amount: 299000, orderCode: 111111 };
        },
      }
    );

    assert.equal(queriedCode, 111111);
    assert.equal(upserted, true);
    assert.equal(result.isPaid, true);
    assert.equal(result.status, 'PAID');
    assert.equal(result.settledNow, true);
  });
});

describe('handlePayOSWebhookWithDeps conflict handling', () => {
  test('returns HTTP 409 when delayed webhook hits a non-pending (FAILED/CANCELLED) transaction', async () => {
    const txn = makeTransaction({
      status: TransactionStatus.PENDING,
      gatewayTransactionId: '123456',
      amount: 299000,
    });

    const response = await handlePayOSWebhookWithDeps(
      { code: '00', data: { orderCode: 123456, amount: 299000 } },
      {
        async verifyWebhook() {
          return {
            orderCode: 123456,
            amount: 299000,
            code: '00',
            desc: 'Thanh toán thành công',
          };
        },
        txnRepo: {
          async getByGatewayTransactionId() {
            return txn;
          },
          async getByCode() {
            return null;
          },
          async claimPendingTransaction() {
            return null;
          },
          async getById() {
            return makeTransaction({ ...txn, status: TransactionStatus.FAILED });
          },
        },
        subRepo: {
          async getByUserId() {
            return null;
          },
          async upsert() {
            throw new Error('should not upsert');
          },
        },
      }
    );

    assert.equal(response.status, 409);
    assert.equal(typeof response.body.error, 'string');
  });
});

describe('SupabaseTransactionRepository.claimPendingTransaction', () => {
  function createUpdateMockClient(response: { data: unknown; error: { message: string } | null }) {
    const calls = {
      table: '',
      updatePayload: undefined as Record<string, unknown> | undefined,
      eqCalls: [] as Array<[string, unknown]>,
      selectColumns: '',
      maybeSingleCalled: false,
    };

    const query = {
      update(payload: Record<string, unknown>) {
        calls.updatePayload = payload;
        return query;
      },
      eq(col: string, val: unknown) {
        calls.eqCalls.push([col, val]);
        return query;
      },
      select(cols: string) {
        calls.selectColumns = cols;
        return query;
      },
      async maybeSingle() {
        calls.maybeSingleCalled = true;
        return response;
      },
    };

    const client = {
      from(table: string) {
        calls.table = table;
        return query;
      },
    };

    return { client, calls };
  }

  test('executes conditional update matching id and PENDING status and maps claimed row', async () => {
    const paidAt = new Date('2026-12-10T12:00:00.000Z');
    const { client, calls } = createUpdateMockClient({
      data: {
        id: 'txn-1',
        transaction_code: 'TXN_PRO_1',
        user_id: 'user-1',
        plan: SubscriptionPlanTier.PRO,
        amount: 299000,
        currency: 'VND',
        provider: PaymentGatewayProvider.PAYOS_VIETQR,
        status: TransactionStatus.SUCCESS,
        payment_url: null,
        qr_code_url: null,
        gateway_transaction_id: '123',
        notes: 'Approved',
        paid_at: paidAt.toISOString(),
        created_at: '2026-12-10T11:00:00.000Z',
        updated_at: paidAt.toISOString(),
      },
      error: null,
    });

    const repo = new SupabaseTransactionRepository();
    (repo as unknown as { getClient: () => Promise<unknown> }).getClient = async () => client;

    const claimed = await repo.claimPendingTransaction('txn-1', TransactionStatus.SUCCESS, {
      paidAt,
      notes: 'Approved',
    });

    assert.equal(calls.table, 'transactions');
    assert.equal(calls.selectColumns, '*');
    assert.equal(calls.maybeSingleCalled, true);
    assert.deepEqual(calls.eqCalls, [
      ['id', 'txn-1'],
      ['status', TransactionStatus.PENDING],
    ]);
    assert.equal(calls.updatePayload?.status, TransactionStatus.SUCCESS);
    assert.equal(calls.updatePayload?.paid_at, paidAt.toISOString());
    assert.equal(calls.updatePayload?.notes, 'Approved');
    assert.ok(claimed);
    assert.equal(claimed.status, TransactionStatus.SUCCESS);
    assert.equal(claimed.notes, 'Approved');
  });

  test('returns null when no PENDING row matched (race miss)', async () => {
    const { client, calls } = createUpdateMockClient({
      data: null,
      error: null,
    });

    const repo = new SupabaseTransactionRepository();
    (repo as unknown as { getClient: () => Promise<unknown> }).getClient = async () => client;

    const claimed = await repo.claimPendingTransaction('txn-1', TransactionStatus.FAILED, {
      notes: 'Rejected',
    });

    assert.equal(calls.maybeSingleCalled, true);
    assert.equal(claimed, null);
  });

  test('throws on database error', async () => {
    const { client } = createUpdateMockClient({
      data: null,
      error: { message: 'DB failure' },
    });

    const repo = new SupabaseTransactionRepository();
    (repo as unknown as { getClient: () => Promise<unknown> }).getClient = async () => client;

    await assert.rejects(
      () => repo.claimPendingTransaction('txn-1', TransactionStatus.SUCCESS),
      /DB failure/
    );
  });
});
