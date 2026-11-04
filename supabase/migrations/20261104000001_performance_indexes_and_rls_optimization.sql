-- ============================================================================
-- Migration: Tối ưu hóa hiệu năng Database — Bổ sung Index và InitPlan RLS
-- ============================================================================

-- 1. Bổ sung index cho các khóa ngoại và cột lọc thường xuyên bị thiếu
CREATE INDEX IF NOT EXISTS idx_booth_supervisor_booth_id 
ON public.booth_supervisor_assignments(booth_id);

CREATE INDEX IF NOT EXISTS idx_booth_approver_booth_id 
ON public.booth_approver_assignments(booth_id);

CREATE INDEX IF NOT EXISTS idx_campaign_invites_campaign_status 
ON public.campaign_invites(campaign_id, status);

CREATE INDEX IF NOT EXISTS idx_submissions_booth_id_created 
ON public.submissions(booth_id, created_at DESC);

-- 2. Tối ưu hàm is_campaign_manager với InitPlan (select auth.uid())
CREATE OR REPLACE FUNCTION public.is_campaign_manager(target_campaign_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.campaign_members
        WHERE campaign_id = target_campaign_id
          AND user_id = (select auth.uid())
          AND role = 'MANAGER'
          AND status = 'ACTIVE'
    );
$$;

-- 3. Tối ưu hàm is_location_manager với InitPlan (select auth.uid())
CREATE OR REPLACE FUNCTION public.is_location_manager(target_location_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.locations l
        JOIN public.campaign_members cm ON cm.campaign_id = l.campaign_id
        WHERE l.id = target_location_id
          AND cm.user_id = (select auth.uid())
          AND cm.role = 'MANAGER'
          AND cm.status = 'ACTIVE'
    );
$$;

-- 4. Tối ưu RLS Policies trên bảng campaigns
DROP POLICY IF EXISTS "Authenticated users can create campaigns" ON public.campaigns;
CREATE POLICY "Authenticated users can create campaigns"
ON public.campaigns FOR INSERT
TO authenticated
WITH CHECK (created_by = (select auth.uid()));

DROP POLICY IF EXISTS "Assigned users can view campaigns" ON public.campaigns;
CREATE POLICY "Assigned users can view campaigns"
ON public.campaigns FOR SELECT
TO authenticated
USING (created_by = (select auth.uid()) OR public.can_access_campaign(id));

-- 5. Tối ưu RLS Policies trên bảng campaign_members
DROP POLICY IF EXISTS "Managers can add campaign members" ON public.campaign_members;
CREATE POLICY "Managers can add campaign members"
ON public.campaign_members FOR INSERT
TO authenticated
WITH CHECK (
    public.is_campaign_manager(campaign_id)
    OR EXISTS (
        SELECT 1 FROM public.campaigns
        WHERE id = campaign_members.campaign_id
          AND created_by = (select auth.uid())
    )
);

DROP POLICY IF EXISTS "Users can view members of their campaigns" ON public.campaign_members;
CREATE POLICY "Users can view members of their campaigns"
ON public.campaign_members FOR SELECT
TO authenticated
USING (
    user_id = (select auth.uid())
    OR public.is_campaign_member(campaign_id)
);

-- Cấp quyền thực thi
GRANT EXECUTE ON FUNCTION public.is_campaign_manager(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_location_manager(UUID) TO authenticated, service_role;

