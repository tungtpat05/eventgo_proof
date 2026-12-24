import { CampaignStatus } from '@/domain/enums';
import { BusinessRuleError, NotFoundError } from '@/domain/errors';
import type { PlanConfig, Subscription } from '@/domain/entities';
import { requireCampaignManager } from '@/application/authorization/campaign-access';
import { computeUserSubscriptionSummary } from '@/application/use-cases/subscriptions/subscription-summary';
import { SupabaseSubscriptionRepository } from '@/infrastructure/repositories/supabase-subscription-repository';
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/infrastructure/supabase/server';
import {
  validateCampaignActivationUseCase,
  type ActivationReadinessResult,
} from './validate-campaign-activation';

export interface CampaignActivationRecord {
  id: string;
  createdBy: string | null;
  status: CampaignStatus;
}

export interface ActivateCampaignDeps {
  requireManager?: (campaignId: string) => Promise<unknown>;
  getCampaignForActivation?: (campaignId: string) => Promise<CampaignActivationRecord | null>;
  countActiveCampaigns?: (ownerId: string) => Promise<number>;
  getUserSubscription?: (ownerId: string) => Promise<Subscription | null>;
  getPlanConfigs?: () => Promise<PlanConfig[]>;
  validateReadiness?: (campaignId: string) => Promise<ActivationReadinessResult>;
  activateCampaignStatus?: (campaignId: string) => Promise<void>;
  nowMs?: () => number;
}

async function defaultGetCampaignForActivation(
  campaignId: string
): Promise<CampaignActivationRecord | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('campaigns')
    .select('id, created_by, status')
    .eq('id', campaignId)
    .maybeSingle();

  if (error) {
    throw new Error(`Không thể tải thông tin chiến dịch: ${error.message}`);
  }
  if (!data) return null;

  return {
    id: data.id,
    createdBy: data.created_by,
    status: data.status as CampaignStatus,
  };
}

async function defaultCountActiveCampaigns(ownerId: string): Promise<number> {
  const adminClient = createAdminSupabaseClient();
  const { count, error } = await adminClient
    .from('campaigns')
    .select('*', { count: 'exact', head: true })
    .eq('created_by', ownerId)
    .eq('status', CampaignStatus.ACTIVE);

  if (error) {
    throw new Error(`Không thể kiểm tra hạn mức chiến dịch đang hoạt động: ${error.message}`);
  }

  return count ?? 0;
}

async function defaultActivateCampaignStatus(campaignId: string): Promise<void> {
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from('campaigns')
    .update({
      status: CampaignStatus.ACTIVE,
      updated_at: new Date().toISOString(),
    })
    .eq('id', campaignId);

  if (error) {
    throw new Error(`Kích hoạt chiến dịch thất bại: ${error.message}`);
  }
}

export async function activateCampaignUseCase(
  campaignId: string,
  deps: ActivateCampaignDeps = {}
): Promise<void> {
  const subRepo =
    !deps.getUserSubscription || !deps.getPlanConfigs
      ? new SupabaseSubscriptionRepository()
      : null;

  const requireManager = deps.requireManager ?? requireCampaignManager;
  const getCampaignForActivation =
    deps.getCampaignForActivation ?? defaultGetCampaignForActivation;
  const countActiveCampaigns = deps.countActiveCampaigns ?? defaultCountActiveCampaigns;
  const getUserSubscription =
    deps.getUserSubscription ?? ((ownerId: string) => subRepo!.getByUserId(ownerId));
  const getPlanConfigs = deps.getPlanConfigs ?? (() => subRepo!.getPlanConfigs());
  const validateReadiness = deps.validateReadiness ?? validateCampaignActivationUseCase;
  const activateCampaignStatus = deps.activateCampaignStatus ?? defaultActivateCampaignStatus;
  const nowMs = deps.nowMs ?? Date.now;

  // 1. Xác minh quyền Quản lý chiến dịch
  await requireManager(campaignId);

  // 2. Tải thông tin chiến dịch
  const campaign = await getCampaignForActivation(campaignId);
  if (!campaign) {
    throw new NotFoundError('Chiến dịch', campaignId);
  }

  // 3. Kiểm tra hạn mức chiến dịch đang hoạt động theo chủ sở hữu (nếu chưa ở trạng thái ACTIVE)
  if (campaign.status !== CampaignStatus.ACTIVE && campaign.createdBy) {
    const [ownerSub, activeCount, planConfigs] = await Promise.all([
      getUserSubscription(campaign.createdBy),
      countActiveCampaigns(campaign.createdBy),
      getPlanConfigs(),
    ]);

    const summary = computeUserSubscriptionSummary(ownerSub, activeCount, planConfigs, nowMs());
    if (!summary.canCreateCampaign) {
      throw new BusinessRuleError(
        `Tài khoản chủ sở hữu đã đạt giới hạn ${summary.planConfig.maxActiveCampaigns} chiến dịch đang hoạt động của gói ${summary.planConfig.name}. Vui lòng nâng cấp gói đăng ký hoặc chuyển các chiến dịch cũ sang trạng thái Hoàn thành trước khi kích hoạt.`,
        'ERR_QUOTA_EXCEEDED'
      );
    }
  }

  // 4. Kiểm tra toàn bộ điều kiện sẵn sàng kích hoạt
  const readiness = await validateReadiness(campaignId);
  if (!readiness.canActivate) {
    throw new BusinessRuleError(
      `Chiến dịch chưa đủ điều kiện kích hoạt:\n- ${readiness.errors.join('\n- ')}`
    );
  }

  // 5. Chuyển trạng thái sang ACTIVE
  await activateCampaignStatus(campaignId);
}
