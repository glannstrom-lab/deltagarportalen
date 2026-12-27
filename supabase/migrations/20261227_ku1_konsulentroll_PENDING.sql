-- PENDING — INTE KÖRD. Kräver Mikaels ja (KU1, projektgenomgången 2026-12-27).
--
-- Problem: chefen kan lägga till ett befintligt konto i organisationen, men kontot
-- behåller rollen USER och får därför ingen konsulentvy. I dag finns ingen väg
-- för det kontot utom att någon ändrar i databasen för hand.
--
-- Förslag: medlemmen SJÄLV godkänner konsulentrollen. Funktionen nedan har inga
-- parametrar, så ingen kan peka på någon annan eller välja roll.
--
-- Säkerhetsresonemang:
--   · Bara det egna kontot (auth.uid()). Chefen kan inte anropa den åt någon
--     annan: medgivandet är att personen själv anropar.
--   · Rollen är konstanten 'CONSULTANT'. ADMIN och SUPERADMIN kan varken ges
--     eller ändras: bara konton med role = 'USER' rörs.
--   · Kräver ett medlemskap i en kommun/leverantör som inte är demo, med en
--     personalroll. Medlemskap skapas bara av chef/admin eller superadmin.
--     Företagskontots kontaktpersoner (rollen arbetsgivare) omfattas inte.
--   · Ett konto som är deltagare hos en konsulent nekas. En deltagare ska inte
--     bli personal på samma konto.
--   · Ingen ny makt för chefen: hen kan redan i dag ge en NY adress
--     konsulentrollen genom kolleginbjudan.
--   · Rollbytet loggas av triggern audit_profile_changes.
--   · SECURITY DEFINER behövs eftersom ingen får ändra sin egen roll genom RLS
--     (check_role_change_allowed). anon revokeras uttryckligen.
--
-- Att göra innan körning:
--   · Torrkör i en återrullad transaktion (deltagare, ADMIN, demo, företag, utan
--     medlemskap ska alla nekas).
--   · lint:grants har ett fryst tak för authenticated — den här funktionen höjer
--     det med ett. Besluta medvetet, kör sedan grants:refresh och schema:refresh.
--   · Bygg knappen "Ja, ge mig konsulentvyn" för medlemmen (saknas i klienten).

BEGIN;

CREATE OR REPLACE FUNCTION public.godkann_konsulentroll()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  caller uuid := auth.uid();
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Inte inloggad' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM organization_members m
    JOIN organizations o ON o.id = m.org_id
    WHERE m.user_id = caller
      AND m.role IN ('handlaggare', 'konsulent', 'chef', 'admin')
      AND o.kind <> 'arbetsgivare'
      AND NOT coalesce(o.is_demo, false)
  ) THEN
    RAISE EXCEPTION 'Kontot är inte personal i någon organisation' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM profiles p WHERE p.id = caller AND p.consultant_id IS NOT NULL)
     OR EXISTS (SELECT 1 FROM consultant_participants cp WHERE cp.participant_id = caller) THEN
    RAISE EXCEPTION 'Kontot är kopplat som deltagare. Använd ett annat konto för arbetet.' USING ERRCODE = '42501';
  END IF;

  UPDATE profiles
  SET role = 'CONSULTANT',
      roles = CASE
        WHEN 'CONSULTANT' = ANY (coalesce(roles, ARRAY[role])) THEN roles
        ELSE array_append(coalesce(roles, ARRAY[role]), 'CONSULTANT')
      END,
      active_role = 'CONSULTANT'
  WHERE id = caller AND role = 'USER';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.godkann_konsulentroll() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.godkann_konsulentroll() TO authenticated;

COMMIT;
