import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { SupabaseSystemAdminRepository } from '@/infrastructure/repositories/supabase-system-admin-repository';
import { SupabaseSubscriptionRepository } from '@/infrastructure/repositories/supabase-subscription-repository';
import { SupabaseTransactionRepository } from '@/infrastructure/repositories/supabase-transaction-repository';
import { createServerSupabaseClient, createAdminSupabaseClient } from '@/infrastructure/supabase/server';
import {
  CampaignStatus,
  PaymentGatewayProvider,
  SubscriptionPlanTier,
  SubscriptionStatus,
  TransactionStatus,
} from '@/domain/enums';
import { PlanConfig, SystemAdminInvite, Transaction, UserProfile } from '@/domain/entities';
import { env } from '@/config/env';
import { Database } from '@/types/database.types';

const adminRepo = new SupabaseSystemAdminRepository();
const subRepo = new SupabaseSubscriptionRepository();
const txnRepo = new SupabaseTransactionRepository();

type ChecklistTemplateRow = Database['public']['Tables']['checklist_templates']['Row'];
type ChecklistTemplateItemRow = Database['public']['Tables']['checklist_template_items']['Row'];

export interface RecentTransaction {
  id: string;
  transactionCode: string;
  amount: number;
  currency: string;
  status: TransactionStatus;
  plan: SubscriptionPlanTier;
  provider: PaymentGatewayProvider;
  createdAt: Date;
  customerName: string;
  customerEmail: string;
}

export interface MonthlyRevenueItem {
  month: string;
  fullMonthName: string;
  amount: number;
  count: number;
  height: string;
  isCurrent: boolean;
}

export interface AdminOverviewData {
  totalUsers: number;
  activeCampaigns: number;
  activeSubscriptions: number;
  paidSubscriptions: number;
  totalRevenue: number;
  recentTransactions: RecentTransaction[];
  planDistribution: {
    free: number;
    starter: number;
    pro: number;
  };
  monthlyRevenue: MonthlyRevenueItem[];
  revenueGrowthRate: number;
  currentMonthLabel: string;
}

export interface UserSubItem {
  userId: string;
  fullName: string;
  email: string;
  plan: SubscriptionPlanTier;
  status: SubscriptionStatus;
  expiresAt: Date | null;
  createdAt: string;
}

export interface ExtendedTransaction extends Transaction {
  userFullName: string;
  userEmail: string;
}

export interface ChecklistTemplateWithItems extends ChecklistTemplateRow {
  items: ChecklistTemplateItemRow[];
}

export interface PaymentGatewayConfigData {
  beneficiaryBank: {
    bankName: string;
    bankBin: string;
    accountNumber: string;
    accountName: string;
    transferSyntaxPrefix: string;
    branch: string;
  };
  payos: {
    isConfigured: boolean;
    maskedClientId: string;
    hasApiKey: boolean;
    hasChecksumKey: boolean;
    webhookUrl: string;
    gatewayName: string;
  };
  isReadonly: boolean;
}

async function getAdminClient() {
  try {
    return createAdminSupabaseClient();
  } catch {
    return await createServerSupabaseClient();
  }
}

export async function assertSystemAdmin(): Promise<UserProfile> {
  const session = await getCurrentUserSession();
  if (!session?.user) {
    throw new Error('Yêu cầu đăng nhập trước khi thực hiện thao tác quản trị.');
  }
  if (!session.user.isSystemAdmin) {
    throw new Error('Yêu cầu quyền Quản trị viên hệ thống (403 Forbidden).');
  }
  return session.user;
}

