-- ============================================================================
-- Migration: 20261224000001_audit_p0_security_and_activation.sql
-- Description:
--   1. Đồng bộ trigger public.validate_campaign_activation() với luồng phân công
--      nhân sự đang chờ xác nhận (pending invite) giống check_campaign_activation_readiness:
--      chỉ chặn kích hoạt khi booth chưa có cả *_member_id lẫn *_invite_id.
--   2. Khóa quyền ghi/sửa trực tiếp bảng public.transactions từ client SDK bằng cách
--      gỡ bỏ các policy INSERT/UPDATE cho role authenticated thông thường, chỉ giữ
--      quyền SELECT giao dịch của chính mình và toàn quyền cho System Admin / service_role.
-- ============================================================================

-- 1. Đồng bộ validate_campaign_activation() với pending invites
-- Lưu ý: trg_validate_campaign_activation trên bảng campaigns (BEFORE UPDATE OF status)
-- đã trỏ tới public.validate_campaign_activation(), nên CREATE OR REPLACE FUNCTION
-- tự động có hiệu lực mà không cần drop/recreate trigger.
CREATE OR REPLACE FUNCTION public.validate_campaign_activation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    loc_count INT;
    empty_loc_name TEXT;
    empty_booth_name TEXT;
    unassigned_supervisor_booth TEXT;
    unassigned_approver_booth TEXT;
BEGIN
    -- Chỉ kiểm tra khi trạng thái chuyển sang ACTIVE
    IF NEW.status = 'ACTIVE' AND (OLD.status IS DISTINCT FROM 'ACTIVE') THEN
        -- 1. Phải có ít nhất 1 địa điểm
        SELECT COUNT(*) INTO loc_count FROM locations WHERE campaign_id = NEW.id;
        IF loc_count = 0 THEN
            RAISE EXCEPTION 'Không thể kích hoạt: Chiến dịch cần có ít nhất 1 địa điểm triển khai.';
        END IF;

        -- 2. Mọi địa điểm phải có ít nhất 1 gian hàng (booth)
        SELECT l.name INTO empty_loc_name
        FROM locations l
        LEFT JOIN booths b ON b.location_id = l.id
        WHERE l.campaign_id = NEW.id
        GROUP BY l.id, l.name
        HAVING COUNT(b.id) = 0
        LIMIT 1;

        IF empty_loc_name IS NOT NULL THEN
            RAISE EXCEPTION 'Không thể kích hoạt: Địa điểm "%" chưa có gian hàng (booth) nào.', empty_loc_name;
        END IF;

        -- 3. Mọi gian hàng phải có ít nhất 1 tiêu chí checklist
        SELECT b.name INTO empty_booth_name
        FROM booths b
        JOIN locations l ON l.id = b.location_id
        LEFT JOIN checklist_items ci ON ci.booth_id = b.id
        WHERE l.campaign_id = NEW.id
        GROUP BY b.id, b.name
        HAVING COUNT(ci.id) = 0
        LIMIT 1;

        IF empty_booth_name IS NOT NULL THEN
            RAISE EXCEPTION 'Không thể kích hoạt: Gian hàng "%" chưa có tiêu chí checklist nào.', empty_booth_name;
        END IF;

        -- 4. Mọi gian hàng phải được phân công Supervisor (cho phép pending invite)
        -- Cho phép kích hoạt nếu đã gán supervisor_member_id HOẶC supervisor_invite_id;
        -- chỉ chặn khi cả hai cột đều NULL để nhất quán với check_campaign_activation_readiness.
        SELECT b.name INTO unassigned_supervisor_booth
        FROM booths b
        JOIN locations l ON l.id = b.location_id
        LEFT JOIN booth_supervisor_assignments bsa ON bsa.booth_id = b.id
        WHERE l.campaign_id = NEW.id
          AND bsa.supervisor_member_id IS NULL
          AND bsa.supervisor_invite_id IS NULL
        LIMIT 1;

        IF unassigned_supervisor_booth IS NOT NULL THEN
            RAISE EXCEPTION 'Không thể kích hoạt: Gian hàng "%" chưa được phân công Giám sát viên (Supervisor).', unassigned_supervisor_booth;
        END IF;

        -- 5. Mọi gian hàng phải được phân công Approver (cho phép pending invite)
        -- Cho phép kích hoạt nếu đã gán approver_member_id HOẶC approver_invite_id;
        -- chỉ chặn khi cả hai cột đều NULL để nhất quán với check_campaign_activation_readiness.
        SELECT b.name INTO unassigned_approver_booth
        FROM booths b
        JOIN locations l ON l.id = b.location_id
        LEFT JOIN booth_approver_assignments baa ON baa.booth_id = b.id
        WHERE l.campaign_id = NEW.id
          AND baa.approver_member_id IS NULL
          AND baa.approver_invite_id IS NULL
        LIMIT 1;

        IF unassigned_approver_booth IS NOT NULL THEN
            RAISE EXCEPTION 'Không thể kích hoạt: Gian hàng "%" chưa được phân công Người phê duyệt (Approver).', unassigned_approver_booth;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- 2. Khóa RLS ghi/sửa trên public.transactions đối với client SDK
-- Việc tạo và cập nhật giao dịch thanh toán chỉ được phép thực hiện qua server-side
-- (createAdminSupabaseClient / webhook handler) hoặc System Admin.
-- Giữ nguyên policy "Users can view own transactions" (SELECT) và
-- "System Admins full access to transactions" (ALL).
DROP POLICY IF EXISTS "Users can update own transactions" ON public.transactions;
DROP POLICY IF EXISTS "Users can insert own transactions" ON public.transactions;
