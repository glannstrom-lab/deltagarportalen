-- KÖRD i prod 2026-12-28 (Mikaels ja). Texten nedan skrevs före körningen.
--
-- Problem: check_role_change_allowed kontrollerade bara new_role i admin-grenen.
-- En ADMIN kunde sätta roles = '{SUPERADMIN}' eller active_role = 'SUPERADMIN'
-- på någon annan.
--
-- Ändring (bara grenen för andras profiler, egna ändringar är oförändrade):
--   · SUPERADMIN: allt, som förut.
--   · ADMIN: får inte ge ADMIN/SUPERADMIN i role, roles eller active_role.
--   · ADMIN: får inte ändra ett konto som redan har ADMIN/SUPERADMIN.
--     Det är en skärpning utöver roles-hålet (degradering var möjlig förut).
--   · Adminpanelens byten till USER/CONSULTANT ({USER} / {USER,CONSULTANT},
--     active_role NULL) fungerar som förut.
-- Signaturen är oförändrad, så policyer och grants ligger kvar.
--
-- Körs: npx supabase db query --linked -f supabase/migrations/20261228_rollbyte_admin_hela_roles.sql
-- Prov efteråt: npx supabase db query --linked -f e2e/rollbyte-admin-prov.sql --output table
--
-- Verifiera:
--   select pg_get_functiondef('public.check_role_change_allowed(uuid,text,text[],text)'::regprocedure)
--          like '%COALESCE(new_roles%';                                                     -> t
--   select has_function_privilege('anon','public.check_role_change_allowed(uuid,text,text[],text)','execute'); -> f
--
-- Återställning (definitionen i prod 2026-12-28):
/*
CREATE OR REPLACE FUNCTION public.check_role_change_allowed(user_id uuid, new_role text, new_roles text[], new_active_role text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_record RECORD;
  my_role TEXT;
BEGIN
  -- Get current values
  SELECT role, roles, active_role INTO current_record
  FROM profiles WHERE id = user_id;

  -- Get the role of the user making the change
  SELECT role INTO my_role FROM profiles WHERE id = auth.uid();

  -- If updating own profile
  IF user_id = auth.uid() THEN
    -- Users cannot change their own role or roles array
    IF new_role IS DISTINCT FROM current_record.role THEN
      RETURN FALSE;
    END IF;
    IF new_roles IS DISTINCT FROM current_record.roles THEN
      RETURN FALSE;
    END IF;
    -- active_role can be changed but must be in user's roles array
    IF new_active_role IS NOT NULL AND new_active_role != ALL(COALESCE(current_record.roles, ARRAY[current_record.role])) THEN
      RETURN FALSE;
    END IF;
    RETURN TRUE;
  END IF;

  -- For other users, check admin permissions
  IF my_role NOT IN ('ADMIN', 'SUPERADMIN') THEN
    RETURN FALSE;
  END IF;

  -- ADMIN cannot assign ADMIN or SUPERADMIN
  IF my_role = 'ADMIN' AND new_role IN ('ADMIN', 'SUPERADMIN') THEN
    RETURN FALSE;
  END IF;

  -- Only SUPERADMIN can assign SUPERADMIN
  IF new_role = 'SUPERADMIN' AND my_role != 'SUPERADMIN' THEN
    RETURN FALSE;
  END IF;

  RETURN TRUE;
END;
$function$;
*/

BEGIN;

CREATE OR REPLACE FUNCTION public.check_role_change_allowed(user_id uuid, new_role text, new_roles text[], new_active_role text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_record RECORD;
  my_role TEXT;
BEGIN
  -- Get current values
  SELECT role, roles, active_role INTO current_record
  FROM profiles WHERE id = user_id;

  -- Get the role of the user making the change
  SELECT role INTO my_role FROM profiles WHERE id = auth.uid();

  -- If updating own profile
  IF user_id = auth.uid() THEN
    -- Users cannot change their own role or roles array
    IF new_role IS DISTINCT FROM current_record.role THEN
      RETURN FALSE;
    END IF;
    IF new_roles IS DISTINCT FROM current_record.roles THEN
      RETURN FALSE;
    END IF;
    -- active_role can be changed but must be in user's roles array
    IF new_active_role IS NOT NULL AND new_active_role != ALL(COALESCE(current_record.roles, ARRAY[current_record.role])) THEN
      RETURN FALSE;
    END IF;
    RETURN TRUE;
  END IF;

  -- Någon annans profil. SUPERADMIN får allt.
  IF my_role = 'SUPERADMIN' THEN
    RETURN TRUE;
  END IF;

  IF my_role IS DISTINCT FROM 'ADMIN' THEN
    RETURN FALSE;
  END IF;

  -- ADMIN får inte röra ett konto som redan är ADMIN eller SUPERADMIN. Utan den
  -- raden kunde en ADMIN degradera en SUPERADMIN (new_role = 'USER').
  IF current_record.role IN ('ADMIN', 'SUPERADMIN')
     OR COALESCE(current_record.roles, '{}') && ARRAY['ADMIN', 'SUPERADMIN'] THEN
    RETURN FALSE;
  END IF;

  -- ADMIN får inte ge ADMIN eller SUPERADMIN, varken i role, roles eller active_role.
  IF new_role IN ('ADMIN', 'SUPERADMIN')
     OR COALESCE(new_roles, '{}') && ARRAY['ADMIN', 'SUPERADMIN']
     OR COALESCE(new_active_role, '') IN ('ADMIN', 'SUPERADMIN') THEN
    RETURN FALSE;
  END IF;

  RETURN TRUE;
END;
$function$;

REVOKE ALL ON FUNCTION public.check_role_change_allowed(uuid, text, text[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_role_change_allowed(uuid, text, text[], text) TO authenticated, service_role;

COMMIT;
