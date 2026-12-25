-- Allow ON DELETE CASCADE on campaign_members when the parent campaign row
-- itself is deleted (e.g., clone rollback or full campaign deletion), while
-- still preventing removal/demotion of the last active MANAGER on live campaigns.

CREATE OR REPLACE FUNCTION public.protect_last_campaign_manager()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    remaining_managers INT;
BEGIN
    IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM campaigns WHERE id = OLD.campaign_id) THEN
        RETURN OLD;
    END IF;

    IF OLD.role = 'MANAGER' AND OLD.status = 'ACTIVE'
       AND (
           TG_OP = 'DELETE'
           OR NEW.role <> 'MANAGER'
           OR NEW.status <> 'ACTIVE'
       ) THEN
        PERFORM 1 FROM campaigns WHERE id = OLD.campaign_id FOR UPDATE;

        SELECT COUNT(*) INTO remaining_managers
        FROM campaign_members
        WHERE campaign_id = OLD.campaign_id
          AND role = 'MANAGER'
          AND status = 'ACTIVE'
          AND id <> OLD.id;

        IF remaining_managers = 0 THEN
            RAISE EXCEPTION 'Campaign must retain at least one active manager';
        END IF;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$;
