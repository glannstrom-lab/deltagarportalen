-- KC20 (2026-12-28, Mikaels ja). Chefsvyn räknade planer med status 'active' som gällande
-- även efter slutdatum (2 av 9 i prod). antal_aktiva_planer och antal_dokumentation_klar
-- (samma nämnare i statuskort.ts) kräver nu att planen inte gått ut. Veckomålen är orörda:
-- de gäller förra veckan, då en plan som nyss gått ut kan ha varit i kraft.
-- I övrigt identisk med pg_get_viewdef i prod 2026-12-28. CREATE OR REPLACE behåller grants.
BEGIN;

CREATE OR REPLACE VIEW public.organization_caseload AS
 SELECT m.org_id,
    o.name AS org_name,
    m.user_id AS consultant_id,
    m.role,
    p.first_name,
    p.last_name,
    (( SELECT count(*) AS count
           FROM consultant_participants cp
          WHERE cp.consultant_id = m.user_id))::integer AS antal_deltagare,
    (( SELECT count(*) AS count
           FROM activity_plans ap
          WHERE ap.consultant_id = m.user_id AND ap.status = 'active'::text AND (ap.end_date IS NULL OR ap.end_date >= CURRENT_DATE)))::integer AS antal_aktiva_planer,
    (( SELECT count(*) AS count
           FROM activity_sessions s
             JOIN activity_plans ap ON ap.id = s.plan_id
          WHERE ap.consultant_id = m.user_id AND s.attendance = 'absent_invalid'::text AND s.date >= (CURRENT_DATE - 30)))::integer AS ogiltig_franvaro_30d,
    (( SELECT count(*) AS count
           FROM consultant_participants cp
             JOIN profiles dp ON dp.id = cp.participant_id
          WHERE cp.consultant_id = m.user_id AND dp.status = 'FOLLOW_UP'::text))::integer AS antal_uppfoljning,
    (( SELECT count(*) AS count
           FROM activity_plans ap
          WHERE ap.consultant_id = m.user_id AND ap.status = 'active'::text AND (EXISTS ( SELECT 1
                   FROM activity_sessions s
                  WHERE s.plan_id = ap.id AND s.activity_type <> 'jobsearch_own'::text AND s.date >= (date_trunc('week'::text, CURRENT_DATE::timestamp with time zone)::date - 7) AND s.date < date_trunc('week'::text, CURRENT_DATE::timestamp with time zone)::date))))::integer AS antal_veckomal_underlag,
    (( SELECT count(*) AS count
           FROM activity_plans ap
             CROSS JOIN LATERAL ( SELECT count(*) AS pass,
                    count(*) FILTER (WHERE s.attendance = 'absent_invalid'::text) AS ogiltig,
                    COALESCE(sum(EXTRACT(epoch FROM s.end_time - s.start_time) / 3600.0) FILTER (WHERE s.attendance = ANY (ARRAY['present'::text, 'external'::text])), 0::numeric) AS narvaro_h
                   FROM activity_sessions s
                  WHERE s.plan_id = ap.id AND s.activity_type <> 'jobsearch_own'::text AND s.date >= (date_trunc('week'::text, CURRENT_DATE::timestamp with time zone)::date - 7) AND s.date < date_trunc('week'::text, CURRENT_DATE::timestamp with time zone)::date) v
          WHERE ap.consultant_id = m.user_id AND ap.status = 'active'::text AND v.pass > 0 AND v.ogiltig = 0 AND (v.narvaro_h + 0.05) >= GREATEST(0::numeric, COALESCE(ap.weekly_hours_target, 0::numeric) - COALESCE(ap.jobsearch_hours_per_week, 0::numeric))))::integer AS antal_veckomal_nadda,
    (( SELECT count(*) AS count
           FROM activity_plans ap
          WHERE ap.consultant_id = m.user_id AND ap.status = 'active'::text AND (ap.end_date IS NULL OR ap.end_date >= CURRENT_DATE) AND (EXISTS ( SELECT 1
                   FROM activity_plan_confirmations c
                  WHERE c.plan_id = ap.id AND c.plan_updated_at = ap.updated_at)) AND (EXISTS ( SELECT 1
                   FROM activity_plan_handovers h
                  WHERE h.plan_id = ap.id AND h.withdrawn_at IS NULL AND h.period_from <= (date_trunc('month'::text, CURRENT_DATE::timestamp with time zone) - '1 day'::interval)::date AND h.period_to >= (date_trunc('month'::text, CURRENT_DATE::timestamp with time zone) - '1 mon'::interval)::date))))::integer AS antal_dokumentation_klar
   FROM organization_members m
     JOIN organizations o ON o.id = m.org_id
     JOIN profiles p ON p.id = m.user_id
  WHERE (m.role = ANY (ARRAY['konsulent'::text, 'handlaggare'::text, 'chef'::text, 'admin'::text])) AND (EXISTS ( SELECT 1
           FROM organization_members me
          WHERE me.org_id = m.org_id AND me.user_id = auth.uid() AND (me.role = ANY (ARRAY['chef'::text, 'admin'::text]))));

COMMIT;
