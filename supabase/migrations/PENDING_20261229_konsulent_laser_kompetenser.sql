-- AIX20: konsulenten kan inte läsa deltagarens profile_skills (bara ägarpolicyn
-- fanns i prod 2026-12-29), så presentationsutkastet i ForeslaDialog får ingen
-- kompetenslista. Samma villkor som för cvs ("KS2b").
--
-- KÖRS INTE utan Mikaels ja: det vidgar vad en konsulent kan läsa.
-- Efter körning: npm run schema:refresh och npm run grants:refresh.

DROP POLICY IF EXISTS "AIX20: konsulent läser aktiva deltagares kompetenser" ON public.profile_skills;
CREATE POLICY "AIX20: konsulent läser aktiva deltagares kompetenser"
  ON public.profile_skills FOR SELECT TO authenticated
  USING (public.har_aktiv_relation(user_id));
