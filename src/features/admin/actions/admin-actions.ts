'use server';

import { SupabaseSystemAdminRepository } from '@/infrastructure/repositories/supabase-system-admin-repository';
import { SupabaseSubscriptionRepository } from '@/infrastructure/repositories/supabase-subscription-repository';
import { SupabaseTransactionRepository } from '@/infrastructure/repositories/supabase-transaction-repository';
import { createServerSupabaseClient } from '@/infrastructure/supabase/server';
import {
  reviewManualTransactionWithDeps,
  type ManualTransactionDecision,
} from '../lib/manual-transaction-review';
import {
  SubscriptionPlanTier,
  SubscriptionStatus,
  ChecklistCategory,
} from '@/domain/enums';
import { PlanConfig } from '@/domain/entities';
import { revalidatePath } from 'next/cache';
import { sendAdminInviteEmail, isMailConfigured } from '@/infrastructure/services/email-service';
import { env } from '@/config/env';
import {
  assertSystemAdmin,
  fetchAdminOverviewData,
  fetchAdminMembersAndInvitesData,
  fetchAdminSubscriptionsData,
  fetchAdminTransactionsData,
  fetchAdminChecklistTemplatesData,
  fetchAdminPlanConfigsData,
  fetchPaymentGatewayConfigData,
  type AdminOverviewData,
  type UserSubItem,
  type ExtendedTransaction,
  type ChecklistTemplateWithItems,
  type PaymentGatewayConfigData,
} from '../queries/admin-queries';

const adminRepo = new SupabaseSystemAdminRepository();
const subRepo = new SupabaseSubscriptionRepository();
const txnRepo = new SupabaseTransactionRepository();

// 1. Dashboard Overview
export async function getAdminOverviewAction(): Promise<AdminOverviewData> {
  const overview = await fetchAdminOverviewData();
  return {
    ...overview,
    paidSubscriptions: overview.paidSubscriptions,
  };
}

// 2. Admins & Invites
export async function getAdminsAction() {
  return fetchAdminMembersAndInvitesData();
}

export async function inviteAdminAction(email: string) {
  const currentUser = await assertSystemAdmin();
  const invite = await adminRepo.createInvite(email, currentUser.id);

  const inviteLink = `${env.NEXT_PUBLIC_APP_URL}/auth/invite?email=${encodeURIComponent(invite.email)}&type=admin`;
  let emailSent = false;
  let emailError: string | null = null;

  try {
    if (isMailConfigured()) {
      await sendAdminInviteEmail({
        to: invite.email,
        inviterName: currentUser.fullName || currentUser.email || 'Quản trị viên',
        inviteLink,
      });
      emailSent = true;
    } else {
      emailError = 'Chưa cấu hình SMTP_USER và SMTP_PASSWORD trong file .env.local';
    }
  } catch (err: unknown) {
    console.error('Lỗi gửi email mời admin:', err);
    emailError =
      err instanceof Error
        ? err.message
        : 'Không thể kết nối đến máy chủ gửi email Google SMTP.';
  }

  revalidatePath('/admin/admins');
  return {
    ...invite,
    inviteLink,
    emailSent,
    emailError,
  };
}

export async function resendAdminInviteEmailAction(inviteId: string) {
  const currentUser = await assertSystemAdmin();
  const invites = await adminRepo.getInvites();
  const invite = invites.find((i) => i.id === inviteId);
  if (!invite) {
    throw new Error('Không tìm thấy thông tin lời mời.');
  }

  const inviteLink = `${env.NEXT_PUBLIC_APP_URL}/auth/invite?email=${encodeURIComponent(invite.email)}&type=admin`;
  await sendAdminInviteEmail({
    to: invite.email,
    inviterName: currentUser.fullName || currentUser.email || 'Quản trị viên',
    inviteLink,
  });

  return { success: true, inviteLink };
}

export async function revokeAdminAction(userId: string) {
  const currentUser = await assertSystemAdmin();
  if (currentUser.id === userId) {
    throw new Error('Bạn không thể tự thu hồi quyền Admin của chính mình.');
  }
  await adminRepo.revokeAdminRole(userId);
  revalidatePath('/admin/admins');
  return { success: true };
}

export async function revokeInviteAction(inviteId: string) {
  await assertSystemAdmin();
  await adminRepo.revokeInvite(inviteId);
  revalidatePath('/admin/admins');
  return { success: true };
}

// 3. Subscriptions Management
export async function getAdminSubscriptionsAction(): Promise<UserSubItem[]> {
  const { users } = await fetchAdminSubscriptionsData();
  return users;
}

