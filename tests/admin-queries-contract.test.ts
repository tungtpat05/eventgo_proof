import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PaymentGatewayProvider,
  SubscriptionPlanTier,
  TransactionStatus,
} from '../src/domain/enums';
import { SupabaseTransactionRepository } from '../src/infrastructure/repositories/supabase-transaction-repository';

const EXPECTED_SUMMARY_COLUMNS =
  'id, transaction_code, user_id, plan, amount, currency, provider, status, gateway_transaction_id, notes, paid_at, created_at, updated_at';

function createFakeSupabaseClient(response: {
  data: unknown;
  count?: number | null;
  error: { message: string } | null;
}) {
  const calls = {
    table: '',
    selectColumns: '',
    selectOptions: undefined as Record<string, unknown> | undefined,
    eqCalls: [] as Array<[string, unknown]>,
    rangeArgs: undefined as [number, number] | undefined,
    orderArgs: undefined as [string, Record<string, unknown>] | undefined,
  };

  const query = {
    select(columns: string, options?: Record<string, unknown>) {
      calls.selectColumns = columns;
      calls.selectOptions = options;
      return query;
    },
    eq(column: string, value: unknown) {
      calls.eqCalls.push([column, value]);
      return query;
    },
    range(from: number, to: number) {
      calls.rangeArgs = [from, to];
      return query;
    },
    order(column: string, options: Record<string, unknown>) {
      calls.orderArgs = [column, options];
      return query;
    },
    then<TResult1 = typeof response, TResult2 = never>(
      onfulfilled?: ((value: typeof response) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ) {
      return Promise.resolve(response).then(onfulfilled, onrejected);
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

test('SupabaseTransactionRepository provides slim summary queries without qr_code_url or payment_url', () => {
  const repoPath = path.resolve(
    process.cwd(),
    'src/infrastructure/repositories/supabase-transaction-repository.ts'
  );
  const content = fs.readFileSync(repoPath, 'utf8');
  assert.ok(content.includes('getAllSummaries'), 'Must expose getAllSummaries');
  assert.ok(content.includes('getByUserIdSummaries'), 'Must expose getByUserIdSummaries');

  const allSummaryMatch = content.match(/async getAllSummaries\([\s\S]*?\n  \}/);
  assert.ok(allSummaryMatch, 'getAllSummaries method must exist');
  assert.ok(!allSummaryMatch[0].includes('qr_code_url'), 'getAllSummaries select must omit qr_code_url');
  assert.ok(!allSummaryMatch[0].includes('payment_url'), 'getAllSummaries select must omit payment_url');

  const userSummaryMatch = content.match(/async getByUserIdSummaries\([\s\S]*?\n  \}/);
  assert.ok(userSummaryMatch, 'getByUserIdSummaries method must exist');
  assert.ok(!userSummaryMatch[0].includes('qr_code_url'), 'getByUserIdSummaries select must omit qr_code_url');
  assert.ok(!userSummaryMatch[0].includes('payment_url'), 'getByUserIdSummaries select must omit payment_url');

  const interfaceContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/domain/repositories/transaction-repository.ts'),
    'utf8'
  );
  assert.ok(interfaceContent.includes('getAllSummaries'), 'TransactionRepository must declare getAllSummaries');
  assert.ok(interfaceContent.includes('getByUserIdSummaries'), 'TransactionRepository must declare getByUserIdSummaries');
});

test('SupabaseTransactionRepository.getAllSummaries selects summary columns, applies filters, and maps rows with null payment/qr URLs', async () => {
  const { client, calls } = createFakeSupabaseClient({
    data: [
      {
        id: 'txn-1',
        transaction_code: 'EG-1001',
        user_id: 'user-1',
        plan: SubscriptionPlanTier.PRO,
        amount: '5000',
        currency: 'VND',
        provider: PaymentGatewayProvider.PAYOS_VIETQR,
        status: TransactionStatus.SUCCESS,
        gateway_transaction_id: 'gw-123',
        notes: 'Paid ok',
        paid_at: '2026-12-01T10:00:00.000Z',
        created_at: '2026-12-01T09:55:00.000Z',
        updated_at: '2026-12-01T10:00:00.000Z',
      },
    ],
    count: 42,
    error: null,
  });

  const repo = new SupabaseTransactionRepository();
  (repo as unknown as { getClient: () => Promise<unknown> }).getClient = async () => client;

  const result = await repo.getAllSummaries({
    status: TransactionStatus.SUCCESS,
    plan: SubscriptionPlanTier.PRO,
    limit: 20,
    offset: 10,
  });

  assert.equal(calls.table, 'transactions');
  assert.equal(calls.selectColumns, EXPECTED_SUMMARY_COLUMNS);
  assert.deepEqual(calls.selectOptions, { count: 'exact' });
  assert.deepEqual(calls.eqCalls, [
    ['status', TransactionStatus.SUCCESS],
    ['plan', SubscriptionPlanTier.PRO],
  ]);
  assert.deepEqual(calls.rangeArgs, [10, 29]);
  assert.deepEqual(calls.orderArgs, ['created_at', { ascending: false }]);

  assert.equal(result.total, 42);
  assert.equal(result.transactions.length, 1);
  assert.deepEqual(result.transactions[0], {
    id: 'txn-1',
    transactionCode: 'EG-1001',
    userId: 'user-1',
    plan: SubscriptionPlanTier.PRO,
    amount: 5000,
    currency: 'VND',
    provider: PaymentGatewayProvider.PAYOS_VIETQR,
    status: TransactionStatus.SUCCESS,
    paymentUrl: null,
    qrCodeUrl: null,
    gatewayTransactionId: 'gw-123',
    notes: 'Paid ok',
    paidAt: new Date('2026-12-01T10:00:00.000Z'),
    createdAt: new Date('2026-12-01T09:55:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
  });
});

test('SupabaseTransactionRepository.getByUserIdSummaries selects summary columns and maps null paidAt cleanly', async () => {
  const { client, calls } = createFakeSupabaseClient({
    data: [
      {
        id: 'txn-2',
        transaction_code: 'EG-1002',
        user_id: 'user-99',
        plan: SubscriptionPlanTier.STARTER,
        amount: 2000,
        currency: 'VND',
        provider: PaymentGatewayProvider.PAYOS_VIETQR,
        status: TransactionStatus.PENDING,
        gateway_transaction_id: null,
        notes: null,
        paid_at: null,
        created_at: '2026-12-02T08:00:00.000Z',
        updated_at: '2026-12-02T08:00:00.000Z',
      },
    ],
    error: null,
  });

  const repo = new SupabaseTransactionRepository();
  (repo as unknown as { getClient: () => Promise<unknown> }).getClient = async () => client;

  const transactions = await repo.getByUserIdSummaries('user-99');

  assert.equal(calls.table, 'transactions');
  assert.equal(calls.selectColumns, EXPECTED_SUMMARY_COLUMNS);
  assert.deepEqual(calls.eqCalls, [['user_id', 'user-99']]);
  assert.deepEqual(calls.orderArgs, ['created_at', { ascending: false }]);

  assert.equal(transactions.length, 1);
  assert.equal(transactions[0].paymentUrl, null);
  assert.equal(transactions[0].qrCodeUrl, null);
  assert.equal(transactions[0].paidAt, null);
  assert.equal(transactions[0].amount, 2000);
});

test('SupabaseTransactionRepository summary methods return empty results on query error', async () => {
  const { client } = createFakeSupabaseClient({
    data: null,
    count: null,
    error: { message: 'boom' },
  });

  const repo = new SupabaseTransactionRepository();
  (repo as unknown as { getClient: () => Promise<unknown> }).getClient = async () => client;

  const allRes = await repo.getAllSummaries();
  assert.deepEqual(allRes, { transactions: [], total: 0 });

  const userRes = await repo.getByUserIdSummaries('user-1');
  assert.deepEqual(userRes, []);
});

test('admin-queries module exposes parallel server loaders and admin-actions delegates to them', () => {
  const queriesPath = path.resolve(process.cwd(), 'src/features/admin/queries/admin-queries.ts');
  assert.ok(fs.existsSync(queriesPath), 'admin-queries.ts must exist');
  const qContent = fs.readFileSync(queriesPath, 'utf8');
  assert.ok(qContent.includes('export async function assertSystemAdmin'));
  assert.ok(qContent.includes('fetchAdminOverviewData'));
  assert.ok(qContent.includes('fetchAdminPlanConfigsData'));
  assert.ok(qContent.includes('fetchAdminSubscriptionsData'));
  assert.ok(qContent.includes('fetchAdminTransactionsData'));
  assert.ok(qContent.includes('fetchAdminChecklistTemplatesData'));
  assert.ok(qContent.includes('fetchAdminMembersAndInvitesData'));
  assert.ok(qContent.includes('fetchPaymentGatewayConfigData'));
  assert.ok(qContent.includes('getAllSummaries'), 'admin-queries must use slim transaction summaries');
  assert.ok(!qContent.includes("'use server'"), 'admin-queries.ts is a server query module, not Server Actions');

  const actionsContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/admin/actions/admin-actions.ts'),
    'utf8'
  );
  assert.ok(actionsContent.includes('fetchAdminOverviewData'), 'admin-actions should delegate read logic to admin-queries');
  assert.ok(actionsContent.includes('assertSystemAdmin'), 'admin-actions should import and reuse assertSystemAdmin');
  assert.ok(
    actionsContent.includes('fetchAdminSubscriptionsData') &&
      actionsContent.includes('fetchAdminTransactionsData') &&
      actionsContent.includes('fetchAdminChecklistTemplatesData') &&
      actionsContent.includes('fetchAdminMembersAndInvitesData') &&
      actionsContent.includes('fetchAdminPlanConfigsData') &&
      actionsContent.includes('fetchPaymentGatewayConfigData'),
    'admin-actions should delegate all read actions to admin-queries'
  );
});
