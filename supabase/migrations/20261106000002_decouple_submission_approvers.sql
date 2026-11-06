-- ============================================================================
-- Migration: 20261106000002_decouple_submission_approvers.sql
-- Description: Cho phép nộp bằng chứng khi Approver chưa kích hoạt tài khoản
-- hoặc chưa đăng nhập. Phân tách hoàn toàn trách nhiệm giữa Supervisor và Approver.
-- ============================================================================

-- 1. Cho phép assigned_approver_member_id trong submissions nhận giá trị NULL
ALTER TABLE public.submissions ALTER COLUMN assigned_approver_member_id DROP NOT NULL;

-- 2. Cập nhật Trigger validate_submission_approver(): chỉ kiểm tra nếu assigned_approver_member_id có giá trị
CREATE OR REPLACE FUNCTION public.validate_submission_approver()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.assigned_approver_member_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1
            FROM booths b
            JOIN locations l ON l.id = b.location_id
            JOIN campaign_members cm ON cm.id = NEW.assigned_approver_member_id
            WHERE b.id = NEW.booth_id
              AND cm.campaign_id = l.campaign_id
              AND cm.role = 'APPROVER'
              AND cm.status = 'ACTIVE'
        ) THEN
            RAISE EXCEPTION 'Submission approver must be an active approver member of the campaign containing this booth';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- 3. Cập nhật RPC submit_evidence: tự động gán approver active nếu có, nếu chưa có thì lưu NULL và không chặn