export async function fetchAdminOverviewData(): Promise<AdminOverviewData> {
  await assertSystemAdmin();
  const supabase = await getAdminClient();

  const [
    { count: totalUsers },
    { count: activeCampaigns },
    { transactions },
    { subscriptions },
    { data: profiles },
  ] = await Promise.all([
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('campaigns').select('*', { count: 'exact', head: true }).eq('status', CampaignStatus.ACTIVE),
    txnRepo.getAllSummaries({ limit: 50 }),
    subRepo.getAll(),
    supabase.from('profiles').select('id, full_name, email'),
  ]);

  const profileMap = new Map((profiles || []).map((p) => [p.id, p]));

  const successfulTxns = transactions.filter((t) => t.status === TransactionStatus.SUCCESS);
  const totalRevenue = successfulTxns.reduce((sum, t) => sum + t.amount, 0);

  const recentTransactions: RecentTransaction[] = transactions.slice(0, 6).map((t) => ({
    id: t.id,
    transactionCode: t.transactionCode,
    amount: t.amount,
    currency: t.currency,
    status: t.status,
    plan: t.plan,
    provider: t.provider,
    createdAt: t.createdAt,
    customerName: profileMap.get(t.userId)?.full_name || 'Khách hàng',
    customerEmail: profileMap.get(t.userId)?.email || '',
  }));

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const monthlyRevenue = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(currentYear, currentMonth - i, 1);
    const yr = d.getFullYear();
    const mo = d.getMonth();
    const monthKey = `T${mo + 1}`;
    const fullMonthName = `Tháng ${mo + 1}/${yr}`;

    const monthTxns = successfulTxns.filter((t) => {
      const dt = new Date(t.createdAt);
      return dt.getFullYear() === yr && dt.getMonth() === mo;
    });

    const amount = monthTxns.reduce((sum, t) => sum + t.amount, 0);

    monthlyRevenue.push({
      month: monthKey,
      fullMonthName,
      amount,
      count: monthTxns.length,
      isCurrent: i === 0,
    });
  }

  const maxMonthAmount = Math.max(...monthlyRevenue.map((m) => m.amount), 0);
  const monthlyRevenueWithHeight: MonthlyRevenueItem[] = monthlyRevenue.map((m) => ({
    ...m,
    height:
      maxMonthAmount > 0
        ? `${Math.max(6, Math.round((m.amount / maxMonthAmount) * 100))}%`
        : '4px',
  }));

  const curMonthAmount = monthlyRevenue[5].amount;
  const prevMonthAmount = monthlyRevenue[4].amount;
  let revenueGrowthRate = 0;
  if (prevMonthAmount > 0) {
    revenueGrowthRate = Math.round(((curMonthAmount - prevMonthAmount) / prevMonthAmount) * 100);
  } else if (curMonthAmount > 0) {
    revenueGrowthRate = 100;
  }

  const starterCount = subscriptions.filter((s) => s.plan === SubscriptionPlanTier.STARTER).length;
  const proCount = subscriptions.filter((s) => s.plan === SubscriptionPlanTier.PRO).length;
  const explicitFreeCount = subscriptions.filter((s) => s.plan === SubscriptionPlanTier.FREE).length;
  const totalProfilesCount = totalUsers || (profiles || []).length;
  const freeCount = Math.max(explicitFreeCount, Math.max(0, totalProfilesCount - starterCount - proCount));

  const activeSubscriptions = subscriptions.filter(
    (s) => s.status === SubscriptionStatus.ACTIVE
  ).length;
  const paidSubscriptions = subscriptions.filter(
    (s) => s.status === SubscriptionStatus.ACTIVE && s.plan !== SubscriptionPlanTier.FREE
  ).length;

  return {
    totalUsers: totalUsers || 0,
    activeCampaigns: activeCampaigns || 0,
    activeSubscriptions,
    paidSubscriptions,
    totalRevenue,
    recentTransactions,
    planDistribution: {
      free: freeCount,
      starter: starterCount,
      pro: proCount,
    },
    monthlyRevenue: monthlyRevenueWithHeight,
    revenueGrowthRate,
    currentMonthLabel: `Tháng ${currentMonth + 1}/${currentYear}`,
  };
}

export async function fetchAdminMembersAndInvitesData(): Promise<{
  admins: UserProfile[];
  invites: SystemAdminInvite[];
}> {
  await assertSystemAdmin();
  const [admins, invites] = await Promise.all([
    adminRepo.getAdmins(),
    adminRepo.getInvites(),
  ]);
  return { admins, invites };
}

