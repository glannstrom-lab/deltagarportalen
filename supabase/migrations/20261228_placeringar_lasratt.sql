-- KÖRD i prod 2026-12-28 (Mikaels ja). Texten nedan skrevs före körningen.
--
-- PREMISS (pg_policies i prod 2026-12-28): consultant_placements har bara policyn
-- "Konsulent har access till aktiva deltagares placeringar" (ALL, egen consultant_id
-- OCH aktiv relation). KS2b (20260912160000) gav mottagaren läsrätt på journal, mål,
-- möten och praktikplatser, men inte på anställningsplaceringarna. Efter en överlämning
-- syns 3- och 6-månadersuppföljningarna därför för ingen.
--
-- Samma mönster som KS2b: läsa = aktiv relation. Skrivrätten är oförändrad.
--
-- Efter körning: cd client && npm run grants:refresh, och sätt
-- PLACERINGAR_FORETRADARE_LASBARA = true i client/src/services/overlamningsblad.ts.

CREATE POLICY "KS2b: konsulent läser aktiva deltagares placeringar"
  ON consultant_placements FOR SELECT
  USING (public.har_aktiv_relation(participant_id));