export async function manualUpdateSubscriptionAction(
  userId: string,
  plan: SubscriptionPlanTier,
  daysValid: number = 30
) {
  await assertSystemAdmin();
  const expiresAt =
    plan === SubscriptionPlanTier.FREE
      ? null
      : new Date(Date.now() + daysValid * 24 * 60 * 60 * 1000);

  const updated = await subRepo.upsert({
    userId,
    plan,
    status: SubscriptionStatus.ACTIVE,
    expiresAt,
  });

  revalidatePath('/admin/subscriptions');
  revalidatePath('/settings/billing');
  return updated;
}

export async function batchUpdateSubscriptionsAction(
  userIds: string[],
  plan: SubscriptionPlanTier,
  daysValid: number = 30
) {
  await assertSystemAdmin();
  const expiresAt =
    plan === SubscriptionPlanTier.FREE
      ? null
      : new Date(Date.now() + daysValid * 24 * 60 * 60 * 1000);

  await Promise.all(
    userIds.map((userId) =>
      subRepo.upsert({
        userId,
        plan,
        status: SubscriptionStatus.ACTIVE,
        expiresAt,
      })
    )
  );

  revalidatePath('/admin/subscriptions');
  revalidatePath('/settings/billing');
  return { success: true, count: userIds.length };
}

// 4. Transactions Management
export async function getAdminTransactionsAction(): Promise<ExtendedTransaction[]> {
  return fetchAdminTransactionsData();
}

export async function reviewManualTransactionAction(
  transactionId: string,
  decision: ManualTransactionDecision,
  notes?: string
) {
  const result = await reviewManualTransactionWithDeps(
    { transactionId, decision, notes },
    {
      assertAdmin: assertSystemAdmin,
      txnRepo,
      subRepo,
    }
  );

  revalidatePath('/admin/transactions');
  revalidatePath('/admin/subscriptions');
  revalidatePath('/admin/dashboard');
  revalidatePath('/settings/billing');
  revalidatePath('/campaigns');
  revalidatePath('/campaigns/managed');

  return result;
}

// 5. Checklist Templates
export async function getChecklistTemplatesAction(): Promise<ChecklistTemplateWithItems[]> {
  return fetchAdminChecklistTemplatesData();
}

export async function createChecklistTemplateAction(params: {
  name: string;
  code: string;
  description?: string;
  category: ChecklistCategory;
  items: Array<{
    title: string;
    description?: string;
    category: ChecklistCategory;
    isRequired: boolean;
  }>;
}) {
  await assertSystemAdmin();
  const supabase = await createServerSupabaseClient();

  const { data: template, error: tErr } = await supabase
    .from('checklist_templates')
    .insert({
      name: params.name,
      code: params.code.toUpperCase().trim(),
      description: params.description || null,
      category: params.category,
      is_active: true,
    })
    .select('*')
    .single();

  if (tErr) throw new Error(`Lỗi tạo mẫu: ${tErr.message}`);

  if (params.items && params.items.length > 0) {
    const rows = params.items.map((item, index) => ({
      template_id: template.id,
      title: item.title,
      description: item.description || null,
      category: item.category,
      is_required: item.isRequired,
      order_index: index,
    }));

    const { error: iErr } = await supabase.from('checklist_template_items').insert(rows);
    if (iErr) throw new Error(`Lỗi tạo tiêu chí: ${iErr.message}`);
  }

  revalidatePath('/admin/templates');
  return template;
}

export async function deleteChecklistTemplateAction(templateId: string) {
  await assertSystemAdmin();
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from('checklist_templates').delete().eq('id', templateId);
  if (error) throw new Error(error.message);
  revalidatePath('/admin/templates');
  return { success: true };
}

// 6. Plan Configurations Management
export async function getAdminPlanConfigsAction(): Promise<PlanConfig[]> {
  return fetchAdminPlanConfigsData();
}

export async function updateAdminPlanConfigAction(
  tier: SubscriptionPlanTier,
  data: {
    name?: string;
    priceMonthlyVnd?: number;
    maxActiveCampaigns?: number;
    description?: string;
    features?: string[];
    isPopular?: boolean;
    isActive?: boolean;
  }
): Promise<PlanConfig> {
  await assertSystemAdmin();

  if (data.priceMonthlyVnd !== undefined && data.priceMonthlyVnd < 0) {
    throw new Error('Giá niêm yết không được âm.');
  }

  if (data.maxActiveCampaigns !== undefined && data.maxActiveCampaigns < 1) {
    throw new Error('Hạn mức chiến dịch tối thiểu là 1.');
  }

  const updated = await subRepo.updatePlanConfig(tier, data);

  revalidatePath('/');
  revalidatePath('/admin/subscriptions');
  revalidatePath('/admin/plans');
  revalidatePath('/settings/billing');
  revalidatePath('/campaigns/new');

  return updated;
}

// 7. Payment Gateway & Bank Beneficiary Info (Readonly)
export async function getPaymentGatewayConfigAction(): Promise<PaymentGatewayConfigData> {
  return fetchPaymentGatewayConfigData();
}
