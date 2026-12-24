'use server';

import { createLocationUseCase } from '@/application/use-cases/locations/create-location';
import { bulkImportLocationsUseCase } from '@/application/use-cases/locations/bulk-import-locations';
import {
  ExcelImportService,
  ImportError,
  MAX_IMPORT_ROWS,
  ParsedLocationRow,
} from '@/infrastructure/excel/excel-import-service';
import { SupabaseLocationRepository } from '@/infrastructure/repositories/supabase-location-repository';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { requireCampaignManager } from '@/application/authorization/campaign-access';
import { getLocationDetailsUseCase } from '@/application/use-cases/locations/get-location-details';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';

import { formatActionError } from '@/lib/action-error';

export interface LocationActionState {
  error?: string;
  errorCode?: string;
  fieldErrors?: Record<string, string[]>;
  success?: boolean;
}

export async function createLocationAction(
  prevState: LocationActionState | null,
  formData: FormData
): Promise<LocationActionState> {
  const campaignId = formData.get('campaignId') as string;
  const name = formData.get('name') as string;
  const address = formData.get('address') as string;
  const city = formData.get('city') as string;
  const deadline = (formData.get('deadline') as string) || null;

  try {
    const loc = await createLocationUseCase({
      campaignId,
      name,
      address,
      city,
      deadline,
    });

    revalidatePath('/locations');
    revalidatePath(`/campaigns/${campaignId}`);
    redirect(`/locations/${loc.id}`);
  } catch (err: unknown) {
    return formatActionError(err, 'Lỗi khi tạo địa điểm.');
  }
}

export interface ImportPreviewState {
  error?: string;
  errorCode?: string;
  validCount?: number;
  errorCount?: number;
  previewRows?: ParsedLocationRow[];
  validRows?: ParsedLocationRow[];
  errorDetails?: ImportError[];
}

export async function parseExcelFileAction(
  prevState: ImportPreviewState | null,
  formData: FormData
): Promise<ImportPreviewState> {
  const file = formData.get('file') as File | null;
  if (!file || file.size === 0) {
    return { error: 'Vui lòng chọn một file Excel (.xlsx) hoặc CSV hợp lệ.', errorCode: 'ERR_FILE_REQUIRED' };
  }

  try {
    const session = await getCurrentUserSession();
    if (!session?.user) {
      return { error: 'Yêu cầu đăng nhập trước khi import file.', errorCode: 'ERR_UNAUTHORIZED' };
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
      previewRows: result.validRows.slice(0, 10), // Show first 10 for preview
      validRows: result.validRows,
      errorDetails: result.errors,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Không thể đọc file bảng tính.';
    return { error: message, errorCode: 'ERR_FILE_PARSE_FAILED' };
  }
}

export async function confirmImportAction(
  campaignId: string,
  rowsJson: string
): Promise<{
  error?: string;
  errorCode?: string;
  success?: boolean;
  count?: number;
  createdLocations?: number;
  reusedLocations?: number;
  createdBooths?: number;
  skippedBooths?: number;
}> {
  try {
    const rows = JSON.parse(rowsJson);
    const result = await bulkImportLocationsUseCase(campaignId, rows);
    revalidatePath('/locations');
    revalidatePath(`/campaigns/${campaignId}`);
    return {
      success: true,
      count: result.count,
      createdLocations: result.createdLocations,
      reusedLocations: result.reusedLocations,
      createdBooths: result.createdBooths,
      skippedBooths: result.skippedBooths,
    };
  } catch (err: unknown) {
    const formatted = formatActionError(err, 'Lỗi khi lưu dữ liệu import.');
    return { error: formatted.error, errorCode: formatted.errorCode };
  }
}

export async function assignPersonnelAction(
  locationId: string,
  _supervisorId: string | null,
  _approverId: string | null,
  deadlineStr: string | null
): Promise<{ success: boolean; error?: string }> {
  try {
    const location = await getLocationDetailsUseCase(locationId);
    await requireCampaignManager(location.campaignId);
    const repo = new SupabaseLocationRepository();
    const deadline = deadlineStr ? new Date(deadlineStr) : null;
    await repo.save({
      id: locationId,
      campaignId: location.campaignId,
      name: location.name,
      address: location.address,
      city: location.city,
      deadline,
    });
    revalidatePath(`/locations/${locationId}`);
    revalidatePath('/locations');
    return { success: true };
  } catch (err: unknown) {
    const formatted = formatActionError(err, 'Lỗi khi cập nhật thông tin địa điểm.');
    return { success: false, error: formatted.error };
  }
}

export async function assignSubmissionApproverAction(
  campaignId: string,
  submissionId: string,
  approverMemberId: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.rpc('assign_submission_approver', {
      p_submission_id: submissionId,
      p_approver_member_id: approverMemberId,
    });
    if (error) throw new Error(error.message);
    revalidatePath(`/locations`);
    revalidatePath('/approvals');
    return { success: true };
  } catch (error: unknown) {
    const formatted = formatActionError(error, 'Không thể đổi Approver của submission.');
    return { error: formatted.error };
  }
}
