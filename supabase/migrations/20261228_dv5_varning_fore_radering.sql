-- DV5 (2026-12-28, Mikaels ja). Raderingen av inaktiva konton kräver nu att varningen
-- faktiskt har skickats, minst 30 dagar innan och efter senaste inloggningen.
--
--   1. Varningen köas för varje konto som varit inaktivt i 18 månader och saknar en
--      varning sedan senaste inloggningen (förut bara under månad 18–19, så ett
--      missat fönster gav radering utan varning).
--   2. Raderingen vid 24 månader hoppar över konton utan skickad varning.
--   3. retention-audit-logs raderade skickade köposter efter 90 dagar. Varningen är
--      beviset som steg 2 kräver och undantas. Den försvinner med kontot (CASCADE).
--
-- Utskicket: .github/workflows/gallring-sopare.yml anropar send-inactivity-warning
-- 04:55 UTC. Uteblir det raderas inget konto.
-- Prov: e2e/dv5-varning-prov.sql (återrullat).
BEGIN;

CREATE OR REPLACE FUNCTION public.execute_inactive_account_retention()
 RETURNS TABLE(user_id uuid, utfall text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  r RECORD;
  v_email text;
BEGIN
  -- Steg 1: varning efter 18 månader, en gång per inaktiv period.
  INSERT INTO email_queue (user_id, template, scheduled_at)
  SELECT u.id, 'inactivity_warning_18m', NOW()
  FROM auth.users u
  WHERE u.last_sign_in_at < NOW() - INTERVAL '18 months'
    AND NOT EXISTS (
      SELECT 1 FROM email_queue eq
      WHERE eq.user_id = u.id AND eq.template = 'inactivity_warning_18m'
        AND eq.created_at > u.last_sign_in_at
    );

  -- Steg 2: radering vid 24 månader, per konto med auditrad. Bara konton som fått
  -- varningen minst 30 dagar tidigare.
  -- Konton som aldrig loggat in (last_sign_in_at IS NULL) rörs inte här —
  -- de är inbjudningar som inte fullföljts och har en egen livscykel.
  FOR r IN
    SELECT u.id FROM auth.users u
    WHERE u.last_sign_in_at < NOW() - INTERVAL '24 months'
      AND EXISTS (
        SELECT 1 FROM email_queue eq
        WHERE eq.user_id = u.id AND eq.template = 'inactivity_warning_18m'
          AND eq.sent_at > u.last_sign_in_at
          AND eq.sent_at < NOW() - INTERVAL '30 days'
      )
  LOOP
    BEGIN
      SELECT p.email INTO v_email FROM profiles p WHERE p.id = r.id;

      INSERT INTO admin_audit_log (admin_id, action, target_table, target_id, old_value)
      VALUES (NULL, 'ACCOUNT_DELETION', 'profiles', r.id,
              jsonb_build_object('email', v_email, 'deleted_by', 'retention_cron',
                                 'reason', 'inactive_24_months'));

      UPDATE audit_logs SET user_id = NULL WHERE audit_logs.user_id = r.id;

      -- Filerna (Storage + Vercel Blob) städas av soparen — kön är kvittot.
      INSERT INTO storage_gallring_ko (user_id, reason)
      VALUES (r.id, 'inactive_24_months')
      ON CONFLICT DO NOTHING;

      DELETE FROM auth.users u WHERE u.id = r.id;

      user_id := r.id; utfall := 'raderad'; RETURN NEXT;
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO admin_audit_log (admin_id, action, target_table, target_id, new_value)
      VALUES (NULL, 'ACCOUNT_DELETION_FAILED', 'profiles', r.id,
              jsonb_build_object('deleted_by', 'retention_cron', 'error', SQLERRM));
      user_id := r.id; utfall := 'misslyckades: ' || SQLERRM; RETURN NEXT;
    END;
  END LOOP;
  RETURN;
END;
$function$;

REVOKE ALL ON FUNCTION public.execute_inactive_account_retention() FROM PUBLIC, anon, authenticated;

SELECT cron.alter_job(
  job_id := (SELECT jobid FROM cron.job WHERE jobname = 'retention-audit-logs'),
  command := $job$
        DELETE FROM public.consent_history    WHERE created_at < NOW() - INTERVAL '5 years';
        DELETE FROM public.data_sharing_audit WHERE created_at < NOW() - INTERVAL '5 years';
        DELETE FROM public.admin_audit_log    WHERE created_at < NOW() - INTERVAL '5 years';
        DELETE FROM public.email_queue        WHERE sent_at IS NOT NULL AND sent_at < NOW() - INTERVAL '90 days'
          AND template <> 'inactivity_warning_18m';
      $job$);

COMMIT;
