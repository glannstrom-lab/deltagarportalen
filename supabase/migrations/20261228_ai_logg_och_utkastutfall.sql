-- KÖRD i prod 2026-12-28 (Mikaels ja). Texten nedan skrevs före körningen.
--
-- AIX14 bygger på den befintliga ai_usage_logs: ingen ny loggtabell. Funktionen
-- org_ai_logg returnerar BARA antal per funktion och månad, aldrig en rad,
-- aldrig user_id, tokens, felmeddelande eller text.
--
-- AIX23 får en räknartabell: en siffra per organisation, funktion, månad och
-- utfall. Ingen händelserad, inget användar-id, ingen tidsstämpel, ingen text
-- (funktion och utfall har fasta listor i CHECK).
--
-- Vilka anrop räknas till organisationen:
--   personal (handläggare, konsulent, chef, admin) från att de blev medlemmar,
--   deltagare kopplade till den personalen från att kopplingen gjordes.
-- Loggen gallras efter 90 dagar (cron retention-ai-usage-logs).
--
-- Efter körning: npm run schema:refresh och npm run grants:refresh i client/,
-- committa snapshotarna i SAMMA commit, sätt AI_LOGG_FINNS = true i
-- client/src/services/aiLogg.ts och byt RPC-konstanterna till literaler.
-- OBS lint:grants har ett fryst tak för authenticated: två nya anropbara
-- definer-funktioner höjer det med 2. Ta beslutet medvetet.

begin;

create table if not exists public.ai_utkast_utfall (
  org_id   uuid    not null references public.organizations(id) on delete cascade,
  funktion text    not null check (funktion in ('konsulent-rapportutkast')),
  manad    date    not null,
  utfall   text    not null check (utfall in ('oforandrat', 'latt_andrat', 'kraftigt_andrat', 'kastat')),
  antal    integer not null default 0 check (antal >= 0),
  primary key (org_id, funktion, manad, utfall)
);

-- RLS utan policyer: ingen klient läser eller skriver tabellen direkt.
alter table public.ai_utkast_utfall enable row level security;
revoke all on public.ai_utkast_utfall from public, anon, authenticated;

create or replace function public.rakna_ai_utkast(p_funktion text, p_utfall text)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_org uuid;
begin
  if auth.uid() is null then
    raise exception 'Inte inloggad' using errcode = '42501';
  end if;

  select m.org_id into v_org
  from organization_members m
  where m.user_id = auth.uid() and m.role in ('konsulent', 'handlaggare', 'chef', 'admin')
  order by m.created_at
  limit 1;

  -- Utan organisation finns ingen att räkna för.
  if v_org is null then
    return;
  end if;

  insert into ai_utkast_utfall (org_id, funktion, manad, utfall, antal)
  values (v_org, p_funktion, date_trunc('month', now() at time zone 'Europe/Stockholm')::date, p_utfall, 1)
  on conflict (org_id, funktion, manad, utfall) do update set antal = ai_utkast_utfall.antal + 1;
end;
$fn$;

create or replace function public.org_ai_logg(p_org uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $fn$
declare
  v_demo boolean;
  v_personal integer;
  v_anrop jsonb;
  v_utkast jsonb;
begin
  if auth.uid() is null then
    raise exception 'Inte inloggad' using errcode = '42501';
  end if;

  if not exists (
    select 1 from organization_members me
    where me.org_id = p_org and me.user_id = auth.uid() and me.role in ('chef', 'admin')
  ) then
    raise exception 'Bara chef eller admin i organisationen får se AI-loggen' using errcode = '42501';
  end if;

  select coalesce(o.is_demo, false) into v_demo from organizations o where o.id = p_org;
  if not v_demo and coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'Kräver tvåstegsinloggning (aal2)' using errcode = '42501';
  end if;

  with personal as (
    select m.user_id, m.created_at as fran from organization_members m
    where m.org_id = p_org and m.role in ('konsulent', 'handlaggare', 'chef', 'admin')
  ),
  konton as (
    select user_id, min(fran) as fran from (
      select user_id, fran from personal
      union all
      select cp.participant_id, cp.assigned_at
      from consultant_participants cp join personal p on p.user_id = cp.consultant_id
    ) x
    group by user_id
  ),
  rader as (
    select to_char(l.created_at at time zone 'Europe/Stockholm', 'YYYY-MM') as manad,
           l.function_name as funktion,
           count(*)::integer as antal
    from ai_usage_logs l
    join konton k on k.user_id = l.user_id
    where l.created_at >= k.fran
    group by 1, 2
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'manad', manad, 'funktion', funktion,
           'antal', case when antal < 5 then null else antal end
         ) order by manad desc, funktion), '[]'::jsonb)
  into v_anrop
  from rader;

  -- AIX23: aldrig per konsulent. Med en eller två i personalen är
  -- organisationens tal i praktiken personens, så då visas inget.
  select count(*) into v_personal from organization_members m
  where m.org_id = p_org and m.role in ('konsulent', 'handlaggare', 'chef', 'admin');

  if v_personal >= 3 then
    select coalesce(jsonb_agg(jsonb_build_object(
             'manad', to_char(u.manad, 'YYYY-MM'), 'funktion', u.funktion, 'utfall', u.utfall,
             'antal', case when u.antal < 5 then null else u.antal end
           ) order by u.manad desc, u.funktion, u.utfall), '[]'::jsonb)
    into v_utkast
    from ai_utkast_utfall u
    where u.org_id = p_org;
  end if;

  return jsonb_build_object('anrop', v_anrop, 'utkast', v_utkast);
end;
$fn$;

-- Postgres ger PUBLIC execute som standard, och Supabase ger anon ett eget grant:
-- återkalla båda uttryckligen, ge sedan bara authenticated.
revoke all on function public.rakna_ai_utkast(text, text) from public;
revoke all on function public.rakna_ai_utkast(text, text) from anon;
grant execute on function public.rakna_ai_utkast(text, text) to authenticated;

revoke all on function public.org_ai_logg(uuid) from public;
revoke all on function public.org_ai_logg(uuid) from anon;
grant execute on function public.org_ai_logg(uuid) to authenticated;

commit;
