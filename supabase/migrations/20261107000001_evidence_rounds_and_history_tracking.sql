-- ============================================================================
-- Migration: 20261107000001_evidence_rounds_and_history_tracking.sql
-- Description: Bổ sung current_round cho submissions và round_number cho evidence.
-- Bảo lưu 100% bằng chứng lịch sử qua các lần chụp (không xóa ảnh cũ),
-- phân tách rõ ràng ảnh giữa các đợt nộp khi bị yêu cầu chụp lại.
-- ============================================================================

-- 1. Bổ sung current_round vào bảng submissions
ALTER TABLE public.submissions
    ADD COLUMN IF NOT EXISTS current_round INT NOT NULL DEFAULT 1;

-- 2. Bổ sung round_number vào bảng evidence
ALTER TABLE public.evidence
    ADD COLUMN IF NOT EXISTS round_number INT NOT NULL DEFAULT 1;

-- 3. Tạo index phục vụ truy vấn ảnh theo đợt
CREATE INDEX IF NOT EXISTS idx_evidence_submission_round ON public.evidence(submission_id, round_number DESC);

-- 4. Cập nhật RPC submit_evidence: Tăng round_number khi nộp lại sau khi bị yêu cầu sửa đổi, bảo tồn ảnh cũ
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
    existing_status submission_status;
    existing_round INT;
    target_round INT := 1;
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

    -- Kiểm tra submission hiện có
    SELECT s.id, s.status, COALESCE(s.current_round, 1)
    INTO v_submission_id, existing_status, existing_round
    FROM submissions s
    WHERE s.booth_id = p_booth_id AND s.checklist_item_id = p_checklist_item_id;

    IF v_submission_id IS NOT NULL THEN
        IF existing_status = 'APPROVED' THEN
            RAISE EXCEPTION 'Tiêu chí này đã được duyệt đạt, không thể nộp lại.';
        ELSIF existing_status = 'NEEDS_REVISION' THEN
            -- Đã từng bị yêu cầu sửa -> Tăng vòng nộp mới (Lần 2, Lần 3...)
            target_round := existing_round + 1;
        ELSE
            -- Đang chờ duyệt (SUBMITTED) hoặc nháp -> giữ nguyên vòng hiện tại
            target_round := existing_round;
            -- Chỉ làm sạch ảnh của chính vòng hiện tại nếu nộp đè
            DELETE FROM evidence e WHERE e.submission_id = v_submission_id AND e.round_number = target_round;
        END IF;

        UPDATE submissions SET
            status = 'SUBMITTED',
            current_round = target_round,
            notes = p_notes,
            assigned_approver_member_id = COALESCE(submissions.assigned_approver_member_id, target_approver_member_id),
            submitted_by = current_user_id,
            submitted_at = NOW(),
            updated_at = NOW()
        WHERE submissions.id = v_submission_id;
    ELSE
        target_round := 1;
        INSERT INTO submissions (
            booth_id, checklist_item_id, assigned_approver_member_id, current_round, status, notes, submitted_by, submitted_at, updated_at
        ) VALUES (
            p_booth_id, p_checklist_item_id, target_approver_member_id, 1, 'SUBMITTED', p_notes, current_user_id, NOW(), NOW()
        )
        RETURNING id INTO v_submission_id;
    END IF;

    -- Chèn các ảnh bằng chứng mới kèm round_number, tọa độ GPS và thời điểm chụp
    FOR photo IN SELECT * FROM jsonb_array_elements(p_photos) LOOP
        INSERT INTO evidence (
            submission_id,
            round_number,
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
            target_round,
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

    RETURN v_submission_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_evidence(UUID, UUID, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_evidence(UUID, UUID, TEXT, JSONB) TO authenticated;
