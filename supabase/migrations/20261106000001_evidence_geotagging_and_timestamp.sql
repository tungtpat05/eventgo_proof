-- ============================================================================
-- Migration: Add Geotagging and Capture Timestamp to Evidence
-- Description: Adds latitude, longitude, location_accuracy, and captured_at
-- to the evidence table, and updates submit_evidence RPC procedure.
-- ============================================================================

-- 1. Add geotagging & timestamp columns to evidence table
ALTER TABLE public.evidence
    ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS location_accuracy DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS captured_at TIMESTAMPTZ DEFAULT NOW();

-- 2. Index for queries by captured_at
CREATE INDEX IF NOT EXISTS idx_evidence_captured_at ON public.evidence(captured_at DESC);

-- 3. Update submit_evidence RPC to store coordinates and capture timestamp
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
    submission_id UUID;
    photo JSONB;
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

    -- Tạo hoặc cập nhật submission (UPSERT theo booth_id + checklist_item_id)
    INSERT INTO submissions (
        booth_id, checklist_item_id, status, notes, submitted_by, submitted_at, updated_at
    ) VALUES (
        p_booth_id, p_checklist_item_id, 'SUBMITTED', p_notes, current_user_id, NOW(), NOW()
    )
    ON CONFLICT (booth_id, checklist_item_id) DO UPDATE SET
        status = 'SUBMITTED',
        notes = EXCLUDED.notes,
        submitted_by = current_user_id,
        submitted_at = NOW(),
        updated_at = NOW()
    RETURNING id INTO submission_id;

    -- Tự động gán approver cho submission nếu chưa có
    PERFORM public.assign_submission_approver(submission_id, p_booth_id);

    -- Xóa ảnh cũ nếu có (trong trường hợp chụp lại / resubmit)
    DELETE FROM evidence WHERE evidence.submission_id = submission_id;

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
            submission_id,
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

