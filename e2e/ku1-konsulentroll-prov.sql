-- Prov för KU1 (godkann_konsulentroll). Allt rullas tillbaka.
--   npx supabase db query --linked --yes -f e2e/ku1-konsulentroll-prov.sql --output table
-- Förväntat: en rad "OK". Provet gör om demokonton inne i transaktionen.
BEGIN;
-- Provorganisation som inte är demo.
INSERT INTO organizations (id, name, kind, is_demo) VALUES
  ('99999999-9999-4999-8999-999999999901', 'KU1-prov', 'kommun', false),
  ('99999999-9999-4999-8999-999999999902', 'KU1-prov företag', 'arbetsgivare', false);

CREATE TEMP TABLE ku1_kontroll (steg text) ON COMMIT DROP;
GRANT INSERT, SELECT ON ku1_kontroll TO authenticated;

DO $$
DECLARE
  k constant uuid := '44444444-4444-4444-8444-000000000005';  -- Peter, demodeltagare
  org constant uuid := '99999999-9999-4999-8999-999999999901';
  foretag constant uuid := '99999999-9999-4999-8999-999999999902';
  kv record;
  svar boolean;
  nekad boolean;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', k, 'role', 'authenticated')::text, true);
  DELETE FROM organization_members WHERE user_id = k;

  -- fall: 1 deltagare i org, 2 utan medlemskap, 3 företag, 4 demo
  FOR i IN 1..4 LOOP
    DELETE FROM organization_members WHERE user_id = k;
    IF i = 1 THEN INSERT INTO organization_members (org_id, user_id, role) VALUES (org, k, 'konsulent');
    ELSE
      DELETE FROM consultant_participants WHERE participant_id = k;
      UPDATE profiles SET consultant_id = NULL WHERE id = k;
    END IF;
    IF i = 3 THEN INSERT INTO organization_members (org_id, user_id, role) VALUES (foretag, k, 'arbetsgivare'); END IF;
    IF i = 4 THEN INSERT INTO organization_members (org_id, user_id, role) VALUES ('44444444-4444-4444-8444-444444444444', k, 'konsulent'); END IF;
    nekad := false;
    BEGIN
      PERFORM public.godkann_konsulentroll();
    EXCEPTION WHEN insufficient_privilege THEN nekad := true;
    END;
    IF NOT nekad THEN RAISE EXCEPTION 'fall % släpptes igenom', i; END IF;
  END LOOP;

  -- 5: ADMIN rörs inte
  DELETE FROM organization_members WHERE user_id = k;
  INSERT INTO organization_members (org_id, user_id, role) VALUES (org, k, 'konsulent');
  UPDATE profiles SET role = 'ADMIN', roles = ARRAY['ADMIN'], active_role = 'ADMIN' WHERE id = k;
  SELECT public.godkann_konsulentroll() INTO svar;
  SELECT role, roles INTO kv FROM profiles WHERE id = k;
  IF svar OR kv.role <> 'ADMIN' OR 'CONSULTANT' = ANY (kv.roles) THEN RAISE EXCEPTION 'ADMIN ändrades'; END IF;

  -- 6: vanligt konto med personalroll går igenom, och bara till CONSULTANT
  UPDATE profiles SET role = 'USER', roles = NULL, active_role = NULL WHERE id = k;
  SELECT public.godkann_konsulentroll() INTO svar;
  SELECT role, roles, active_role INTO kv FROM profiles WHERE id = k;
  IF NOT svar OR kv.role <> 'CONSULTANT' OR kv.roles <> ARRAY['USER','CONSULTANT'] OR kv.active_role <> 'CONSULTANT' THEN
    RAISE EXCEPTION 'medlemmen fick inte konsulentrollen: %', kv;
  END IF;
  IF has_function_privilege('anon', 'public.godkann_konsulentroll()', 'execute') THEN RAISE EXCEPTION 'anon når funktionen'; END IF;
END $$;
SELECT 'OK' AS resultat;
ROLLBACK;
