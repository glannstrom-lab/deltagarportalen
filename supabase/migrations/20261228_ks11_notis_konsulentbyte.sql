-- KS11 (2026-12-28, Mikaels ja). Notisen vid konsulentbyte sa "du får en fråga … du
-- bestämmer", men den nya konsulenten har läsrätt direkt (KS2b/KS3). Bara notistexten
-- ändras. Funktionerna är i övrigt identiska med pg_get_functiondef i prod 2026-12-28.
-- CREATE OR REPLACE behåller grants.
BEGIN;

CREATE OR REPLACE FUNCTION public.organization_handover_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  caller uuid := auth.uid();
  caller_role text;
  flyttade int := 0;
  r record;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Inte inloggad' USING ERRCODE = '42501';
  END IF;
  IF NEW.org_id IS NULL OR NEW.from_consultant_id IS NULL OR NEW.to_consultant_id IS NULL THEN
    RAISE EXCEPTION 'Organisation, från-konsulent och till-konsulent krävs' USING ERRCODE = '22023';
  END IF;
  IF NEW.from_consultant_id = NEW.to_consultant_id THEN
    RAISE EXCEPTION 'Från- och till-konsulent är samma person' USING ERRCODE = '22023';
  END IF;

  SELECT m.role INTO caller_role FROM organization_members m
  WHERE m.org_id = NEW.org_id AND m.user_id = caller;
  -- KF11 (2026-10-18): chef/admin kräver tvåstegsinloggning (aal2), utom i demoorganisationer.
  IF caller_role IN ('chef', 'admin') AND coalesce(auth.jwt()->>'aal', '') <> 'aal2'
     AND NOT EXISTS (SELECT 1 FROM organizations o WHERE o.id = NEW.org_id AND o.is_demo) THEN
    RAISE EXCEPTION 'Tvåstegsinloggning krävs för att överlämna deltagare' USING ERRCODE = '42501';
  END IF;
  IF caller_role IS NULL OR caller_role NOT IN ('chef', 'admin') THEN
    RAISE EXCEPTION 'Bara chef eller administratör i organisationen får överlämna deltagare' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = NEW.org_id AND m.user_id = NEW.from_consultant_id) THEN
    RAISE EXCEPTION 'Konsulenten som lämnar över är inte medlem i organisationen' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = NEW.org_id AND m.user_id = NEW.to_consultant_id AND m.role IN ('konsulent', 'chef', 'admin')) THEN
    RAISE EXCEPTION 'Mottagaren måste vara arbetskonsulent, chef eller administratör i organisationen' USING ERRCODE = '42501';
  END IF;

  FOR r IN SELECT cp.id, cp.participant_id FROM consultant_participants cp WHERE cp.consultant_id = NEW.from_consultant_id LOOP
    IF EXISTS (SELECT 1 FROM consultant_participants x WHERE x.consultant_id = NEW.to_consultant_id AND x.participant_id = r.participant_id) THEN
      -- Mottagaren har redan relationen: släpp den gamla raden i stället för dubblett.
      DELETE FROM consultant_participants WHERE id = r.id;
    ELSE
      UPDATE consultant_participants
      SET consultant_id = NEW.to_consultant_id, assigned_by = caller, assigned_at = now()
      WHERE id = r.id;
    END IF;
    UPDATE profiles SET consultant_id = NEW.to_consultant_id
    WHERE id = r.participant_id AND consultant_id = NEW.from_consultant_id;
    UPDATE activity_plans SET consultant_id = NEW.to_consultant_id
    WHERE participant_id = r.participant_id AND consultant_id = NEW.from_consultant_id AND status <> 'ended';
    INSERT INTO notifications (user_id, type, title, message, action_url, data)
    VALUES (
      r.participant_id, 'system', 'Du har fått en ny konsulent',
      'Din tidigare konsulent har lämnat över till en kollega. Den nya konsulenten kan redan nu se de uppgifter som din förra konsulent kunde se. Vill du inte det? Då kan du säga upp kopplingen under Min konsulent.',
      '/my-consultant', jsonb_build_object('from', NEW.from_consultant_id, 'to', NEW.to_consultant_id)
    );
    flyttade := flyttade + 1;
  END LOOP;

  NEW.antal_deltagare := flyttade;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.overlamna_deltagare(p_org_id uuid, p_participant_id uuid, p_from_consultant_id uuid, p_to_consultant_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  caller uuid := auth.uid();
  caller_role text;
  cp_id uuid;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Inte inloggad' USING ERRCODE = '42501';
  END IF;
  IF p_org_id IS NULL OR p_participant_id IS NULL OR p_from_consultant_id IS NULL OR p_to_consultant_id IS NULL THEN
    RAISE EXCEPTION 'Organisation, deltagare, från-konsulent och till-konsulent krävs' USING ERRCODE = '22023';
  END IF;
  IF p_from_consultant_id = p_to_consultant_id THEN
    RAISE EXCEPTION 'Från- och till-konsulent är samma person' USING ERRCODE = '22023';
  END IF;

  SELECT m.role INTO caller_role FROM organization_members m
  WHERE m.org_id = p_org_id AND m.user_id = caller;
  -- KF11 (2026-10-18): chef/admin kräver tvåstegsinloggning (aal2), utom i demoorganisationer.
  IF caller_role IN ('chef', 'admin') AND coalesce(auth.jwt()->>'aal', '') <> 'aal2'
     AND NOT EXISTS (SELECT 1 FROM organizations o WHERE o.id = p_org_id AND o.is_demo) THEN
    RAISE EXCEPTION 'Tvåstegsinloggning krävs för att överlämna deltagare' USING ERRCODE = '42501';
  END IF;
  IF caller_role IS NULL OR caller_role NOT IN ('chef', 'admin') THEN
    RAISE EXCEPTION 'Bara chef eller administratör i organisationen får överlämna deltagare' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = p_org_id AND m.user_id = p_from_consultant_id) THEN
    RAISE EXCEPTION 'Konsulenten som lämnar över är inte medlem i organisationen' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM organization_members m WHERE m.org_id = p_org_id AND m.user_id = p_to_consultant_id AND m.role IN ('konsulent', 'chef', 'admin')) THEN
    RAISE EXCEPTION 'Mottagaren måste vara arbetskonsulent, chef eller administratör i organisationen' USING ERRCODE = '42501';
  END IF;

  SELECT cp.id INTO cp_id FROM consultant_participants cp
  WHERE cp.consultant_id = p_from_consultant_id AND cp.participant_id = p_participant_id;
  IF cp_id IS NULL THEN
    RAISE EXCEPTION 'Deltagaren tillhör inte konsulenten som lämnar över' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM consultant_participants x WHERE x.consultant_id = p_to_consultant_id AND x.participant_id = p_participant_id) THEN
    DELETE FROM consultant_participants WHERE id = cp_id;
  ELSE
    UPDATE consultant_participants
    SET consultant_id = p_to_consultant_id, assigned_by = caller, assigned_at = now()
    WHERE id = cp_id;
  END IF;
  UPDATE profiles SET consultant_id = p_to_consultant_id
  WHERE id = p_participant_id AND consultant_id = p_from_consultant_id;
  UPDATE activity_plans SET consultant_id = p_to_consultant_id
  WHERE participant_id = p_participant_id AND consultant_id = p_from_consultant_id AND status <> 'ended';
  INSERT INTO notifications (user_id, type, title, message, action_url, data)
  VALUES (
    p_participant_id, 'system', 'Du har fått en ny konsulent',
    'Din tidigare konsulent har lämnat över till en kollega. Den nya konsulenten kan redan nu se de uppgifter som din förra konsulent kunde se. Vill du inte det? Då kan du säga upp kopplingen under Min konsulent.',
    '/my-consultant', jsonb_build_object('from', p_from_consultant_id, 'to', p_to_consultant_id)
  );
  RETURN 1;
END;
$function$;

COMMIT;
