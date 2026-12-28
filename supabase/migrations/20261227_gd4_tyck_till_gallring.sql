-- KÖRD i prod 2026-12-28 (Mikaels ja). Texten nedan skrevs före körningen.
--
-- Tyck till (migration 20261020120000) sparar upp till 4 000 tecken fritext
-- utan tidsgräns. Vid kontoradering nollas bara user_id (ON DELETE SET NULL),
-- så texten, som kan innehålla namn, blir kvar.
--
-- Den här filen:
--   1. Raderar rader vars konto redan är borta (user_id IS NULL). Mätt
--      2026-12-27: 0 rader i tabellen, alltså inget att förlora i dag.
--   2. Byter FK till ON DELETE CASCADE: texten försvinner med kontot, oavsett
--      vilken väg raderingen går (delete-account eller cron).
--   3. Gallrar rader äldre än 12 månader varje natt. TOLV MÅNADER ÄR ETT
--      FÖRSLAG (samma tid som aktivitetsloggen) — ändra intervallet före körning
--      om en annan tid ska gälla, och ändra docs/RETENTION-POLICY.md samtidigt.
--
-- Ren DELETE i cron-kommandot, ingen funktion: pg_cron kör utan auth.uid(), och
-- det finns därmed ingen ny SECURITY DEFINER-yta att stänga för anon.
--
-- Mejlkopian till supportbrevlådan omfattas INTE — den får gallras för hand.
--
-- Körs: npx supabase db query --linked -f supabase/migrations/20261227_gd4_tyck_till_gallring.sql
-- Efteråt: cd client && npm run schema:refresh && npm run grants:refresh, byt namn
-- på filen och ta bort "väntar på körning" i docs (ART30, DPIA, RETENTION-POLICY).
-- Verifiera:
--   select confdeltype from pg_constraint where conrelid='public.tyck_till'::regclass and contype='f';  -> c
--   select jobname, active from cron.job where jobname='retention-tyck-till';                          -> t
--   select has_table_privilege('anon','public.tyck_till','SELECT');                                    -> f

BEGIN;

DELETE FROM public.tyck_till WHERE user_id IS NULL;

ALTER TABLE public.tyck_till DROP CONSTRAINT IF EXISTS tyck_till_user_id_fkey;
ALTER TABLE public.tyck_till
  ADD CONSTRAINT tyck_till_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

REVOKE ALL ON public.tyck_till FROM PUBLIC;
REVOKE ALL ON public.tyck_till FROM anon;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'retention-tyck-till') THEN
    PERFORM cron.schedule('retention-tyck-till', '55 4 * * *',
      $job$ DELETE FROM public.tyck_till WHERE created_at < NOW() - INTERVAL '12 months'; $job$);
  END IF;
END $$;

COMMIT;
