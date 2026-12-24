import {
  BulkImportLocationsResult,
  bulkImportLocationsUseCase,
} from '@/application/use-cases/locations/bulk-import-locations';
import {
  ExcelImportService,
  ImportError,
  MAX_IMPORT_ROWS,
  ParsedLocationRow,
} from '@/infrastructure/excel/excel-import-service';
import { formatActionError } from '@/lib/action-error';

export interface ImportPreviewState {
  error?: string;
  errorCode?: string;
  validCount?: number;
  errorCount?: number;
  previewRows?: ParsedLocationRow[];
  validRows?: ParsedLocationRow[];
  errorDetails?: ImportError[];
}

export interface ConfirmImportResult {
  error?: string;
  errorCode?: string;
  success?: boolean;
  count?: number;
  createdLocations?: number;
  reusedLocations?: number;
  createdBooths?: number;
  skippedBooths?: number;
}

export interface ParseExcelActionDeps {
  getSession: () => Promise<{ user?: unknown } | null>;
}

export interface ConfirmImportActionDeps {
  bulkImport?: (campaignId: string, rows: ParsedLocationRow[]) => Promise<BulkImportLocationsResult>;
  revalidate?: (path: string) => void;
}

export function serializeValidImportRows(previewState: ImportPreviewState | null): string | null {
  if (!previewState?.validRows || previewState.validRows.length === 0) {
    return null;
  }
  return JSON.stringify(previewState.validRows);
}

export async function parseExcelFileWithDeps(
  formData: FormData,
  deps: ParseExcelActionDeps
): Promise<ImportPreviewState> {
  const file = formData.get('file') as File | null;
  if (!file || file.size === 0) {
    return { error: 'Please select a valid Excel (.xlsx) or CSV file.', errorCode: 'ERR_FILE_REQUIRED' };
  }

  try {
    const session = await deps.getSession();
    if (!session?.user) {
      return { error: 'Authentication is required before importing files.', errorCode: 'ERR_UNAUTHORIZED' };
    }

    const buffer = await file.arrayBuffer();
    const result = ExcelImportService.parseLocations(buffer);
    const totalDataRows = result.validRows.length + result.errors.filter((e) => e.row > 0).length;

    if (totalDataRows > MAX_IMPORT_ROWS) {
      return {
        error: `Import exceeds maximum limit of ${MAX_IMPORT_ROWS} rows.`,
        errorCode: 'ERR_IMPORT_ROW_LIMIT_EXCEEDED',
      };
    }

    return {
      validCount: result.validRows.length,
      errorCount: result.errors.length,
      previewRows: result.validRows.slice(0, 10),
      validRows: result.validRows,
      errorDetails: result.errors,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to read spreadsheet file.';
    return { error: message, errorCode: 'ERR_FILE_PARSE_FAILED' };
  }
}

export async function confirmImportWithDeps(
  campaignId: string,
  rowsJson: string,
  deps?: ConfirmImportActionDeps
): Promise<ConfirmImportResult> {
  try {
    const rows = JSON.parse(rowsJson) as ParsedLocationRow[];
    const bulkImport = deps?.bulkImport ?? ((id, items) => bulkImportLocationsUseCase(id, items));
    const result = await bulkImport(campaignId, rows);
    deps?.revalidate?.('/locations');
    deps?.revalidate?.(`/campaigns/${campaignId}`);
    return {
      success: true,
      count: result.count,
      createdLocations: result.createdLocations,
      reusedLocations: result.reusedLocations,
      createdBooths: result.createdBooths,
      skippedBooths: result.skippedBooths,
    };
  } catch (err: unknown) {
    const formatted = formatActionError(err, 'Failed to save imported rows.');
    return { error: formatted.error, errorCode: formatted.errorCode };
  }
}
