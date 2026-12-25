'use server';

import { createServerSupabaseClient, createAdminSupabaseClient } from '@/infrastructure/supabase/server';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { requireCampaignManager } from '@/application/authorization/campaign-access';
import { revalidatePath } from 'next/cache';
import { duplicateBoothUseCase, batchApplyChecklistUseCase, cascadeLocationSupervisorUseCase } from '@/application/use-cases/booths/wizard-booth-operations';
import { assignBoothPersonnelUseCase } from '@/application/use-cases/booths/manage-booth';
import { CHECKLIST_TEMPLATE_PRESETS, type ChecklistTemplatePreset } from '@/domain/constants/checklist-templates';
import { ChecklistCategory, CampaignStatus } from '@/domain/enums';
import { activateCampaignUseCase } from '@/application/use-cases/campaigns/activate-campaign';
import { cloneCampaignUseCase } from '@/application/use-cases/campaigns/clone-campaign';
import { createCampaignFromAiDraftUseCase } from '@/application/use-cases/campaigns/create-campaign-from-ai-draft';
import type { AiDraftSubmitInput } from '@/application/validation/ai-brief-schema';
import {
  AuthenticationError,
  AuthorizationError,
  BusinessRuleError,
  NotFoundError,
} from '@/domain/errors';
import { formatActionError } from '@/lib/action-error';
import type { Database } from '@/types/database.types';

export interface WizardActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  errorCode?: string;
}

function getActionErrorMessage(err: unknown, fallback = 'Lỗi hệ thống.'): string {
  return err instanceof Error ? err.message : fallback;
}