export async function fetchAdminSubscriptionsData(): Promise<{
  users: UserSubItem[];
  planConfigs: PlanConfig[];
}> {
  await assertSystemAdmin();
  const supabase = await getAdminClient();

  const [{ data: profiles }, { subscriptions }, planConfigs] = await Promise.all([
    supabase.from('profiles').select('id, full_name, email, created_at'),
    subRepo.getAll(),
    subRepo.getPlanConfigs(),
  ]);

  const subMap = new Map(subscriptions.map((s) => [s.userId, s]));
  const profileMap = new Map((profiles || []).map((p) => [p.id, p]));

  const allUserIds = new Set([
    ...(profiles || []).map((p) => p.id),
    ...subscriptions.map((s) => s.userId),
  ]);

  const users: UserSubItem[] = Array.from(allUserIds).map((userId) => {
    const profile = profileMap.get(userId);
    const sub = subMap.get(userId);
    return {
      userId,
      fullName: profile?.full_name || 'Khách hàng',
      email: profile?.email || 'Chưa rõ email',
      plan: sub?.plan || SubscriptionPlanTier.FREE,
      status: sub?.status || SubscriptionStatus.ACTIVE,
      expiresAt: sub?.expiresAt || null,
      createdAt: profile?.created_at || new Date().toISOString(),
    };
  });

  return { users, planConfigs };
}

export async function fetchAdminTransactionsData(): Promise<ExtendedTransaction[]> {
  await assertSystemAdmin();
  const supabase = await getAdminClient();

  const [{ transactions }, { data: profiles }] = await Promise.all([
    txnRepo.getAllSummaries({ limit: 50 }),
    supabase.from('profiles').select('id, full_name, email'),
  ]);

  const profileMap = new Map((profiles || []).map((p) => [p.id, p]));

  return transactions.map((t) => ({
    ...t,
    userFullName: profileMap.get(t.userId)?.full_name || 'Người dùng',
    userEmail: profileMap.get(t.userId)?.email || 'Chưa rõ',
  }));
}

export async function fetchAdminChecklistTemplatesData(): Promise<ChecklistTemplateWithItems[]> {
  await assertSystemAdmin();
  const supabase = await createServerSupabaseClient();

  const [{ data: templates, error: tErr }, { data: items, error: iErr }] = await Promise.all([
    supabase.from('checklist_templates').select('*').order('created_at', { ascending: false }),
    supabase.from('checklist_template_items').select('*').order('order_index', { ascending: true }),
  ]);

  if (tErr) throw new Error(tErr.message);
  if (iErr) throw new Error(iErr.message);

  const itemsMap = new Map<string, ChecklistTemplateItemRow[]>();
  (items || []).forEach((item) => {
    const list = itemsMap.get(item.template_id) || [];
    list.push(item);
    itemsMap.set(item.template_id, list);
  });

  return (templates || []).map((t) => ({
    ...t,
    items: itemsMap.get(t.id) || [],
  }));
}

export async function fetchAdminPlanConfigsData(): Promise<PlanConfig[]> {
  await assertSystemAdmin();
  return subRepo.getPlanConfigs();
}

export async function fetchPaymentGatewayConfigData(): Promise<PaymentGatewayConfigData> {
  await assertSystemAdmin();
  const { getPayOSBeneficiaryConfig, checkPayOSConfigured } = await import(
    '@/infrastructure/payos/payos-client'
  );
  const beneficiary = getPayOSBeneficiaryConfig();
  const isConfigured = checkPayOSConfigured();

  const clientId = process.env.PAYOS_CLIENT_ID || '';
  const maskedClientId =
    clientId.length > 8
      ? `${clientId.slice(0, 4)}••••••••${clientId.slice(-4)}`
      : clientId
      ? '••••••••'
      : 'Chưa thiết lập';

  return {
    beneficiaryBank: {
      bankName: beneficiary.bankName || '—',
      bankBin: beneficiary.bankBin || '—',
      accountNumber: beneficiary.accountNumber || '—',
      accountName: beneficiary.accountName || '—',
      transferSyntaxPrefix: 'EVENTGO',
      branch: beneficiary.bankName || '—',
    },
    payos: {
      isConfigured,
      maskedClientId,
      hasApiKey: Boolean(process.env.PAYOS_API_KEY),
      hasChecksumKey: Boolean(process.env.PAYOS_CHECKSUM_KEY),
      webhookUrl: `${env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/webhooks/payos`,
      gatewayName: 'PayOS VietQR Napas 24/7',
    },
    isReadonly: true,
  };
}
