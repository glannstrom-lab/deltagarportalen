-- Prov: körs EFTER 20261228_rollbyte_admin_hela_roles.sql.
-- Prod har ingen ADMIN, så provet gör om demokonton till ADMIN och SUPERADMIN
-- inne i transaktionen. Allt rullas tillbaka.
--   npx supabase db query --linked -f e2e/rollbyte-admin-prov.sql --output table
-- Förväntat: en rad "OK". Ett fel = ett rollbyte släpps igenom eller ett tillåtet stoppas.
BEGIN;
-- aktören (blir ADMIN, sedan SUPERADMIN): demoleverantörens konsulent
UPDATE profiles SET role = 'ADMIN', roles = ARRAY['USER','CONSULTANT','ADMIN'], active_role = NULL
 WHERE id = '44444444-4444-4444-8444-000000000001';
-- ett skyddat målkonto: demokommunens handläggare som SUPERADMIN
UPDATE profiles SET role = 'SUPERADMIN', roles = ARRAY['SUPERADMIN'], active_role = NULL
 WHERE id = '55555555-5555-4555-8555-000000000002';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-000000000001","role":"authenticated","aal":"aal2"}', true);

DO $$
DECLARE
  mal constant uuid := '22222222-2222-4222-8222-000000000003';  -- Omar, USER
  skyddad constant uuid := '55555555-5555-4555-8555-000000000002';
  sats text;
  n int;
BEGIN
  -- ska stoppas för ADMIN (42501)
  FOREACH sats IN ARRAY ARRAY[
    format('UPDATE profiles SET roles = ARRAY[''USER'',''SUPERADMIN''] WHERE id = %L', mal),
    format('UPDATE profiles SET roles = ARRAY[''USER'',''ADMIN''] WHERE id = %L', mal),
    format('UPDATE profiles SET active_role = ''SUPERADMIN'' WHERE id = %L', mal),
    format('UPDATE profiles SET role = ''ADMIN'' WHERE id = %L', mal),
    format('UPDATE profiles SET role = ''USER'', roles = ARRAY[''USER''] WHERE id = %L', skyddad)
  ] LOOP
    BEGIN
      EXECUTE sats;
      GET DIAGNOSTICS n = ROW_COUNT;
      -- noll rader räknas inte som stoppat: då har provet inte prövat policyn
      RAISE EXCEPTION 'ADMIN släpptes igenom (% rader): %', n, sats;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;

  -- adminpanelens vanliga byten ska gå igenom
  UPDATE profiles SET role = 'CONSULTANT', roles = ARRAY['USER','CONSULTANT'], active_role = NULL WHERE id = mal;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'ADMIN kunde inte göra till konsulent (% rader)', n; END IF;
  UPDATE profiles SET role = 'USER', roles = ARRAY['USER'], active_role = NULL WHERE id = mal;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'ADMIN kunde inte göra till deltagare (% rader)', n; END IF;
END $$;

RESET ROLE;
UPDATE profiles SET role = 'SUPERADMIN', roles = ARRAY['USER','CONSULTANT','ADMIN','SUPERADMIN']
 WHERE id = '44444444-4444-4444-8444-000000000001';
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  n int;
BEGIN
  UPDATE profiles SET role = 'ADMIN', roles = ARRAY['USER','CONSULTANT','ADMIN'], active_role = NULL
   WHERE id = '22222222-2222-4222-8222-000000000003';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'SUPERADMIN kunde inte göra till admin (% rader)', n; END IF;
  UPDATE profiles SET role = 'USER', roles = ARRAY['USER'] WHERE id = '55555555-5555-4555-8555-000000000002';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'SUPERADMIN kunde inte degradera (% rader)', n; END IF;
END $$;

SELECT 'OK' AS resultat;
ROLLBACK;
