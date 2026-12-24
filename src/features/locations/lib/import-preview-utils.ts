import type { ImportError, ParsedLocationRow } from '@/infrastructure/excel/excel-import-service';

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

export function serializeValidImportRows(previewState: ImportPreviewState | null): string | null {
  if (!previewState?.validRows || previewState.validRows.length === 0) {
    return null;
  }
  return JSON.stringify(previewState.validRows);
}
