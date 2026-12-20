import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SubmissionStatus } from '../src/domain/enums';
import { enrichBoothsBatch } from '../src/infrastructure/repositories/supabase-booth-repository';

type QueryCall = {
  table: string;
  selectColumns: string;
  inColumn?: string;
  inValues?: string[];
  eqFilters: Array<[string, unknown]>;
};

type FakeResponse = {
  data: unknown;
  error: { message: string } | null;
};

type FakeTableData = {
  booth_supervisor_assignments?: Array<{ booth_id: string; supervisor_member_id: string | null }>;
  booth_approver_assignments?: Array<{ booth_id: string; approver_member_id: string | null }>;
  checklist_items?: Array<{ booth_id: string }>;
  submissions?: Array<{ booth_id: string; status: string }>;
  campaign_members?: Array<{ id: string; profiles: { full_name: string | null } | null }>;
};

function createFakeSupabaseClient(
  data: FakeTableData,
  errorByTable: Partial<Record<keyof FakeTableData, { message: string }>> = {}
) {
  const calls: QueryCall[] = [];

  const client = {
    from(table: keyof FakeTableData) {
      const call: QueryCall = {
        table,
        selectColumns: '',
        eqFilters: [],
      };
      calls.push(call);

      const query = {
        select(columns: string) {
          call.selectColumns = columns;
          return query;
        },
        in(column: string, values: string[]) {
          call.inColumn = column;
          call.inValues = values;
          return query;
        },
        eq(column: string, value: unknown) {
          call.eqFilters.push([column, value]);
          return query;
        },
        then<TResult1 = FakeResponse, TResult2 = never>(
          onfulfilled?: ((value: FakeResponse) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          const tableError = errorByTable[table];
          if (tableError) {
            return Promise.resolve({ data: null, error: tableError }).then(onfulfilled, onrejected);
          }

          const idSet = new Set(call.inValues ?? []);
          let rows: Array<Record<string, unknown>> = (data[table] ?? []) as Array<
            Record<string, unknown>
          >;

          if (call.inColumn) {
            rows = rows.filter((row) => idSet.has(String(row[call.inColumn!])));
          }

          for (const [col, val] of call.eqFilters) {
            rows = rows.filter((row) => row[col] === val);
          }

          return Promise.resolve({ data: rows, error: null }).then(onfulfilled, onrejected);
        },
      };

      return query;
    },
  };

  return {
    client: client as unknown as Parameters<typeof enrichBoothsBatch>[0],
    calls,
  };
}

function makeBoothRow(index: number, overrides?: Partial<{
  id: string;
  location_id: string;
  name: string;
  code: string | null;
  description: string | null;
  deadline: string | null;
  created_at: string;
  updated_at: string;
}>) {
  return {
    id: `booth-${index}`,
    location_id: 'loc-1',
    name: `Booth ${index}`,
    code: `B-${index}`,
    description: `Description ${index}`,
    deadline: null,
    created_at: '2026-12-01T08:00:00.000Z',
    updated_at: '2026-12-02T09:00:00.000Z',
    ...overrides,
  };
}

test('SupabaseBoothRepository uses batch hydration instead of per-booth enrichBooth loops', () => {
  const repoPath = path.resolve(
    process.cwd(),
    'src/infrastructure/repositories/supabase-booth-repository.ts'
  );
  const content = fs.readFileSync(repoPath, 'utf8');

  assert.ok(content.includes('enrichBoothsBatch'), 'Must define enrichBoothsBatch');
  assert.ok(
    !content.includes('rows.map((r) => this.enrichBooth(r))'),
    'Must not call per-booth enrichBooth inside Promise.all(rows.map(...))'
  );
  assert.ok(!content.includes('this.enrichBooth('), 'Must replace all this.enrichBooth calls');
  assert.ok(!content.includes('private async enrichBooth('), 'Must remove old enrichBooth method');

  const findByIdMatch = content.match(/async findById\([\s\S]*?\n  \}/);
  assert.ok(findByIdMatch?.[0].includes('enrichBoothsBatch'), 'findById fallback must use enrichBoothsBatch');

  const findByLocationMatch = content.match(/async findByLocation\([\s\S]*?\n  \}/);
  assert.ok(findByLocationMatch?.[0].includes('enrichBoothsBatch'), 'findByLocation must use enrichBoothsBatch');

  const findByCampaignMatch = content.match(/async findByCampaign\([\s\S]*?\n  \}/);
  assert.ok(findByCampaignMatch?.[0].includes('enrichBoothsBatch'), 'findByCampaign must use enrichBoothsBatch');

  const saveMatch = content.match(/async save\([\s\S]*?\n  \}/);
  assert.ok(saveMatch, 'save method must exist');
  const saveBatchCalls = saveMatch[0].match(/enrichBoothsBatch/g) ?? [];
  assert.equal(saveBatchCalls.length, 2, 'save update and insert branches must both use enrichBoothsBatch');
});

test('enrichBoothsBatch returns empty array without issuing queries when rows is empty', async () => {
  const { client, calls } = createFakeSupabaseClient({});

  const result = await enrichBoothsBatch(client, []);

  assert.deepEqual(result, []);
  assert.equal(calls.length, 0);
});

test('enrichBoothsBatch hydrates partial assignments, deduplicates members in one query, and aggregates counts', async () => {
  const deadlineIso = '2026-12-25T10:00:00.000Z';
  const rows = [
    makeBoothRow(1, { deadline: deadlineIso }),
    makeBoothRow(2, { code: null, description: null }),
    makeBoothRow(3),
    makeBoothRow(4),
  ];

  const { client, calls } = createFakeSupabaseClient({
    booth_supervisor_assignments: [
      { booth_id: 'booth-1', supervisor_member_id: 'mem-sup-1' },
      { booth_id: 'booth-2', supervisor_member_id: 'mem-sup-1' }, // shared member ID
      { booth_id: 'booth-4', supervisor_member_id: null }, // pending invite row
    ],
    booth_approver_assignments: [
      { booth_id: 'booth-1', approver_member_id: 'mem-app-1' },
      { booth_id: 'booth-3', approver_member_id: 'mem-sup-1' }, // reused across roles
      { booth_id: 'booth-4', approver_member_id: null },
    ],
    checklist_items: [
      { booth_id: 'booth-1' },
      { booth_id: 'booth-1' },
      { booth_id: 'booth-1' },
      { booth_id: 'booth-2' },
    ],
    submissions: [
      { booth_id: 'booth-1', status: SubmissionStatus.APPROVED },
      { booth_id: 'booth-1', status: SubmissionStatus.APPROVED },
      { booth_id: 'booth-1', status: SubmissionStatus.SUBMITTED },
      { booth_id: 'booth-2', status: SubmissionStatus.NEEDS_REVISION },
      { booth_id: 'booth-3', status: SubmissionStatus.APPROVED },
    ],
    campaign_members: [
      { id: 'mem-sup-1', profiles: { full_name: 'Alice Nguyen' } },
      { id: 'mem-app-1', profiles: { full_name: 'Bob Tran' } },
    ],
  });

  const booths = await enrichBoothsBatch(client, rows);

  assert.equal(booths.length, 4);
  assert.deepEqual(booths[0], {
    id: 'booth-1',
    locationId: 'loc-1',
    name: 'Booth 1',
    code: 'B-1',
    description: 'Description 1',
    deadline: new Date(deadlineIso),
    supervisorMemberId: 'mem-sup-1',
    supervisorName: 'Alice Nguyen',
    approverMemberId: 'mem-app-1',
    approverName: 'Bob Tran',
    checklistCount: 3,
    completedChecklistCount: 2,
    createdAt: new Date('2026-12-01T08:00:00.000Z'),
    updatedAt: new Date('2026-12-02T09:00:00.000Z'),
  });
  assert.equal(booths[1].code, null);
  assert.equal(booths[1].description, null);
  assert.equal(booths[1].deadline, null);
  assert.equal(booths[1].supervisorMemberId, 'mem-sup-1');
  assert.equal(booths[1].supervisorName, 'Alice Nguyen');
  assert.equal(booths[1].approverMemberId, null);
  assert.equal(booths[1].approverName, null);
  assert.equal(booths[1].checklistCount, 1);
  assert.equal(booths[1].completedChecklistCount, 0);

  assert.equal(booths[2].supervisorMemberId, null);
  assert.equal(booths[2].supervisorName, null);
  assert.equal(booths[2].approverMemberId, 'mem-sup-1');
  assert.equal(booths[2].approverName, 'Alice Nguyen');
  assert.equal(booths[2].checklistCount, 0);
  assert.equal(booths[2].completedChecklistCount, 1);

  assert.equal(booths[3].supervisorMemberId, null);
  assert.equal(booths[3].supervisorName, null);
  assert.equal(booths[3].approverMemberId, null);
  assert.equal(booths[3].approverName, null);
  assert.equal(booths[3].checklistCount, 0);
  assert.equal(booths[3].completedChecklistCount, 0);

  // 4 booth queries + 1 deduplicated campaign_members query
  assert.equal(calls.length, 5);
  const memberCalls = calls.filter((c) => c.table === 'campaign_members');
  assert.equal(memberCalls.length, 1);
  assert.equal(memberCalls[0].selectColumns, 'id, profiles(full_name)');
  assert.deepEqual(new Set(memberCalls[0].inValues), new Set(['mem-sup-1', 'mem-app-1']));
  assert.equal(memberCalls[0].inValues?.length, 2);

  const submissionCall = calls.find((c) => c.table === 'submissions');
  assert.ok(submissionCall);
  assert.deepEqual(submissionCall.eqFilters, [['status', SubmissionStatus.APPROVED]]);
});

test('enrichBoothsBatch skips campaign_members query when no booths have assigned personnel', async () => {
  const { client, calls } = createFakeSupabaseClient({
    booth_supervisor_assignments: [],
    booth_approver_assignments: [],
    checklist_items: [{ booth_id: 'booth-1' }],
    submissions: [],
  });

  const booths = await enrichBoothsBatch(client, [makeBoothRow(1)]);

  assert.equal(booths.length, 1);
  assert.equal(booths[0].supervisorMemberId, null);
  assert.equal(booths[0].supervisorName, null);
  assert.equal(booths[0].approverMemberId, null);
  assert.equal(booths[0].approverName, null);
  assert.equal(booths[0].checklistCount, 1);
  assert.equal(booths[0].completedChecklistCount, 0);
  assert.equal(calls.length, 4);
  assert.equal(calls.filter((c) => c.table === 'campaign_members').length, 0);
});

test('enrichBoothsBatch chunks booth_id and campaign_members queries at max 200 IDs per batch', async () => {
  const rows = Array.from({ length: 450 }, (_, i) => makeBoothRow(i + 1));
  const supAssignments = Array.from({ length: 250 }, (_, i) => ({
    booth_id: `booth-${i + 1}`,
    supervisor_member_id: `mem-${i + 1}`,
  }));
  const members = Array.from({ length: 250 }, (_, i) => ({
    id: `mem-${i + 1}`,
    profiles: { full_name: `Member ${i + 1}` },
  }));

  const { client, calls } = createFakeSupabaseClient({
    booth_supervisor_assignments: supAssignments,
    booth_approver_assignments: [],
    checklist_items: [{ booth_id: 'booth-450' }],
    submissions: [{ booth_id: 'booth-450', status: SubmissionStatus.APPROVED }],
    campaign_members: members,
  });

  const booths = await enrichBoothsBatch(client, rows);

  assert.equal(booths.length, 450);
  assert.equal(booths[0].supervisorName, 'Member 1');
  assert.equal(booths[249].supervisorName, 'Member 250');
  assert.equal(booths[250].supervisorName, null);
  assert.equal(booths[449].checklistCount, 1);
  assert.equal(booths[449].completedChecklistCount, 1);

  for (const table of [
    'booth_supervisor_assignments',
    'booth_approver_assignments',
    'checklist_items',
    'submissions',
  ] as const) {
    const tableCalls = calls.filter((c) => c.table === table);
    assert.deepEqual(
      tableCalls.map((c) => c.inValues?.length),
      [200, 200, 50],
      `${table} must be chunked into [200, 200, 50]`
    );
  }

  const memberCalls = calls.filter((c) => c.table === 'campaign_members');
  assert.deepEqual(
    memberCalls.map((c) => c.inValues?.length),
    [200, 50],
    'campaign_members must be chunked into [200, 50]'
  );
});

test('enrichBoothsBatch propagates errors from every batch query without swallowing failures', async () => {
  const errorCases: Array<{ table: keyof FakeTableData; message: string }> = [
    { table: 'booth_supervisor_assignments', message: 'supervisor query failed' },
    { table: 'booth_approver_assignments', message: 'approver query failed' },
    { table: 'checklist_items', message: 'checklist query failed' },
    { table: 'submissions', message: 'submission query failed' },
    { table: 'campaign_members', message: 'member query failed' },
  ];

  for (const { table, message } of errorCases) {
    const { client } = createFakeSupabaseClient(
      {
        booth_supervisor_assignments: [{ booth_id: 'booth-1', supervisor_member_id: 'mem-1' }],
        booth_approver_assignments: [],
        checklist_items: [],
        submissions: [],
        campaign_members: [{ id: 'mem-1', profiles: { full_name: 'Alice' } }],
      },
      { [table]: { message } }
    );

    await assert.rejects(
      () => enrichBoothsBatch(client, [makeBoothRow(1)]),
      new RegExp(message),
      `Expected error from ${table} to propagate`
    );
  }
});
