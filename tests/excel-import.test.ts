import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { ExcelImportService, MAX_IMPORT_ROWS, type ParsedLocationRow } from '../src/infrastructure/excel/excel-import-service';
import { bulkImportLocationsUseCase } from '../src/application/use-cases/locations/bulk-import-locations';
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

test('bulkImportLocationsUseCase merges locations, skips duplicate booths, and routes deadlines correctly', async () => {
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
  const savedBooths: BoothWriteInput[] = [];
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
    async save(input: BoothWriteInput): Promise<Booth> {
      savedBooths.push(input);
      return {
        id: `booth-new-${savedBooths.length}`,
        locationId: input.locationId,
        name: input.name,
        code: input.code ?? null,
        description: input.description ?? null,
        deadline: input.deadline ?? null,
        createdAt: now,
        updatedAt: now,
      };
    },
  };

  const rows: ParsedLocationRow[] = [
    // Existing DB location + duplicate DB booth -> reused location, skipped booth
    { name: ' vincom center ', address: '72 LE THANH TON', city: 'hcmc', boothName: 'booth a', deadline: '2026-06-01' },
    // Existing DB location + new booth -> reused location, created booth with deadline
    { name: 'Vincom Center', address: '72 Le Thanh Ton', city: 'HCMC', boothName: 'Booth B', deadline: '2026-06-15' },
    // New location + booth -> created location (deadline null), created booth with deadline
    { name: 'AEON Mall', address: '30 Bo Bao Tan Thang', city: 'HCMC', boothName: 'Booth 1', deadline: '2026-06-20' },
    // Intra-batch duplicate location + new booth -> reused location, created booth with deadline
    { name: 'aeon mall', address: '30 bo bao tan thang', city: 'HCMC', boothName: 'Booth 2', deadline: '2026-06-25' },
    // Intra-batch duplicate location + intra-batch duplicate booth -> reused location, skipped booth
    { name: 'AEON MALL', address: '30 Bo Bao Tan Thang', city: 'hcmc', boothName: ' booth 1 ', deadline: '2026-06-28' },
    // New boothless location -> created location with deadline attached to locations.deadline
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

  assert.equal(savedBooths.length, 3);
  assert.deepEqual(
    savedBooths.map((b) => ({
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

  // Enforce MAX_IMPORT_ROWS cap and invalid deadline validation at use-case boundary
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
    /Invalid deadline/
  );
});

test('location-actions and import-modal submit validRows, cap rows at 2000, and expose sample template download', () => {
  const actionsContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/locations/actions/location-actions.ts'),
    'utf8'
  );
  assert.ok(actionsContent.includes('validRows: result.validRows'), 'parseExcelFileAction must return all validRows');
  assert.ok(actionsContent.includes('createdLocations: result.createdLocations'));
  assert.ok(actionsContent.includes('reusedLocations: result.reusedLocations'));
  assert.ok(actionsContent.includes('createdBooths: result.createdBooths'));
  assert.ok(actionsContent.includes('skippedBooths: result.skippedBooths'));
  assert.ok(actionsContent.includes('ERR_IMPORT_ROW_LIMIT_EXCEEDED'));

  const modalContent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/locations/components/import-modal.tsx'),
    'utf8'
  );
  assert.ok(
    modalContent.includes('JSON.stringify(previewState.validRows)'),
    'import-modal must submit previewState.validRows rather than sliced previewRows'
  );
  assert.ok(
    !modalContent.includes('JSON.stringify(previewState.previewRows)'),
    'import-modal must not submit previewState.previewRows'
  );
  assert.ok(modalContent.includes('XLSX.writeFile'), 'import-modal must generate downloadable .xlsx template');
  assert.ok(modalContent.includes("t('thBooth')"), 'import-modal must display Booth column header');
  assert.ok(modalContent.includes("t('thDeadline')"), 'import-modal must display Deadline column header');
  assert.ok(modalContent.includes("t('previewLimitNote'"), 'import-modal must display preview limit note');
});
