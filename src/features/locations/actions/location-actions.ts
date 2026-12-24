'use server';

import { createLocationUseCase } from '@/application/use-cases/locations/create-location';
import { bulkImportLocationsUseCase } from '@/application/use-cases/locations/bulk-import-locations';
import {
  confirmImportWithDeps,
  parseExcelFileWithDeps,
  type ConfirmImportResult,
  type ImportPreviewState,
} from '@/features/locations/lib/import-action-handlers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';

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

export type { ImportPreviewState, ConfirmImportResult };

export async function parseExcelFileAction(
  prevState: ImportPreviewState | null,
  formData: FormData
): Promise<ImportPreviewState> {
  void prevState;
  return parseExcelFileWithDeps(formData, {
    getSession: getCurrentUserSession,
  });
}

export async function confirmImportAction(
  campaignId: string,
  rowsJson: string
): Promise<ConfirmImportResult> {
  return confirmImportWithDeps(campaignId, rowsJson, {
    bulkImport: bulkImportLocationsUseCase,
    revalidate: revalidatePath,
  });
}