CREATE OR REPLACE FUNCTION public.submit_evidence(
    p_booth_id UUID,
    p_checklist_item_id UUID,
    p_notes TEXT,
    p_photos JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    current_user_id UUID;
    v_submission_id UUID;
    photo JSONB;
    target_approver_member_id UUID;
BEGIN
    current_user_id := auth.uid();
    IF current_user_id IS NULL THEN
        RAISE EXCEPTION 'Chưa đăng nhập.' USING ERRCODE = '42501';
    END IF;

    -- Kiểm tra quyền: chỉ supervisor phụ trách booth mới được nộp
    IF NOT public.is_booth_supervisor(p_booth_id) THEN
        RAISE EXCEPTION 'Bạn không có quyền nộp bằng chứng cho gian hàng này.' USING ERRCODE = '42501';
    END IF;

    -- Kiểm tra photos không rỗng
    IF p_photos IS NULL OR jsonb_array_length(p_photos) = 0 THEN
        RAISE EXCEPTION 'Vui lòng đính kèm ít nhất 1 ảnh bằng chứng.' USING ERRCODE = '22023';
    END IF;

    -- Tìm active approver được gán trực tiếp cho booth (nếu có)
    SELECT baa.approver_member_id INTO target_approver_member_id
    FROM booth_approver_assignments baa
    JOIN campaign_members cm ON cm.id = baa.approver_member_id
    WHERE baa.booth_id = p_booth_id
      AND cm.status = 'ACTIVE'
      AND cm.role = 'APPROVER';

    -- Tạo hoặc cập nhật submission (UPSERT theo booth_id + checklist_item_id)
    INSERT INTO submissions (
        booth_id, checklist_item_id, assigned_approver_member_id, status, notes, submitted_by, submitted_at, updated_at
    ) VALUES (
        p_booth_id, p_checklist_item_id, target_approver_member_id, 'SUBMITTED', p_notes, current_user_id, NOW(), NOW()
    )
    ON CONFLICT (booth_id, checklist_item_id) DO UPDATE SET
        status = 'SUBMITTED',
        notes = EXCLUDED.notes,
        assigned_approver_member_id = COALESCE(submissions.assigned_approver_member_id, EXCLUDED.assigned_approver_member_id, target_approver_member_id),
        submitted_by = current_user_id,
        submitted_at = NOW(),
        updated_at = NOW()
    RETURNING id INTO v_submission_id;

    -- Xóa ảnh cũ nếu có (trong trường hợp chụp lại / resubmit)
    DELETE FROM evidence e WHERE e.submission_id = v_submission_id;

    -- Chèn các ảnh bằng chứng mới kèm tọa độ GPS và thời điểm chụp
    FOR photo IN SELECT * FROM jsonb_array_elements(p_photos) LOOP
        INSERT INTO evidence (
            submission_id,
            image_url,
            thumbnail_url,
            cloudinary_public_id,
            uploaded_by,
            latitude,
            longitude,
            location_accuracy,
            captured_at
        ) VALUES (
            v_submission_id,
            photo ->> 'imageUrl',
            NULLIF(photo ->> 'thumbnailUrl', ''),
            photo ->> 'cloudinaryPublicId',
            current_user_id,
            NULLIF(photo ->> 'latitude', '')::DOUBLE PRECISION,
            NULLIF(photo ->> 'longitude', '')::DOUBLE PRECISION,
            NULLIF(photo ->> 'locationAccuracy', '')::DOUBLE PRECISION,
            COALESCE(NULLIF(photo ->> 'capturedAt', '')::TIMESTAMPTZ, NOW())
        );
    END LOOP;

    RETURN submission_id;
END;
$$;

-- 4. Cập nhật accept_pending_campaign_invites: tự động gán approver cho các bài nộp tồn đọng khi người duyệt chấp nhận mời
CREATE OR REPLACE FUNCTION public.accept_pending_campaign_invites()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    current_user_id UUID := auth.uid();
    current_email TEXT := LOWER(COALESCE(auth.jwt() ->> 'email', ''));
    accepted_count INTEGER := 0;
    invite_record RECORD;
    new_member_id UUID;
BEGIN
    IF current_user_id IS NULL OR current_email = '' THEN
        RAISE EXCEPTION 'Authentication with a verified email is required';
    END IF;

    FOR invite_record IN
        SELECT * FROM campaign_invites
        WHERE LOWER(email) = current_email
          AND status = 'PENDING'
          AND (expires_at IS NULL OR expires_at > NOW())
        FOR UPDATE
    LOOP
        INSERT INTO campaign_members (campaign_id, user_id, role, status, assigned_by)
        VALUES (invite_record.campaign_id, current_user_id, invite_record.role, 'ACTIVE', invite_record.invited_by)
        ON CONFLICT (campaign_id, user_id) DO UPDATE SET
            role = CASE
                WHEN campaign_members.status = 'REVOKED' THEN EXCLUDED.role
                ELSE campaign_members.role
            END,
            status = 'ACTIVE',
            revoked_by = NULL,
            revoked_at = NULL,
            assigned_by = EXCLUDED.assigned_by
        RETURNING id INTO new_member_id;

        -- Tự động chuyển tất cả các Booth được phân công cho invite này sang member chính thức
        IF new_member_id IS NOT NULL THEN
            UPDATE booth_supervisor_assignments
            SET supervisor_member_id = new_member_id, supervisor_invite_id = NULL
            WHERE supervisor_invite_id = invite_record.id;

            UPDATE booth_approver_assignments
            SET approver_member_id = new_member_id, approver_invite_id = NULL
            WHERE approver_invite_id = invite_record.id;

            -- Tự động gán approver cho các submissions đang chờ duyệt của các booth vừa được bàn giao
            UPDATE submissions s
            SET assigned_approver_member_id = new_member_id,
                updated_at = NOW()
            FROM booth_approver_assignments baa
            WHERE baa.booth_id = s.booth_id
              AND baa.approver_member_id = new_member_id
              AND s.assigned_approver_member_id IS NULL;
        END IF;

        UPDATE campaign_invites
        SET status = 'ACCEPTED', accepted_by = current_user_id, updated_at = NOW()
        WHERE id = invite_record.id;

        accepted_count := accepted_count + 1;
    END LOOP;

    RETURN accepted_count;
END;
$$;

-- 5. Cập nhật is_submission_approver để hỗ trợ cả Approver theo booth và Manager
CREATE OR REPLACE FUNCTION public.is_submission_approver(target_submission_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM submissions s
        JOIN booths b ON b.id = s.booth_id
        JOIN locations l ON l.id = b.location_id
        LEFT JOIN campaign_members cm ON cm.id = s.assigned_approver_member_id
        LEFT JOIN booth_approver_assignments baa ON baa.booth_id = b.id
        LEFT JOIN campaign_members baa_cm ON baa_cm.id = baa.approver_member_id
        WHERE s.id = target_submission_id
          AND (
              -- Là approver được phân công trên submission và đang ACTIVE
              (cm.user_id = auth.uid() AND cm.role = 'APPROVER' AND cm.status = 'ACTIVE')
              -- HOẶC là approver được phân công trên booth và đang ACTIVE
              OR (baa_cm.user_id = auth.uid() AND baa_cm.role = 'APPROVER' AND baa_cm.status = 'ACTIVE')
              -- HOẶC là Manager của chiến dịch
              OR public.is_campaign_manager(l.campaign_id)
          )
    );
$$;

-- 6. Cập nhật can_view_submission để đảm bảo quyền xem xuyên suốt
CREATE OR REPLACE FUNCTION public.can_view_submission(target_submission_id UUID, target_booth_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM booths b
        JOIN locations l ON l.id = b.location_id
        WHERE b.id = target_booth_id
          AND (
              public.is_campaign_manager(l.campaign_id)
              OR public.is_booth_supervisor(b.id)
              OR public.is_booth_approver(b.id)
          )
    )
    OR public.is_submission_approver(target_submission_id);
$$;

REVOKE ALL ON FUNCTION public.submit_evidence(UUID, UUID, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_evidence(UUID, UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_submission_approver(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_view_submission(UUID, UUID) TO authenticated, service_role;

