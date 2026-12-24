import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { ValidationError } from '../src/domain/errors';
import {
  ExcelImportService,
  MAX_IMPORT_ROWS,
  type ParsedLocationRow,
} from '../src/infrastructure/excel/excel-import-service';
import { bulkImportLocationsUseCase } from '../src/application/use-cases/locations/bulk-import-locations';
import {
  bulkInsertBooths,
  fetchBoothRowsByLocationIds,
  type BoothRow,
} from '../src/infrastructure/repositories/supabase-booth-repository';
import {
  confirmImportWithDeps,
  parseExcelFileWithDeps,
} from '../src/features/locations/lib/import-action-handlers';
import { serializeValidImportRows } from '../src/features/locations/lib/import-preview-utils';
import type { Booth, Location } from '../src/domain/entities';
import type { LocationWriteInput } from '../src/domain/repositories/location-repository';
import type { BoothWriteInput } from '../src/domain/repositories/booth-repository';

function buildWorkbookBuffer(rows: Array<Record<string, unknown>>, sheetName = 'Locations'): ArrayBuffer {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  const out = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  if (out instanceof ArrayBuffer) return out;
  const copy = new Uint8Array(out.byteLength);
  copy.set(out);
  return copy.buffer;
}

function buildWorkbookFile(rows: Array<Record<string, unknown>>, fileName = 'locations.xlsx'): File {
  const buffer = buildWorkbookBuffer(rows);
  return new File([buffer], fileName, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function makeFormDataWithFile(file: File | null): FormData {
  const formData = new FormData();
  if (file) {
    formData.set('file', file);
  }
  return formData;
}

function createFakeBoothSupabaseClient(options?: {
  existingRows?: BoothRow[];
  failOnInsert?: string;
  failOnSelect?: string;
}) {
  const insertBatches: Array<Array<Record<string, unknown>>> = [];
  const selectInBatches: string[][] = [];
  const nowIso = '2026-01-01T00:00:00.000Z';
  let seq = 0;

  const client = {
    from(table: string) {
      assert.equal(table, 'booths');
      return {
        insert(payload: Array<Record<string, unknown>>) {
          insertBatches.push(payload);
          return {
            async select() {
              if (options?.failOnInsert) {
                return { data: null, error: { message: options.failOnInsert } };
              }
              const inserted: BoothRow[] = payload.map((row) => {
                seq += 1;
                return {
                  id: `booth-inserted-${seq}`,
                  location_id: String(row.location_id),
                  name: String(row.name),
                  code: row.code ? String(row.code) : null,
                  description: row.description ? String(row.description) : null,
                  deadline: row.deadline ? String(row.deadline) : null,
                  created_at: nowIso,
                  updated_at: nowIso,
                };
              });
              return { data: inserted, error: null };
            },
          };
        },
        select() {
          let filterValues: string[] = [];
          const query = {
            in(column: string, values: string[]) {
              assert.equal(column, 'location_id');
              filterValues = values;
              selectInBatches.push(values);
              return query;
            },
            async order() {
              if (options?.failOnSelect) {
                return { data: null, error: { message: options.failOnSelect } };
              }
              const idSet = new Set(filterValues);
              const matched = (options?.existingRows ?? []).filter((row) => idSet.has(row.location_id));
              return { data: matched, error: null };
            },
          };
          return query;
        },
      };
    },
  };

  return {
    client: client as unknown as Parameters<typeof bulkInsertBooths>[0],
    insertBatches,
    selectInBatches,
  };
}

test('parseLocations preserves all 25 rows, separates location and booth names, and parses dates', () => {
  const excelSerial = (Date.UTC(2026, 5, 15) - Date.UTC(1899, 11, 30)) / 86_400_000;
  const rows: Array<Record<string, unknown>> = [];

  for (let i = 1; i <= 25; i++) {
    let deadline: unknown = '';
    if (i === 1) deadline = '2026-06-01';
    else if (i === 2) deadline = excelSerial;
    else if (i === 3) deadline = '20/06/2026';
    else if (i === 4) deadline = '2026-06-25T14:30:00Z';

    rows.push({
      'Tên địa điểm': `Địa điểm ${Math.ceil(i / 2)}`,
      'Địa chỉ': `${i * 10} Đường Lê Lợi`,
      'Thành phố': i % 2 === 0 ? 'Hà Nội' : 'TP.HCM',
      'Tên gian hàng': i % 5 === 0 ? '' : `Gian hàng ${i}`,
      'Hạn chót': deadline,
    });
  }

  const buffer = buildWorkbookBuffer(rows);
  const result = ExcelImportService.parseLocations(buffer);

  assert.equal(result.errors.length, 0);
  assert.equal(result.validRows.length, 25);

  assert.equal(result.validRows[0].name, 'Địa điểm 1');
  assert.equal(result.validRows[0].boothName, 'Gian hàng 1');
  assert.equal(result.validRows[0].deadline, '2026-06-01');

  assert.equal(result.validRows[1].boothName, 'Gian hàng 2');
  assert.equal(result.validRows[1].deadline, '2026-06-15');

  assert.equal(result.validRows[2].deadline, '2026-06-20');
  assert.equal(result.validRows[3].deadline, '2026-06-25');

  assert.equal(result.validRows[4].boothName, undefined);
  assert.equal(result.validRows[4].deadline, null);

  assert.equal(result.validRows[24].name, 'Địa điểm 13');
});

test('parseLocations does not alias booth headers to location name and rejects bad dates', () => {
  const boothOnlyBuffer = buildWorkbookBuffer([
    { 'Booth Name': 'Booth Only', Address: '123 Main St', City: 'HCMC' },
    { 'Tên gian hàng': 'Gian hàng A', 'Địa chỉ': '456 Main St', 'Thành phố': 'Hanoi' },
  ]);
  const boothOnlyResult = ExcelImportService.parseLocations(boothOnlyBuffer);
  assert.equal(boothOnlyResult.validRows.length, 0);
  assert.equal(boothOnlyResult.errors.length, 2);

  const badDatesBuffer = buildWorkbookBuffer([
    { 'Location Name': 'Valid Loc', Address: '100 Main St', City: 'HCMC', 'Booth Name': 'B1', Deadline: '2026-02-30' },
    { 'Location Name': 'Valid Loc 2', Address: '101 Main St', City: 'HCMC', Deadline: '31/04/2026' },
    { 'Location Name': 'Valid Loc 3', Address: '102 Main St', City: 'HCMC', Deadline: 'not-a-date' },
    { 'Location Name': 'Valid Loc 4', Address: '104 Main St', City: 'HCMC', Deadline: -5 },
    { 'Location Name': 'Good Loc', Address: '103 Main St', City: 'HCMC', 'Booth Name': 'B2', Deadline: '2026-07-04' },
  ]);
  const badDatesResult = ExcelImportService.parseLocations(badDatesBuffer);
  assert.equal(badDatesResult.validRows.length, 1);
  assert.equal(badDatesResult.errors.length, 4);
  assert.deepEqual(
    badDatesResult.errors.map((e) => e.row),
    [2, 3, 4, 5]
  );
  assert.ok(badDatesResult.errors.every((e) => e.code === 'INVALID_DEADLINE'));

  assert.equal(badDatesResult.validRows[0].name, 'Good Loc');
  assert.equal(badDatesResult.validRows[0].boothName, 'B2');
  assert.equal(badDatesResult.validRows[0].deadline, '2026-07-04');
});

test('localized sample template headers round-trip cleanly in both vi and en', () => {
  for (const locale of ['vi', 'en'] as const) {
    const dict = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), `messages/${locale}/locations.json`), 'utf8')
    ) as { import: Record<string, string> };
    const imp = dict.import;
    const sampleBuffer = buildWorkbookBuffer(
      [
        {
          [imp.thName]: imp.sampleLocName,
          [imp.thAddress]: imp.sampleAddress,
          [imp.thCity]: imp.sampleCity,
          [imp.thBooth]: imp.sampleBooth1,
          [imp.thDeadline]: imp.sampleDeadline1,
        },
        {
          [imp.thName]: imp.sampleLocName,
          [imp.thAddress]: imp.sampleAddress,
          [imp.thCity]: imp.sampleCity,
          [imp.thBooth]: imp.sampleBooth2,
          [imp.thDeadline]: imp.sampleDeadline2,
        },
      ],
      imp.templateSheetName
    );
    const parsed = ExcelImportService.parseLocations(sampleBuffer);
    assert.equal(parsed.errors.length, 0, `Template parse failed for ${locale}`);
    assert.equal(parsed.validRows.length, 2, `Expected 2 sample rows for ${locale}`);
    assert.equal(parsed.validRows[0].boothName, imp.sampleBooth1);
    assert.equal(parsed.validRows[1].boothName, imp.sampleBooth2);
    assert.equal(parsed.validRows[0].deadline, imp.sampleDeadline1);
    assert.equal(parsed.validRows[1].deadline, imp.sampleDeadline2);
  }
});