// 1. Tạo chiến dịch nháp ban đầu từ Step 1
export async function createDraftCampaignAction(formData: FormData): Promise<WizardActionResult<{ id: string }>> {
  const title = (formData.get('title') as string)?.trim();
  const companyName = (formData.get('companyName') as string)?.trim() || 'Chưa đặt tên công ty';
  const brandName = (formData.get('brandName') as string)?.trim() || 'Chưa đặt nhãn hàng';
  const companyTaxCode = (formData.get('companyTaxCode') as string)?.trim() || null;
  const companyContactName = (formData.get('companyContactName') as string)?.trim() || null;
  const companyContactEmail = (formData.get('companyContactEmail') as string)?.trim() || null;
  const companyContactPhone = (formData.get('companyContactPhone') as string)?.trim() || null;
  const companyAddress = (formData.get('companyAddress') as string)?.trim() || null;
  const startDate = (formData.get('startDate') as string) || new Date().toISOString().split('T')[0];
  const endDate = (formData.get('endDate') as string) || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
  const description = (formData.get('description') as string)?.trim() || null;

  if (!title) {
    return { success: false, error: 'Tên chiến dịch không được để trống.' };
  }

  if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
    return { success: false, error: 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.' };
  }

  try {
    const session = await getCurrentUserSession();
    if (!session?.user) return { success: false, error: 'Yêu cầu đăng nhập.' };

    if (session.user.isSystemAdmin) {
      return {
        success: false,
        error: 'Tài khoản Quản trị viên hệ thống (System Admin) không được tạo chiến dịch để đảm bảo toàn vẹn dữ liệu và phân tách vai trò. Vui lòng đăng nhập bằng tài khoản Khách hàng/Agency để tạo chiến dịch.',
      };
    }

    const supabase = await createServerSupabaseClient();
    const { data: campaignId, error } = await supabase.rpc('create_campaign_with_manager', {
      p_title: title,
      p_brand_name: brandName,
      p_description: description || '',
      p_company_name: companyName,
      p_company_tax_code: companyTaxCode || '',
      p_company_address: companyAddress || '',
      p_company_contact_name: companyContactName || '',
      p_company_contact_email: companyContactEmail || '',
      p_company_contact_phone: companyContactPhone || '',
      p_start_date: startDate,
      p_end_date: endDate,
      p_status: CampaignStatus.DRAFT,
    });

    if (error || !campaignId) {
      return { success: false, error: error?.message || 'Lỗi khi khởi tạo chiến dịch.' };
    }

    revalidatePath('/campaigns');
    return { success: true, data: { id: campaignId } };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 2. Cập nhật thông tin Step 1
export async function saveCampaignStep1Action(
  campaignId: string,
  formData: FormData
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = await createServerSupabaseClient();

    const title = (formData.get('title') as string)?.trim();
    const companyName = (formData.get('companyName') as string)?.trim();
    const brandName = (formData.get('brandName') as string)?.trim();
    const companyTaxCode = (formData.get('companyTaxCode') as string)?.trim() || null;
    const companyContactName = (formData.get('companyContactName') as string)?.trim() || null;
    const companyContactEmail = (formData.get('companyContactEmail') as string)?.trim() || null;
    const companyContactPhone = (formData.get('companyContactPhone') as string)?.trim() || null;
    const companyAddress = (formData.get('companyAddress') as string)?.trim() || null;
    const startDate = (formData.get('startDate') as string);
    const endDate = (formData.get('endDate') as string);
    const description = (formData.get('description') as string)?.trim() || null;

    if (!title) {
      return { success: false, error: 'Tên chiến dịch không được để trống.' };
    }

    if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
      return { success: false, error: 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.' };
    }

    const updatePayload: Database['public']['Tables']['campaigns']['Update'] = {
      title,
      company_name: companyName,
      brand_name: brandName,
      company_tax_code: companyTaxCode,
      company_contact_name: companyContactName,
      company_contact_email: companyContactEmail,
      company_contact_phone: companyContactPhone,
      company_address: companyAddress,
      description,
      updated_at: new Date().toISOString(),
    };

    if (startDate) updatePayload.start_date = startDate;
    if (endDate) updatePayload.end_date = endDate;

    const { error } = await supabase
      .from('campaigns')
      .update(updatePayload)
      .eq('id', campaignId);

    if (error) {
      return { success: false, error: error.message };
    }

    // Do not revalidate wizard path during field auto-save to avoid triggering
    // a full server-side re-render of getCampaignWizardDataUseCase (12+ queries).
    revalidatePath('/campaigns/managed');
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 3. Thêm địa điểm nhanh
export async function addLocationInWizardAction(
  campaignId: string,
  formData: FormData
): Promise<WizardActionResult<{ id: string }>> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = createAdminSupabaseClient();

    const name = (formData.get('name') as string)?.trim();
    const address = (formData.get('address') as string)?.trim() || 'Chưa cập nhật địa chỉ';
    const city = (formData.get('city') as string)?.trim() || 'Hà Nội';

    if (!name) {
      return { success: false, error: 'Tên địa điểm không được để trống.' };
    }

    const { data, error } = await supabase
      .from('locations')
      .insert({
        campaign_id: campaignId,
        name,
        address,
        city,
      })
      .select('id')
      .single();

    if (error || !data) {
      return { success: false, error: error?.message || 'Lỗi khi thêm địa điểm.' };
    }

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true, data: { id: data.id } };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 4. Xóa địa điểm
export async function deleteLocationInWizardAction(
  campaignId: string,
  locationId: string
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = createAdminSupabaseClient();

    const { error } = await supabase
      .from('locations')
      .delete()
      .eq('id', locationId)
      .eq('campaign_id', campaignId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 5. Thêm Booth mới
export async function createBoothInWizardAction(
  campaignId: string,
  locationId: string,
  formData: FormData
): Promise<WizardActionResult<{ id: string }>> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = createAdminSupabaseClient();

    const name = (formData.get('name') as string)?.trim();
    const code = (formData.get('code') as string)?.trim() || null;
    const description = (formData.get('description') as string)?.trim() || null;

    if (!name) {
      return { success: false, error: 'Tên booth không được để trống.' };
    }

    const { data, error } = await supabase
      .from('booths')
      .insert({
        location_id: locationId,
        name,
        code,
        description,
      })
      .select('id')
      .single();

    if (error || !data) {
      return { success: false, error: error?.message || 'Lỗi khi tạo booth.' };
    }

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true, data: { id: data.id } };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 6. Cập nhật Booth
export async function updateBoothInWizardAction(
  campaignId: string,
  boothId: string,
  formData: FormData
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = createAdminSupabaseClient();

    const name = (formData.get('name') as string)?.trim();
    const code = (formData.get('code') as string)?.trim() || null;
    const description = (formData.get('description') as string)?.trim() || null;

    if (!name) {
      return { success: false, error: 'Tên booth không được để trống.' };
    }

    const { error } = await supabase
      .from('booths')
      .update({
        name,
        code,
        description,
        updated_at: new Date().toISOString(),
      })
      .eq('id', boothId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 7. Xóa Booth
export async function deleteBoothInWizardAction(
  campaignId: string,
  boothId: string
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = createAdminSupabaseClient();

    const { error } = await supabase.from('booths').delete().eq('id', boothId);
    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 8. Nhân bản Booth (Duplicate Booth)
export async function duplicateBoothInWizardAction(
  campaignId: string,
  sourceBoothId: string,
  targetLocationId?: string,
  newName?: string,
  newCode?: string | null
): Promise<WizardActionResult<{ id: string }>> {
  try {
    await requireCampaignManager(campaignId);
    const newBoothId = await duplicateBoothUseCase({
      sourceBoothId,
      targetLocationId,
      newName,
      newCode,
    });

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true, data: { id: newBoothId } };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 9. Thêm Tiêu chí Checklist
export async function addChecklistItemInWizardAction(
  campaignId: string,
  boothId: string,
  formData: FormData
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = await createServerSupabaseClient();

    const title = (formData.get('title') as string)?.trim();
    const description = (formData.get('description') as string)?.trim() || null;
    const category = (formData.get('category') as ChecklistCategory) || ChecklistCategory.OTHER;
    const isRequired = formData.get('isRequired') !== 'false';

    if (!title) {
      return { success: false, error: 'Tiêu chí kiểm tra không được để trống.' };
    }

    // Get current max order index
    const { data: existing } = await supabase
      .from('checklist_items')
      .select('order_index')
      .eq('booth_id', boothId)
      .order('order_index', { ascending: false })
      .limit(1);

    const nextOrder = existing && existing.length > 0 ? existing[0].order_index + 1 : 1;

    const { error } = await supabase.from('checklist_items').insert({
      booth_id: boothId,
      title,
      description,
      category,
      is_required: isRequired,
      order_index: nextOrder,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 10. Xóa Tiêu chí Checklist
export async function deleteChecklistItemInWizardAction(
  campaignId: string,
  itemId: string
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = await createServerSupabaseClient();

    const { error } = await supabase.from('checklist_items').delete().eq('id', itemId);
    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 11. Áp dụng Checklist hàng loạt hoặc từ Mẫu Template
export async function batchApplyChecklistInWizardAction(
  campaignId: string,
  params: {
    sourceBoothId?: string;
    templateCode?: string;
    targetBoothIds: string[];
    mode?: 'REPLACE' | 'APPEND';
  }
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);

    let templateItems: ChecklistTemplatePreset['items'] | undefined = undefined;

    if (params.templateCode) {
      const preset = CHECKLIST_TEMPLATE_PRESETS.find((t) => t.code === params.templateCode);
      if (preset) {
        templateItems = preset.items;
      } else {
        const adminClient = createAdminSupabaseClient();
        const { data: dbTpl } = await adminClient
          .from('checklist_templates')
          .select('*, items:checklist_template_items(*)')
          .or(`code.eq.${params.templateCode},id.eq.${params.templateCode}`)
          .maybeSingle();

        type DbChecklistTemplateRow = Database['public']['Tables']['checklist_templates']['Row'] & {
          items?: Database['public']['Tables']['checklist_template_items']['Row'][] | null;
        };
        const typedDbTpl = dbTpl as DbChecklistTemplateRow | null;
        if (typedDbTpl && typedDbTpl.items) {
          templateItems = typedDbTpl.items.map((it) => ({
            title: it.title,
            description: it.description || '',
            category: it.category,
            isRequired: it.is_required,
            orderIndex: it.order_index,
          }));
        }
      }
    }

    await batchApplyChecklistUseCase({
      campaignId,
      sourceBoothId: params.sourceBoothId,
      templateItems,
      targetBoothIds: params.targetBoothIds,
      mode: params.mode || 'REPLACE',
    });

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 12. Phân công Supervisor & Approver cho từng Booth
export async function assignBoothPersonnelInWizardAction(
  campaignId: string,
  boothId: string,
  supervisorMemberId: string | null,
  approverMemberId: string | null
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);
    await assignBoothPersonnelUseCase({
      boothId,
      supervisorMemberId,
      approverMemberId,
    });

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 13. Kế thừa Supervisor cấp địa điểm
export async function cascadeLocationSupervisorInWizardAction(
  campaignId: string,
  locationId: string,
  supervisorMemberId: string | null,
  applyToAllBooths: boolean = true
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);
    await cascadeLocationSupervisorUseCase({
      campaignId,
      locationId,
      supervisorMemberId,
      applyToAllBooths,
    });

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 13b. Gán nhanh hàng loạt cả Supervisor và Approver cho tất cả Booth tại địa điểm
export async function batchAssignLocationPersonnelInWizardAction(
  campaignId: string,
  locationId: string,
  supervisorId?: string | null,
  approverId?: string | null
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = await createServerSupabaseClient();
    const { data: booths } = await supabase
      .from('booths')
      .select('id')
      .eq('location_id', locationId);

    const boothIds = (booths || []).map((b) => b.id);
    if (boothIds.length === 0) {
      return { success: true };
    }

    // Đọc phân công hiện tại để tránh xóa mất vai trò kia nếu người dùng chỉ chọn 1 vai trò
    const [{ data: existingSups }, { data: existingApps }] = await Promise.all([
      supabase
        .from('booth_supervisor_assignments')
        .select('booth_id, supervisor_member_id, supervisor_invite_id')
        .in('booth_id', boothIds),
      supabase
        .from('booth_approver_assignments')
        .select('booth_id, approver_member_id, approver_invite_id')
        .in('booth_id', boothIds),
    ]);

    type SupAssignmentRow = Pick<
      Database['public']['Tables']['booth_supervisor_assignments']['Row'],
      'booth_id' | 'supervisor_member_id' | 'supervisor_invite_id'
    >;
    type AppAssignmentRow = Pick<
      Database['public']['Tables']['booth_approver_assignments']['Row'],
      'booth_id' | 'approver_member_id' | 'approver_invite_id'
    >;

    const supMap = new Map<string, SupAssignmentRow>();
    (existingSups || []).forEach((s) => supMap.set(s.booth_id, s));

    const appMap = new Map<string, AppAssignmentRow>();
    (existingApps || []).forEach((a) => appMap.set(a.booth_id, a));

    for (const boothId of boothIds) {
      const currentSup = supMap.get(boothId);
      const currentApp = appMap.get(boothId);

      // Xử lý 3 trạng thái cho Supervisor: Unassign, Gán mới, hoặc Giữ nguyên
      let finalSupervisor: string | null;
      if (supervisorId === '__UNASSIGN__' || supervisorId === null) {
        finalSupervisor = null;
      } else if (supervisorId !== undefined && supervisorId !== '' && supervisorId !== '__KEEP__') {
        finalSupervisor = supervisorId;
      } else {
        finalSupervisor = currentSup
          ? currentSup.supervisor_invite_id
            ? `invite_${currentSup.supervisor_invite_id}`
            : currentSup.supervisor_member_id
          : null;
      }

      // Xử lý 3 trạng thái cho Approver: Unassign, Gán mới, hoặc Giữ nguyên
      let finalApprover: string | null;
      if (approverId === '__UNASSIGN__' || approverId === null) {
        finalApprover = null;
      } else if (approverId !== undefined && approverId !== '' && approverId !== '__KEEP__') {
        finalApprover = approverId;
      } else {
        finalApprover = currentApp
          ? currentApp.approver_invite_id
            ? `invite_${currentApp.approver_invite_id}`
            : currentApp.approver_member_id
          : null;
      }

      await assignBoothPersonnelUseCase({
        boothId,
        supervisorMemberId: finalSupervisor,
        approverMemberId: finalApprover,
      });

    }

    revalidatePath(`/campaigns/${campaignId}/wizard`);
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

// 14. Kích hoạt chiến dịch (Step 5)
export async function activateCampaignInWizardAction(campaignId: string): Promise<WizardActionResult> {
  try {
    await activateCampaignUseCase(campaignId);

    revalidatePath('/campaigns');
    revalidatePath(`/campaigns/${campaignId}`);
    revalidatePath('/campaigns/managed');
    return { success: true };
  } catch (err: unknown) {
    return formatActionError(err, 'Lỗi khi kích hoạt chiến dịch');
  }
}

// 15. Cập nhật wizard_step đang thao tác để phục hồi khi quay lại
export async function updateWizardStepAction(
  campaignId: string,
  step: number
): Promise<WizardActionResult> {
  try {
    await requireCampaignManager(campaignId);
    const supabase = await createServerSupabaseClient();
    try {
      await supabase
        .from('campaigns')
        .update({
          wizard_step: step,
          updated_at: new Date().toISOString(),
        })
        .eq('id', campaignId);
    } catch {
      // Safe fallback if column wizard_step not yet applied in remote db
    }

    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: getActionErrorMessage(err) };
  }
}

export interface CloneCampaignActionDeps {
  runClone: (sourceCampaignId: string) => Promise<{ clonedCampaignId: string }>;
  revalidate?: () => void;
}

export async function cloneCampaignActionWithDeps(
  sourceCampaignId: string,
  deps: CloneCampaignActionDeps
): Promise<WizardActionResult<{ id: string }>> {
  try {
    const { clonedCampaignId } = await deps.runClone(sourceCampaignId);

    if (deps.revalidate) {
      deps.revalidate();
    } else {
      revalidatePath('/campaigns');
      revalidatePath('/campaigns/managed');
      revalidatePath('/dashboard');
    }

    return { success: true, data: { id: clonedCampaignId } };
  } catch (err: unknown) {
    if (err instanceof AuthenticationError) {
      return {
        success: false,
        errorCode: 'ERR_UNAUTHORIZED',
        error: err.message,
      };
    }
    if (err instanceof AuthorizationError) {
      return {
        success: false,
        errorCode: 'ERR_FORBIDDEN',
        error: err.message,
      };
    }
    if (err instanceof NotFoundError) {
      return {
        success: false,
        errorCode: 'ERR_NOT_FOUND',
        error: err.message,
      };
    }
    if (err instanceof BusinessRuleError) {
      return {
        success: false,
        errorCode: err.code || 'ERR_BUSINESS_RULE',
        error: err.message,
      };
    }

    const formatted = formatActionError(err, 'Lỗi khi sao chép chiến dịch');
    return {
      success: false,
      errorCode: formatted.errorCode,
      error: formatted.error,
    };
  }
}

// 16. Sao chép khung chiến dịch (Starter+)
export async function cloneCampaignAction(
  sourceCampaignId: string
): Promise<WizardActionResult<{ id: string }>> {
  return cloneCampaignActionWithDeps(sourceCampaignId, {
    runClone: (id) => cloneCampaignUseCase(id),
  });
}

export interface CreateCampaignFromAiDraftActionDeps {
  runCreate: (payload: AiDraftSubmitInput) => Promise<{ campaignId: string }>;
  revalidate?: () => void;
}

export async function createCampaignFromAiDraftActionWithDeps(
  payload: AiDraftSubmitInput,
  deps: CreateCampaignFromAiDraftActionDeps
): Promise<WizardActionResult<{ id: string }>> {
  try {
    const { campaignId } = await deps.runCreate(payload);

    if (deps.revalidate) {
      deps.revalidate();
    } else {
      revalidatePath('/campaigns');
      revalidatePath('/campaigns/managed');
      revalidatePath('/dashboard');
    }

    return { success: true, data: { id: campaignId } };
  } catch (err: unknown) {
    if (err instanceof AuthenticationError) {
      return {
        success: false,
        errorCode: 'ERR_UNAUTHORIZED',
        error: err.message,
      };
    }
    if (err instanceof AuthorizationError) {
      return {
        success: false,
        errorCode: 'ERR_FORBIDDEN',
        error: err.message,
      };
    }
    return formatActionError(err, 'Lỗi khi tạo chiến dịch từ AI Brief');
  }
}

// 17. Tạo chiến dịch nháp hàng loạt từ AI Brief (Pro)
export async function createCampaignFromAiDraftAction(
  payload: AiDraftSubmitInput
): Promise<WizardActionResult<{ id: string }>> {
  return createCampaignFromAiDraftActionWithDeps(payload, {
    runCreate: (input) => createCampaignFromAiDraftUseCase(input),
  });
}

