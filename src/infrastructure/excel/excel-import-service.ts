import * as XLSX from 'xlsx';

export const MAX_IMPORT_ROWS = 2000;

export interface ParsedLocationRow {
  name: string;
  address: string;
  city: string;
  boothName?: string;
  deadline?: string | null;
}

export interface ImportError {
  row: number;
  message: string;
  code?: 'EMPTY_WORKBOOK' | 'EMPTY_SHEET' | 'MISSING_REQUIRED_FIELDS' | 'INVALID_DEADLINE';
  value?: string;
  fields?: Array<'name' | 'address' | 'city'>;
}

export interface ImportResult {
  validRows: ParsedLocationRow[];
  errors: ImportError[];
}

const LOCATION_NAME_HEADERS = ['tên địa điểm', 'ten dia diem', 'location name', 'địa điểm', 'name'];
const ADDRESS_HEADERS = ['địa chỉ', 'dia chi', 'address', 'vị trí', 'location'];
const CITY_HEADERS = ['thành phố', 'thanh pho', 'city', 'tỉnh/thành phố', 'tỉnh'];
const BOOTH_NAME_HEADERS = ['tên gian hàng', 'ten gian hang', 'gian hàng', 'booth name', 'booth'];
const DEADLINE_HEADERS = ['hạn chót', 'han chot', 'deadline', 'due date'];

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseDeadlineCell(raw: unknown): { value: string | null; error?: string; rawText?: string } {
  if (raw === null || raw === undefined) {
    return { value: null };
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) {
      const rawText = String(raw);
      return { value: null, error: `Invalid deadline format: "${rawText}" (expected YYYY-MM-DD or DD/MM/YYYY)`, rawText };
    }
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (!parsed || !isValidCalendarDate(parsed.y, parsed.m, parsed.d)) {
      const rawText = String(raw);
      return { value: null, error: `Invalid deadline format: "${rawText}" (expected YYYY-MM-DD or DD/MM/YYYY)`, rawText };
    }
    return { value: formatIsoDate(parsed.y, parsed.m, parsed.d) };
  }

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      const rawText = String(raw);
      return { value: null, error: `Invalid deadline format: "${rawText}" (expected YYYY-MM-DD or DD/MM/YYYY)`, rawText };
    }
    return { value: formatIsoDate(raw.getUTCFullYear(), raw.getUTCMonth() + 1, raw.getUTCDate()) };
  }

  const trimmed = String(raw).trim();
  if (trimmed === '') {
    return { value: null };
  }

  const ymdMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { value: null, error: `Invalid deadline format: "${trimmed}" (expected YYYY-MM-DD or DD/MM/YYYY)`, rawText: trimmed };
    }
    return { value: formatIsoDate(year, month, day) };
  }

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day) || Number.isNaN(Date.parse(trimmed))) {
      return { value: null, error: `Invalid deadline format: "${trimmed}" (expected YYYY-MM-DD or DD/MM/YYYY)`, rawText: trimmed };
    }
    return { value: formatIsoDate(year, month, day) };
  }

  const dmyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { value: null, error: `Invalid deadline format: "${trimmed}" (expected YYYY-MM-DD or DD/MM/YYYY)`, rawText: trimmed };
    }
    return { value: formatIsoDate(year, month, day) };
  }

  return { value: null, error: `Invalid deadline format: "${trimmed}" (expected YYYY-MM-DD or DD/MM/YYYY)`, rawText: trimmed };
}

function getRawCellValue(rowObj: Record<string, unknown>, candidateHeaders: string[]): unknown {
  const entries = Object.entries(rowObj);
  for (const header of candidateHeaders) {
    const target = header.toLowerCase();
    for (const [k, v] of entries) {
      if (k.trim().toLowerCase() === target) {
        return v;
      }
    }
  }
  return '';
}

function getStringCellValue(rowObj: Record<string, unknown>, candidateHeaders: string[]): string {
  const raw = getRawCellValue(rowObj, candidateHeaders);
  return raw === null || raw === undefined ? '' : String(raw).trim();
}

function isZipArchive(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

function isOle2Compound(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  );
}

function readWorkbook(buffer: ArrayBuffer): XLSX.WorkBook {
  const bytes = new Uint8Array(buffer);
  if (isZipArchive(bytes) || isOle2Compound(bytes)) {
    return XLSX.read(buffer, { type: 'array' });
  }
  const text = new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
  return XLSX.read(text, { type: 'string', raw: true });
}

export class ExcelImportService {
  /**
   * Parse an Excel or CSV file buffer and extract standardized location and booth records.
   */
  static parseLocations(buffer: ArrayBuffer): ImportResult {
    const workbook = readWorkbook(buffer);
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      return { validRows: [], errors: [{ row: 0, message: 'Workbook contains no sheets.', code: 'EMPTY_WORKBOOK' }] };
    }

    const worksheet = workbook.Sheets[sheetName];
    const rawData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });

    const validRows: ParsedLocationRow[] = [];
    const errors: ImportError[] = [];

    if (rawData.length === 0) {
      return { validRows: [], errors: [{ row: 0, message: 'Spreadsheet is empty or contains no data rows.', code: 'EMPTY_SHEET' }] };
    }

    rawData.forEach((rowObj, index) => {
      const rowNumber = index + 2; // +2 accounting for header row and 1-based index

      const name = getStringCellValue(rowObj, LOCATION_NAME_HEADERS);
      const address = getStringCellValue(rowObj, ADDRESS_HEADERS);
      const city = getStringCellValue(rowObj, CITY_HEADERS);
      const rawBoothName = getStringCellValue(rowObj, BOOTH_NAME_HEADERS);
      const rawDeadline = getRawCellValue(rowObj, DEADLINE_HEADERS);
      const parsedDeadline = parseDeadlineCell(rawDeadline);

      const missingFields: string[] = [];
      const missingFieldKeys: Array<'name' | 'address' | 'city'> = [];
      if (!name) {
        missingFields.push('Location Name');
        missingFieldKeys.push('name');
      }
      if (!address) {
        missingFields.push('Address');
        missingFieldKeys.push('address');
      }
      if (!city) {
        missingFields.push('City');
        missingFieldKeys.push('city');
      }

      if (missingFields.length > 0) {
        errors.push({
          row: rowNumber,
          message: `Missing required fields: ${missingFields.join(', ')}`,
          code: 'MISSING_REQUIRED_FIELDS',
          fields: missingFieldKeys,
        });
        return;
      }

      if (parsedDeadline.error) {
        errors.push({
          row: rowNumber,
          message: parsedDeadline.error,
          code: 'INVALID_DEADLINE',
          value: parsedDeadline.rawText,
        });
        return;
      }

      const parsedRow: ParsedLocationRow = {
        name,
        address,
        city,
        ...(rawBoothName ? { boothName: rawBoothName } : {}),
        deadline: parsedDeadline.value,
      };
      validRows.push(parsedRow);
    });

    return { validRows, errors };
  }
}
