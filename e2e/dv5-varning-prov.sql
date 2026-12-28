-- Prov för DV5. Allt rullas tillbaka. Förväntat: en rad "OK".
--   npx supabase db query --linked --yes -f e2e/dv5-varning-prov.sql --output table
-- Använder fem demokonton (Demoleverantören + ett demokommunkonto) inne i transaktionen.
BEGIN;
DO $$
DECLARE
  ovarnad constant uuid := '44444444-4444-4444-8444-000000000002';
  farsk   constant uuid := '44444444-4444-4444-8444-000000000003';
  varnad  constant uuid := '44444444-4444-4444-8444-000000000004';
  gammal  constant uuid := '44444444-4444-4444-8444-000000000005';
  arton   constant uuid := '22222222-2222-4222-8222-000000000003';
  n int;
BEGIN
  -- Säkerhet i provet: inget riktigt konto får vara i spel.
  SELECT count(*) INTO n FROM auth.users WHERE last_sign_in_at < now() - interval '18 months';
  IF n <> 0 THEN RAISE EXCEPTION 'Avbryter: % riktiga konton är redan inaktiva', n; END IF;

  UPDATE auth.users SET last_sign_in_at = now() - interval '25 months' WHERE id IN (ovarnad, farsk, varnad, gammal);
  UPDATE auth.users SET last_sign_in_at = now() - interval '20 months' WHERE id = arton;
  INSERT INTO email_queue (user_id, template, scheduled_at, sent_at, created_at) VALUES
    (farsk,  'inactivity_warning_18m', now() - interval '10 days', now() - interval '10 days', now() - interval '10 days'),
    (varnad, 'inactivity_warning_18m', now() - interval '6 months', now() - interval '6 months', now() - interval '6 months'),
    -- varning från en tidigare inaktiv period, före senaste inloggningen
    (gammal, 'inactivity_warning_18m', now() - interval '30 months', now() - interval '30 months', now() - interval '30 months');

  PERFORM * FROM public.execute_inactive_account_retention();

  IF EXISTS (SELECT 1 FROM auth.users WHERE id = varnad) THEN RAISE EXCEPTION 'varnat konto raderades inte'; END IF;
  SELECT count(*) INTO n FROM auth.users WHERE id IN (ovarnad, farsk, gammal, arton);
  IF n <> 4 THEN RAISE EXCEPTION 'konto utan giltig varning raderades (% kvar av 4)', n; END IF;
  SELECT count(*) INTO n FROM email_queue WHERE user_id IN (ovarnad, gammal, arton) AND sent_at IS NULL;
  IF n <> 3 THEN RAISE EXCEPTION 'fel antal nya varningar: %', n; END IF;
  SELECT count(*) INTO n FROM email_queue WHERE user_id = farsk;
  IF n <> 1 THEN RAISE EXCEPTION 'dubbel varning'; END IF;
END $$;
SELECT 'OK' AS resultat;
ROLLBACK;