test('bulkImportLocationsUseCase merges locations, skips duplicate booths, batch-saves booths, and validates deadline types', async () => {
  const now = new Date('2026-01-01T00:00:00.000Z');
  const existingLocations: Location[] = [
    {
      id: 'loc-existing-1',
      campaignId: 'camp-1',
      name: 'Vincom Center',
      address: '72 Le Thanh Ton',
      city: 'HCMC',
      deadline: null,
      booths: [
        {
          id: 'booth-existing-1',
          locationId: 'loc-existing-1',
          name: 'Booth A',
          createdAt: now,
          updatedAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const bulkSavedLocations: LocationWriteInput[] = [];
  const bulkSavedBoothBatches: BoothWriteInput[][] = [];
  const authCalls: string[] = [];

  const mockLocationRepo = {
    async findByCampaign(campaignId: string): Promise<Location[]> {
      assert.equal(campaignId, 'camp-1');
      return existingLocations;
    },
    async bulkSave(inputs: LocationWriteInput[]): Promise<Location[]> {
      bulkSavedLocations.push(...inputs);
      return inputs.map((input, idx) => ({
        id: `loc-new-${idx + 1}`,
        campaignId: input.campaignId,
        name: input.name,
        address: input.address,
        city: input.city,
        deadline: input.deadline ?? null,
        booths: [],
        createdAt: now,
        updatedAt: now,
      }));
    },
  };

  const mockBoothRepo = {
    async bulkSave(inputs: BoothWriteInput[]): Promise<Booth[]> {
      bulkSavedBoothBatches.push(inputs);
      return inputs.map((input, idx) => ({
        id: `booth-new-${idx + 1}`,
        locationId: input.locationId,
        name: input.name,
        code: input.code ?? null,
        description: input.description ?? null,
        deadline: input.deadline ?? null,
        createdAt: now,
        updatedAt: now,
      }));
    },
  };

  const rows: ParsedLocationRow[] = [
    { name: ' vincom center ', address: '72 LE THANH TON', city: 'hcmc', boothName: 'booth a', deadline: '2026-06-01' },
    { name: 'Vincom Center', address: '72 Le Thanh Ton', city: 'HCMC', boothName: 'Booth B', deadline: '2026-06-15' },
    { name: 'AEON Mall', address: '30 Bo Bao Tan Thang', city: 'HCMC', boothName: 'Booth 1', deadline: '2026-06-20' },
    { name: 'aeon mall', address: '30 bo bao tan thang', city: 'HCMC', boothName: 'Booth 2', deadline: '2026-06-25' },
    { name: 'AEON MALL', address: '30 Bo Bao Tan Thang', city: 'hcmc', boothName: ' booth 1 ', deadline: '2026-06-28' },
    { name: 'Lotte Mart', address: '469 Nguyen Huu Tho', city: 'HCMC', deadline: '2026-07-01' },
  ];

  const result = await bulkImportLocationsUseCase('camp-1', rows, {
    locationRepo: mockLocationRepo,
    boothRepo: mockBoothRepo,
    requireManager: async (campaignId: string) => {
      authCalls.push(campaignId);
    },
  });

  assert.deepEqual(authCalls, ['camp-1']);
  assert.equal(bulkSavedLocations.length, 2);
  assert.equal(bulkSavedLocations[0].name, 'AEON Mall');
  assert.equal(bulkSavedLocations[0].deadline, null);
  assert.equal(bulkSavedLocations[1].name, 'Lotte Mart');
  assert.equal(bulkSavedLocations[1].deadline?.toISOString().slice(0, 10), '2026-07-01');

  assert.equal(bulkSavedBoothBatches.length, 1, 'All new booths must be persisted in one bulkSave call');
  assert.deepEqual(
    bulkSavedBoothBatches[0].map((b) => ({
      locationId: b.locationId,
      name: b.name,
      deadline: b.deadline?.toISOString().slice(0, 10) ?? null,
    })),
    [
      { locationId: 'loc-existing-1', name: 'Booth B', deadline: '2026-06-15' },
      { locationId: 'loc-new-1', name: 'Booth 1', deadline: '2026-06-20' },
      { locationId: 'loc-new-1', name: 'Booth 2', deadline: '2026-06-25' },
    ]
  );

  assert.equal(result.createdLocations, 2);
  assert.equal(result.reusedLocations, 4);
  assert.equal(result.createdBooths, 3);
  assert.equal(result.skippedBooths, 2);
  assert.equal(result.count, 5);
  assert.equal(result.locations.length, 3);

  const oversized = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, idx) => ({
    name: `Loc ${idx}`,
    address: `Addr ${idx}`,
    city: 'HCMC',
  }));
  await assert.rejects(
    () =>
      bulkImportLocationsUseCase('camp-1', oversized, {
        locationRepo: mockLocationRepo,
        boothRepo: mockBoothRepo,
        requireManager: async () => {},
      }),
    /2000/
  );

  await assert.rejects(
    () =>
      bulkImportLocationsUseCase(
        'camp-1',
        [{ name: 'Bad Date Loc', address: '123 St', city: 'HCMC', deadline: '2026-02-30' }],
        {
          locationRepo: mockLocationRepo,
          boothRepo: mockBoothRepo,
          requireManager: async () => {},
        }
      ),
    (err: unknown) => err instanceof ValidationError && /Invalid deadline/.test(err.message)
  );

  for (const invalidDeadline of [12345, { iso: '2026-06-01' }, true]) {
    await assert.rejects(
      () =>
        bulkImportLocationsUseCase(
          'camp-1',
          [{ name: 'Malformed Deadline', address: '123 St', city: 'HCMC', deadline: invalidDeadline as unknown as string }],
          {
            locationRepo: mockLocationRepo,
            boothRepo: mockBoothRepo,
            requireManager: async () => {},
          }
        ),
      (err: unknown) => err instanceof ValidationError && /Invalid deadline type/.test(err.message)
    );
  }
});

test('bulkInsertBooths and fetchBoothRowsByLocationIds chunk requests at 200 items and propagate errors', async () => {
  const boothInputs: BoothWriteInput[] = Array.from({ length: 450 }, (_, i) => ({
    locationId: `loc-${i + 1}`,
    name: `Booth ${i + 1}`,
    code: null,
    description: null,
    deadline: i === 0 ? new Date('2026-06-15T00:00:00.000Z') : null,
  }));

  const fakeInsert = createFakeBoothSupabaseClient();
  const inserted = await bulkInsertBooths(fakeInsert.client, boothInputs);

  assert.equal(inserted.length, 450);
  assert.deepEqual(
    fakeInsert.insertBatches.map((batch) => batch.length),
    [200, 200, 50]
  );
  assert.equal(inserted[0].deadline?.toISOString().slice(0, 10), '2026-06-15');
  assert.equal(inserted[0].checklistCount, 0);
  assert.equal(inserted[0].completedChecklistCount, 0);
  assert.equal(inserted[0].supervisorMemberId, null);
  assert.equal(inserted[0].approverMemberId, null);

  const failingInsert = createFakeBoothSupabaseClient({ failOnInsert: 'booth insert boom' });
  await assert.rejects(
    () => bulkInsertBooths(failingInsert.client, boothInputs.slice(0, 2)),
    /booth insert boom/
  );

  const locationIds = Array.from({ length: 450 }, (_, i) => `loc-${i + 1}`);
  const fakeSelect = createFakeBoothSupabaseClient({
    existingRows: [
      {
        id: 'b-late',
        location_id: 'loc-10',
        name: 'Late Booth',
        code: null,
        description: null,
        deadline: null,
        created_at: '2026-05-02T00:00:00.000Z',
        updated_at: '2026-05-02T00:00:00.000Z',
      },
      {
        id: 'b-early',
        location_id: 'loc-440',
        name: 'Early Booth',
        code: null,
        description: null,
        deadline: null,
        created_at: '2026-05-01T00:00:00.000Z',
        updated_at: '2026-05-01T00:00:00.000Z',
      },
    ],
  });
  const fetchedRows = await fetchBoothRowsByLocationIds(fakeSelect.client, locationIds);
  assert.deepEqual(
    fakeSelect.selectInBatches.map((batch) => batch.length),
    [200, 200, 50]
  );
  assert.deepEqual(
    fetchedRows.map((row) => row.id),
    ['b-early', 'b-late']
  );

  const failingSelect = createFakeBoothSupabaseClient({ failOnSelect: 'booth select boom' });
  await assert.rejects(
    () => fetchBoothRowsByLocationIds(failingSelect.client, locationIds.slice(0, 5)),
    /booth select boom/
  );
});

test('parseExcelFileWithDeps and confirmImportWithDeps handle auth, validation, row cap, empty sheets, and persist all 25 rows', async () => {
  const authedDeps = { getSession: async () => ({ user: { id: 'user-1' } }) };
  const unauthedDeps = { getSession: async () => null };

  const missingFileRes = await parseExcelFileWithDeps(makeFormDataWithFile(null), authedDeps);
  assert.equal(missingFileRes.errorCode, 'ERR_FILE_REQUIRED');

  const sampleFile = buildWorkbookFile([
    { 'Location Name': 'Loc 1', Address: '1 St', City: 'HCMC' },
  ]);
  const unauthedRes = await parseExcelFileWithDeps(makeFormDataWithFile(sampleFile), unauthedDeps);
  assert.equal(unauthedRes.errorCode, 'ERR_UNAUTHORIZED');

  // Empty sheet
  const emptySheetWb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(emptySheetWb, XLSX.utils.aoa_to_sheet([]), 'Empty');
  const emptyOut = XLSX.write(emptySheetWb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  const emptyArr = emptyOut instanceof ArrayBuffer ? emptyOut : new Uint8Array(emptyOut).buffer;
  const emptySheetFile = new File([emptyArr], 'empty.xlsx');
  const emptyRes = await parseExcelFileWithDeps(makeFormDataWithFile(emptySheetFile), authedDeps);
  assert.equal(emptyRes.validCount, 0);
  assert.equal(emptyRes.errorCount, 1);
  assert.equal(emptyRes.errorDetails?.[0].code, 'EMPTY_SHEET');

  // Exceeds MAX_IMPORT_ROWS cap
  const oversizedRows = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => ({
    'Location Name': `Loc ${i + 1}`,
    Address: `${i + 1} Main St`,
    City: 'HCMC',
  }));
  const oversizedRes = await parseExcelFileWithDeps(
    makeFormDataWithFile(buildWorkbookFile(oversizedRows, 'oversized.xlsx')),
    authedDeps
  );
  assert.equal(oversizedRes.errorCode, 'ERR_IMPORT_ROW_LIMIT_EXCEEDED');

  // Full 25-row parse -> serializeValidImportRows -> confirmImportWithDeps -> bulkImportLocationsUseCase
  const twentyFiveRows = Array.from({ length: 25 }, (_, i) => ({
    'Location Name': `Venue ${Math.floor(i / 5) + 1}`,
    Address: `${Math.floor(i / 5) + 1}00 Main St`,
    City: 'HCMC',
    'Booth Name': `Booth ${(i % 5) + 1}`,
    Deadline: '2026-08-15',
  }));
  const previewRes = await parseExcelFileWithDeps(
    makeFormDataWithFile(buildWorkbookFile(twentyFiveRows, 'twenty-five.xlsx')),
    authedDeps
  );

  assert.equal(previewRes.validCount, 25);
  assert.equal(previewRes.errorCount, 0);
  assert.equal(previewRes.previewRows?.length, 10);
  assert.equal(previewRes.validRows?.length, 25);

  // Never serialize previewRows when validRows is missing
  assert.equal(
    serializeValidImportRows({
      validCount: 10,
      previewRows: previewRes.previewRows,
    }),
    null
  );

  const payload = serializeValidImportRows(previewRes);
  assert.ok(payload, 'Expected serialized validRows JSON');

  const now = new Date('2026-01-01T00:00:00.000Z');
  const insertedLocations: LocationWriteInput[] = [];
  const insertedBooths: BoothWriteInput[] = [];
  const revalidatedPaths: string[] = [];

  const confirmRes = await confirmImportWithDeps('camp-25', payload, {
    revalidate: (p) => revalidatedPaths.push(p),
    bulkImport: (campaignId, parsedRows) =>
      bulkImportLocationsUseCase(campaignId, parsedRows, {
        requireManager: async () => {},
        locationRepo: {
          findByCampaign: async () => [],
          bulkSave: async (inputs) => {
            insertedLocations.push(...inputs);
            return inputs.map((input, idx) => ({
              id: `loc-${idx + 1}`,
              campaignId: input.campaignId,
              name: input.name,
              address: input.address,
              city: input.city,
              deadline: input.deadline ?? null,
              booths: [],
              createdAt: now,
              updatedAt: now,
            }));
          },
        },
        boothRepo: {
          bulkSave: async (inputs) => {
            insertedBooths.push(...inputs);
            return inputs.map((input, idx) => ({
              id: `booth-${idx + 1}`,
              locationId: input.locationId,
              name: input.name,
              code: null,
              description: null,
              deadline: input.deadline ?? null,
              createdAt: now,
              updatedAt: now,
            }));
          },
        },
      }),
  });

  assert.equal(confirmRes.success, true);
  assert.equal(confirmRes.createdLocations, 5);
  assert.equal(confirmRes.reusedLocations, 20);
  assert.equal(confirmRes.createdBooths, 25);
  assert.equal(confirmRes.skippedBooths, 0);
  assert.equal(confirmRes.count, 30);
  assert.equal(insertedLocations.length, 5);
  assert.equal(insertedBooths.length, 25);
  assert.deepEqual(revalidatedPaths, ['/locations', '/campaigns/camp-25']);

  // Malformed JSON error path
  const badJsonRes = await confirmImportWithDeps('camp-25', '{not-json');
  assert.ok(badJsonRes.error);
  assert.equal(badJsonRes.success, undefined);
});

test('parseLocations decodes non-BOM and BOM UTF-8 CSV files with Vietnamese accents and preserves DD/MM/YYYY dates', () => {
  const csvContent =
    'Tên địa điểm,Địa chỉ,Thành phố,Tên gian hàng,Hạn chót\n' +
    'Địa điểm 1,123 Lê Lợi,Hà Nội,Booth A,2026-12-30\n' +
    'Địa điểm 2,456 Nguyễn Huệ,TP.HCM,Gian hàng B,05/06/2026\n';

  const encoder = new TextEncoder();
  const nonBomBytes = encoder.encode(csvContent);
  const nonBomBuffer = nonBomBytes.buffer.slice(nonBomBytes.byteOffset, nonBomBytes.byteOffset + nonBomBytes.byteLength);

  const nonBomResult = ExcelImportService.parseLocations(nonBomBuffer);
  assert.equal(nonBomResult.errors.length, 0);
  assert.equal(nonBomResult.validRows.length, 2);
  assert.deepEqual(nonBomResult.validRows[0], {
    name: 'Địa điểm 1',
    address: '123 Lê Lợi',
    city: 'Hà Nội',
    boothName: 'Booth A',
    deadline: '2026-12-30',
  });
  assert.deepEqual(nonBomResult.validRows[1], {
    name: 'Địa điểm 2',
    address: '456 Nguyễn Huệ',
    city: 'TP.HCM',
    boothName: 'Gian hàng B',
    deadline: '2026-06-05',
  });

  const bomBytes = encoder.encode('\uFEFF' + csvContent);
  const bomBuffer = bomBytes.buffer.slice(bomBytes.byteOffset, bomBytes.byteOffset + bomBytes.byteLength);
  const bomResult = ExcelImportService.parseLocations(bomBuffer);
  assert.equal(bomResult.errors.length, 0);
  assert.equal(bomResult.validRows.length, 2);
  assert.equal(bomResult.validRows[0].name, 'Địa điểm 1');
});

