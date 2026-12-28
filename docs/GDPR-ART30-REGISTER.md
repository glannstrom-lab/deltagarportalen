# GDPR Art 30 — Register över behandlingar

**Lagkrav:** GDPR Art 30 (registerförteckning över behandlingar).
**Datum:** 2026-12-28 (KF13: B25 brevstil tillagd). Föregående: 2026-12-27 (GD5: B6, B14, B15, B17, B21 och biträden stämda av mot koden; B23 Tyck till och B24 röstinmatning tillagda — se revisionsnoten).
Föregående: 2026-09-13 (B22 företagskonto tillagd, B20 och bilaga A.1 utökade),
Föregående: 2026-09-02 (B15/Säkerhetsåtgärder rättad, DOK1 — migrationen som raden hänvisade till är
nu körd och verifierad; se raden), 2026-08-21 (B4 och B16 rättade efter granskningen av
Intresseguiden; dessförinnan 2026-07-27, 2026-05-15)
**Personuppgiftsansvarig:** Glänne & Söner, enskild firma (innehavare Mikael Glännström) — beslut 2026-09-12. Organisationsnumret är innehavarens personnummer och skrivs inte i detta register; det anges i avtal vid signering.
**Kontakt DPO:** dpo@jobin.se

---

## Revisionsnot 2026-12-28 (KF13)

- **Nytt:** B25 (brevskrivarens stilpreferenser). Kolumnen `user_preferences.brev_stil` kördes 2026-10-31; funktionen slogs på i samma ändring som den här raden.

---

## Revisionsnot 2026-12-27 (GD2–GD5)

- **B17:** konsulenten ser sedan 2026-10-31 (vyn `deltagare_tidslinje`, KC12) deltagarens aktivitet; raden sa "endast användaren själv". Nya mätpunkter tillagda.
- **B6:** AI-vägen beskriven som den är: Bedrock i Irland först, strikt EU för organisationer, Perplexity bara för konton utan organisation. Samtycket krävs tekniskt bara för fyra funktioner.
- **B14, B15, B21:** gallringstiderna följer nu jobben som körs i databasen (avläst ur `cron.job` 2026-12-27).
- **Nytt:** B23 (Tyck till) och B24 (röstinmatning). Resend och webbläsarens taligenkänningsleverantör i biträdeslistan.

---

## Revisionsnot 2026-09-13 (Företagskonto — B22)

Portalen har fått ett företagskonto (migration `supabase/migrations/20260913100000_ag6_foretagskonto.sql`,
körd i prod 2026-09-13; AG5-migrationen med förslagen kördes samma dag). Det tillför en **ny mottagare**
— det namngivna företaget — och en **ny kategori registrerade**: företagskontakter (namn, e-post,
telefon, företagets org.nr). Ny behandling **B22**. B20 (inbjudningar) omfattar nu även inbjudningar
till företagskontakter. Bilaga A.1 utökad med sju tabeller och tre vyer.

Kärnan, för den som bara läser noten: konsulenten föreslår **en namngiven person** för en plats hos
**ett namngivet företag**; deltagaren godkänner **per delning och per fält**; först då ser företaget de
godkända fälten, genom en vitlistad vy. Ingen kandidatsökning, ingen AI som väljer, inga AI-resultat om
personen, inget mående, ingen meddelandeväg företag → deltagare.

**Två saker kräver beslut, inte dokumentation:** rättslig grund för företagskontaktens egna uppgifter
(AG9 avtal) och gallringsregel för `employer_*`-tabellerna (`RETENTION-POLICY.md`, öppen rad tillagd).

---

## Revisionsnot 2026-08-21 (Intresseguiden — B4 och B16)

Granskningen av `/interest-guide` visade att registret beskrev en skyddsnivå som inte fanns.
Tre påståenden i B4 var osanna, och de hade varit det sedan behandlingen skrevs in.

| Stod i registret | Verkligheten, mätt i produktion |
|---|---|
| Tabeller: `interest_results`, `user_adaptations`, `participant_data_sharing` | `interest_results` hade **1 rad** och skrivs inte av någon kodväg. Den faktiska ICF-datan låg i `interest_guide_history` (10 rader) och `interest_guide_progress` (22 rader) — båda redovisade under **B16 som avtalsdata**, trots att de bär självskattad kognition, koncentration, motorik, sensorik och ork |
| "Mottagare: tilldelad konsulent **endast** om `share_health_data = true`" | Gällde `interest_results`. Policyn på `interest_guide_history` krävde bara konsulentroll + tilldelning — konsulenten kunde alltså läsa deltagarens funktionsförmågeprofil **utan** delningssamtycke |
| "Säkerhetsåtgärder: RLS via `check_health_consent()`" | Funktionen fanns och anropades i en INSERT-policy på `interest_results` — men en `FOR ALL`-policy på samma tabell saknade `WITH CHECK`. Postgres använder då `USING` som check, och permissiva policyer OR:as, så det effektiva villkoret blev `auth.uid() = user_id`. **Samtycket kunde inte fälla någon skrivning.** Samma mönster som lärdomen 2026-08-04 om `profiles`, `mood_logs` och `storage.objects` |

**Vad som gjordes 2026-08-21:**

1. `supabase/migrations/20260821_intresseguide_art9_rls.sql` körd mot produktion. Den tar bort
   `FOR ALL`-policyn på `interest_results` (så samtyckesgrinden blir bindande), lägger
   `share_health_data`-villkoret i konsulentpolicyn på `interest_guide_history`, och tar bort en
   överflödig dubblettpolicy på `interest_guide_progress`. Utfallet är verifierat i `pg_policies`
   — inte kommandots exitkod.
2. Klientkoden (`TestTab`) grindar nu **skrivningen** av ICF-delen på `profiles.health_consent_at`.
   Tidigare omslöt `HealthConsentGate` bara renderingen, så data lagrades oavsett samtycke: vid
   granskningen fanns 10 sådana rader och **en** profil med samtycke satt.
3. B4 utökad med de två tabellerna och med en uttrycklig redovisning av var grinden sitter per
   tabell. B16 hänvisar dit.

**Kvarstår, och är inte dokumentation utan beslut:** för `interest_guide_history`,
`interest_guide_progress` och `user_adaptations` ligger art. 9-grinden i applikationskoden, inte i
RLS. `user_adaptations` har ingen samtyckesgrind alls vid lagring, trots att registret anger
Art 9.2.a som rättslig grund. Se residualrisken i B4 och ROADMAP IG-B.

---

## Revisionsnot 2026-07-27 (ROADMAP H7)

Registret stämdes av mot **produktionsdatabasen** via `supabase/schema-snapshot.json`
(genererad med `npm run schema:refresh`), inte mot migrationsfilerna. Resultatet:

| | Antal |
|---|---|
| Tabeller/vyer i produktion vid revisionen | 150 |
| Namngivna i registret före revisionen | 23 |
| Namngivna men som **inte finns** i produktion | 3 |
| Fanns i produktion men **saknades** i registret | 130 |
| **Tabeller/vyer efter att dött schema raderats (H3, samma dag)** | **135** |

**Rättade felaktiga tabellnamn i befintliga behandlingar:**

| Stod i registret | Verklighet |
|---|---|
| `applications` (B3) | Heter `saved_jobs` — tabellen bär hela ansökningspipelinen, inte bara sparade jobb |
| `energy_history` (B5) | Finns inte. Energidata ligger i `mood_logs.energy_level` och `user_preferences.energy_level` |
| `linkedin_profiles` (B10) | Finns inte. Ingen LinkedIn-import är implementerad — se anmärkning i B10 |

**Nya behandlingar tillagda:** B13–B21 (STA, konsulentverktyg, jobbsökning, karriärplanering,
lärande, nätverk, inbjudningar, drift-/säkerhetsloggar, e-postutskick).

**Ny bilaga A:** fullständig avstämning tabell → behandling för samtliga 150 tabeller, så att
registret kan verifieras mot databasen i stället för att tas på tro. Bilagan är också underlaget
för `RETENTION-POLICY.md`.

> **Vad som fortfarande kräver beslut, inte dokumentation:** rättslig grund och gallringstid för
> de nya behandlingarna är ifyllda utifrån vad koden gör och vad som är rimligt — de är markerade
> `[bekräftas]` där de bör stämmas av med AI-juristen (A2) innan signering. 15 tabeller är döda och
> föreslås raderas före signering (ROADMAP H3), vilket krymper bilagan.

---

## Behandlingar

### B1: Användarkonton & autentisering

| Aspekt | Värde |
|---|---|
| Ändamål | Identifiera användare, säker inloggning, sessionshantering |
| Rättslig grund | Avtal (Art 6.1.b) |
| Kategorier registrerade | Deltagare, konsulenter, administratörer |
| Kategorier personuppgifter | Email, namn, lösenordshash, sessionstoken, senaste inloggning |
| Kategorier mottagare | Supabase Auth (biträde), användaren själv |
| Tredjelandsöverföring | Nej (Supabase EU/Irland) |
| Gallring | Tills användaren raderar konto + 30 dagar för säkerhetsloggar |
| Säkerhetsåtgärder | bcrypt-hashing, JWT med kort livstid, RLS på `auth.users` |
| Tabeller | `auth.users`, `profiles` |

### B2: Användarprofil

| Aspekt | Värde |
|---|---|
| Ändamål | Personalisering, deltagaresinformation till konsulent |
| Rättslig grund | Avtal (Art 6.1.b) |
| Kategorier registrerade | Deltagare |
| Kategorier personuppgifter | Namn, ort, ålder, telefon, profilbild, språk, utbildning, drömjobb |
| Mottagare | Tilldelad konsulent (om datadelning godkänd) |
| Tredjelandsöverföring | Nej |
| Gallring | Med konto-radering |
| Säkerhetsåtgärder | RLS `auth.uid() = id`, audit via `consent_history` |
| Tabeller | `profiles`. `user_adaptations` stod även här till 2026-08-21 — men den bär arbetsanpassningsbehov och redovisas under **B4** med Art 9.2.a som grund. Samma tabell kan inte ha två rättsliga grunder; B4 gäller |

### B3: CV och jobbansökningar

| Aspekt | Värde |
|---|---|
| Ändamål | Hjälpa användaren skapa CV, bevara historik |
| Rättslig grund | Avtal (Art 6.1.b) |
| Kategorier registrerade | Deltagare |
| Kategorier personuppgifter | Yrkeshistorik, utbildning, kompetenser, kontaktuppgifter, fritext |
| Mottagare | Tilldelad konsulent (om delning godkänd), Vercel Blob (CV-PDF) |
| Tredjelandsöverföring | Vercel Blob region måste verifieras (sannolikt EU efter åtgärd) |
| Gallring | Med konto-radering eller manuell borttagning |
| Säkerhetsåtgärder | RLS, AES-256 at rest, magic-byte-validering vid upload |
| Tabeller | `cvs`, `cv_versions`, `cv_analyses`, `cv_shares`, `cover_letters`, `elevator_pitches` |

> Rättat 2026-07-27: registret angav `applications`, en tabell som inte finns. Ansökningar bor i
> `saved_jobs` och dokumenteras i **B14** (jobbsökning och ansökningar).

### B4: Hälsodata (Art 9 — uttryckligt samtycke)

| Aspekt | Värde |
|---|---|
| Ändamål | Anpassa portalen efter användarens energinivå, kognitiva och funktionsmässiga behov |
| Rättslig grund | Uttryckligt samtycke (Art 9.2.a) — `HealthConsentGate` |
| Kategorier registrerade | Deltagare som aktivt slagit på hälsodata-stöd |
| Kategorier personuppgifter | Energinivå, kognitiv kapacitet, kommunikationsstil, motorik, sensorisk bearbetning, koncentration, funktionsanpassningar. **Inklusive intresseguidens självskattning av funktionsförutsättningar** (åtta frågor om ork, koncentration, motorik, sinnesintryck, kognition och kommunikation) samt den härledda profilen |
| Mottagare | Tilldelad konsulent **endast** om `participant_data_sharing.share_health_data = true`. Gäller sedan 2026-08-21 även `interest_guide_history` — se revisionsnoten nedan |
| Tredjelandsöverföring | Nej (lagring i EU). Intresseguidens beräkning sker helt i klienten; inga svar skickas till någon AI-tjänst |
| Gallring | Med samtyckeåterkall eller konto-radering. Samtliga tabeller nedan har `ON DELETE CASCADE` mot `auth.users` respektive `profiles` (verifierat mot `pg_constraint` 2026-08-21) |
| Säkerhetsåtgärder | Se tabellen nedan — grinden ligger på olika nivå för olika tabeller, och det ska framgå |
| Tabeller | `interest_results`, `interest_guide_progress`, `interest_guide_history`, `user_adaptations`, `participant_data_sharing` |

**Var grinden faktiskt sitter** (avstämt mot `pg_policies` i produktion 2026-08-21):

| Tabell | Hälsosamtycke vid lagring | Delningskrav mot konsulent | Anmärkning |
|---|---|---|---|
| `interest_results` | **RLS** — `check_health_consent()` på INSERT | **RLS** — `share_health_data` | Skrivs inte av någon kodväg idag (1 rad i produktion). Läses via fallback till `interest_guide_history` |
| `interest_guide_history` | **Klientkod** — `TestTab` utelämnar `icf_profile` och ICF-svaren när `health_consent_at` saknas | **RLS** — `share_health_data` | 10 rader. Grinden är applikationsnivå, inte RLS — se residualrisk nedan |
| `interest_guide_progress` | **Klientkod** — samma grind | Ingen konsulentåtkomst | 22 rader. `answers` bär de råa ICF-svaren |
| `user_adaptations` | **Ingen** — RLS begränsar bara till egen `user_id` | Ingen konsulentåtkomst via RLS | Anpassningsbehoven lagras utan uttryckligt samtycke. Se residualrisk |
| `participant_data_sharing` | — | — | Bär själva delningsbesluten |

> **Residualrisk, oreglerad:** för `interest_guide_history`, `interest_guide_progress` och
> `user_adaptations` vilar art. 9-grinden på **applikationskoden**, inte på RLS. En annan klient
> med användarens token kan alltså skriva hälsodata utan samtycke. Att flytta grinden till RLS
> kräver antingen en `check_health_consent()`-villkorad INSERT-policy per tabell eller att
> ICF-delen bryts ut i en egen tabell. Det är ett öppet beslut (ROADMAP IG-B).

### B5: Wellness & dagbok (Art 9)

| Aspekt | Värde |
|---|---|
| Ändamål | Användarens egen reflektion, mental hälsostöd |
| Rättslig grund | Uttryckligt samtycke (Art 9.2.a) — `WellnessConsentGate` |
| Kategorier registrerade | Deltagare som aktivt använder wellness-modul |
| Kategorier personuppgifter | Mood-loggar, dagboksinlägg, gratitude-listor, energi-spårning |
| Mottagare | Endast användaren själv (default) |
| Tredjelandsöverföring | Nej |
| Gallring | Med användares borttagning eller konto-radering |
| Säkerhetsåtgärder | RLS, ej delningsbart med konsulent som default |
| Tabeller | `mood_logs`, `diary_entries`, `diary_streaks`, `gratitude_entries`, `writing_prompts` (innehåll, ej persondata) |

> Rättat 2026-07-27: registret angav `energy_history`, som inte finns. Energinivå lagras i
> `mood_logs.energy_level` samt `user_preferences.energy_level`/`energy_updated_at` (B18).
> `mood_history` och `calendar_mood_entries` finns i databasen men är **tomma och utan levande
> skrivare** — se bilaga A och ROADMAP H8/C14.

### B6: AI-funktioner (samtycke)

| Aspekt | Värde |
|---|---|
| Ändamål | Generera CV-text, brev, intervjutips, karriärplaner, coachning |
| Rättslig grund | Samtycke (Art 6.1.a) `[bekräftas av jurist]`. **Läget i koden:** servern kräver registrerat samtycke för fyra funktioner (`vecko-reflektion`, `adaptation-recommendations`, `adaptation-conversation`, `ai-team-chat`). Övriga stoppas bara om användaren pausat AI eller organisationen stängt av den. Vilken grund som ska gälla är ett öppet beslut (ROADMAP GD1) |
| Kategorier registrerade | Deltagare som aktiverat AI-funktioner |
| Kategorier personuppgifter | Promptar (kan innehålla CV-data, frågor, kontext), AI-output |
| Mottagare | OpenRouter Inc. (USA), förmedlar till Amazon Bedrock i Irland (eu-west-1). För organisationskonton finns ingen reserv utanför EU; för övriga konton kan en annan leverantör användas om Bedrock inte svarar. Perplexity (USA) för sökfunktionerna, bara konton utan organisation |
| Tredjelandsöverföring | **JA — USA** (OpenRouter, Perplexity, eventuell reservleverantör). Överföringsgrunden är inte fastställd: utkast till TIA finns (`juridik/SCC_TIA_OpenRouter.docx`), inte undertecknat `[bekräftas av jurist]` |
| Gallring | `ai_usage_logs` 90 dagar (`retention-ai-usage-logs`). Loggen har användar-id, funktion, modell, tokens, utfall och feltext, inte prompt eller svar. Samtal med AI-teamet sparas i `ai_team_sessions` (högst 30 meddelanden per coach) tills kontot raderas |
| Säkerhetsåtgärder | TLS, OpenRouter-villkor förbjuder modellträning på input, rate-limit, daglig token-cap |
| Tabeller | `ai_usage_logs`, `ai_team_sessions` |

### B7: Konsulent-deltagare-koppling

| Aspekt | Värde |
|---|---|
| Ändamål | Konsulent kan ge stöd till tilldelad deltagare |
| Rättslig grund | Avtal (Art 6.1.b) + samtycke för specifika datakategorier (Art 6.1.a) |
| Kategorier registrerade | Konsulenter, deltagare |
| Kategorier personuppgifter | Konsulent-ID, deltagar-ID, tilldelningsdatum, datakategori-flaggor |
| Mottagare | Konsulentens organisation |
| Tredjelandsöverföring | Nej |
| Gallring | Vid avregistrering av deltagare eller bytet av konsulent |
| Säkerhetsåtgärder | RLS, granulär datadelning per kategori, full audit-trail |
| Tabeller | `consultant_participants`, `participant_data_sharing`, `data_sharing_audit` |

### B8: Säkerhetsloggning (Sentry)

| Aspekt | Värde |
|---|---|
| Ändamål | Felövervakning, säkerhetsincident-detektering |
| Rättslig grund | Berättigat intresse (Art 6.1.f) — efter cookie-consent |
| Kategorier registrerade | Alla användare (efter consent) |
| Kategorier personuppgifter | `user.id` (inte email), error stack traces, browser info |
| Mottagare | Sentry / Functional Software Inc. (multi-region) |
| Tredjelandsöverföring | Sentry sannolikt USA — bör migrera till sentry.io/eu |
| Gallring | 90 dagar (Sentry default) |
| Säkerhetsåtgärder | Lazy-load bakom cookie-consent, PII-strip av email, auth headers, cookies |
| Lokal config | `client/src/lib/sentry.ts` |

### B9: Cookie- och samtyckeshistorik

| Aspekt | Värde |
|---|---|
| Ändamål | Bevisa samtyckesgrund, accountability (Art 5.2) |
| Rättslig grund | Rättslig förpliktelse (Art 6.1.c) — GDPR-krav |
| Kategorier registrerade | Alla användare som ger eller drar tillbaka samtycke |
| Kategorier personuppgifter | User-ID, samtyckestyp, IP, user agent, tidstämpel, version av text |
| Mottagare | Endast intern administration |
| Tredjelandsöverföring | Nej |
| Gallring | 5 år (juridisk preskription) |
| Säkerhetsåtgärder | RLS, ej raderingsbart av användaren själv |
| Tabeller | `consent_history`, `user_consent_status` (vy) |

### B10: Tredjepartsintegrationer (opt-in)

| Aspekt | Värde |
|---|---|
| Ändamål | Användarens valbara integrationer |
| Rättslig grund | Samtycke (Art 6.1.a) per integration |
| Kategorier registrerade | Deltagare som aktiverat integration |
| Kategorier personuppgifter | OAuth-tokens, importerad profildata (LinkedIn), kalenderhändelser (Google) |
| Mottagare | LinkedIn Inc., Google LLC |
| Tredjelandsöverföring | **JA — USA** för båda. Skyddsåtgärd: OAuth, opt-in, lagras pseudonymiserat |
| Gallring | Med integration-borttagning eller konto-radering |
| Säkerhetsåtgärder | OAuth refresh-token, rate-limiting på endpoints |
| Tabeller | `user_credentials`, `calendar_events`, `calendar_goals` |

> Rättat 2026-07-27: registret angav `linkedin_profiles`, som inte finns — **ingen
> LinkedIn-profilimport är implementerad**. LinkedIn-optimeraren skickar text till AI:n (B6) och
> hämtar ingenting från LinkedIn. LinkedIn Inc. ska därför **inte** stå som mottagare förrän en
> import faktiskt byggs. Se även biträdeslistan.

### B11: AF / Bolagsverket / Arbetsförmedlingen-integrationer

| Aspekt | Värde |
|---|---|
| Ändamål | Söka jobb, hämta utbildningsförslag, företagsinformation |
| Rättslig grund | Avtal (Art 6.1.b) |
| Kategorier registrerade | Deltagare som söker jobb/företag |
| Kategorier personuppgifter | **Inga utgående persondata** — bara sökord/ID:n |
| Mottagare | Arbetsförmedlingen, Bolagsverket (publika API:er) |
| Tredjelandsöverföring | Nej (svenska myndigheter) |
| Gallring | Bara cache (max 24h) |
| Säkerhetsåtgärder | Edge functions med JWT-check + rate-limit |
| Funktioner | `bolagsverket`, `af-*` edge functions |

### B12: Account-deletion-grace period

| Aspekt | Värde |
|---|---|
| Ändamål | 14-dagars ångerperiod efter användares raderingsbegäran |
| Rättslig grund | Avtal (Art 6.1.b) — del av Art 17-implementation |
| Kategorier registrerade | Användare som begärt radering |
| Kategorier personuppgifter | User-ID, begärandes-tidpunkt, planerad raderingstid |
| Mottagare | Endast intern process |
| Tredjelandsöverföring | Nej |
| Gallring | Vid genomförd radering eller återkall |
| Säkerhetsåtgärder | RLS, edge function `delete-account` med service role |
| Tabeller | `account_deletion_requests`, `admin_audit_log` |

### B13: Steg till arbete (STA) — arbetsprövning

> **Detta var registrets största lucka.** Hela STA-modulen (10 tabeller) saknades, trots att den
> behandlar strukturerade bedömningar av en persons arbetsförmåga — bland det mest känsliga
> portalen hanterar.

| Aspekt | Värde |
|---|---|
| Ändamål | Genomföra och dokumentera arbetsprövning: aktivitetsplan, självskattning (DOA/MOHOST), arbetsplatsuppföljning, veckoavstämning, underlag till AF:s blanketter |
| Rättslig grund | Avtal (Art 6.1.b) för deltagandet. **Bedömningsdata om arbetsförmåga och funktion utgör i praktiken hälsouppgifter → Art 9.2.a uttryckligt samtycke** `[bekräftas med AI-jurist, A2]` |
| Kategorier registrerade | Deltagare inskrivna i STA, arbetskonsulenter, arbetsplatshandledare |
| Kategorier personuppgifter | Inskrivning och fokusyrke, aktiviteter med deltagarens egna reflektioner, självskattningspoäng per funktionsområde, bedömarens poäng och kommentarer, pulskontroller (energi/mående), frånvaroanmälningar, arbetsplats- och handledarkontakter, konsulentens snabbanteckningar, genererade dokumentutkast |
| Mottagare | Tilldelad arbetskonsulent. Dokumentutkast lämnas vidare till **Arbetsförmedlingen** när konsulenten skickar in blanketten |
| Tredjelandsöverföring | Nej för lagringen. **Ja indirekt** när AI används för utkast (B6, OpenRouter/USA) — `sta-document-draft` och `sta-doa-sammanfattning` skickar bedömningsdata |
| Gallring | `[bekräftas]` Förslag: 2 år efter avslutad inskrivning, eller den tid AF:s dokumentationskrav anger |
| Säkerhetsåtgärder | RLS per deltagare/konsulent, SECURITY DEFINER-RPC:er för deltagarens egna skrivningar (`sta_participant_*`), signeringsflöde för bedömningar |
| Tabeller | `sta_enrollments`, `sta_activities`, `sta_assessments`, `sta_pulse_checks`, `sta_weekly_checkins`, `sta_absences`, `sta_workplaces`, `sta_workplace_followups`, `sta_quick_notes`, `sta_documents` |

### B14: Jobbsökning och ansökningar

| Aspekt | Värde |
|---|---|
| Ändamål | Hitta jobb, hålla ordning på ansökningspipelinen, påminnelser, spontanansökningar, jobbevakningar med e-post |
| Rättslig grund | Avtal (Art 6.1.b) |
| Kategorier registrerade | Deltagare |
| Kategorier personuppgifter | Sparade och sökta jobb, ansökningsstatus och datum, egna anteckningar, kontaktpersoner hos arbetsgivare (namn, roll, e-post, telefon), intervjudatum, löneuppgifter, bevakningskriterier, e-postadress för aviseringar |
| Mottagare | Tilldelad konsulent (om delning godkänd). **Resend** för utskick av jobbaviseringar |
| Tredjelandsöverföring | `[bekräftas]` Resends region behöver verifieras — se biträdeslistan |
| Gallring | Med konto-radering eller manuell borttagning. Jobbnotiser och e-postlogg 90 dagar (cron) |
| Säkerhetsåtgärder | RLS per `user_id`; `job_notifications` har egen-rad-policyer och skapas av cron med service role; `email_notifications` är service-role-only |
| Tabeller | `saved_jobs`, `application_contacts`, `application_history`, `application_reminders`, `job_alerts`, `job_notifications`, `shared_jobs`, `spontaneous_companies`, `salary_searches`, `email_notifications` |

### B15: Konsulentens dokumentation och kommunikation

| Aspekt | Värde |
|---|---|
| Ändamål | Konsulenten planerar och dokumenterar sitt stöd: mål, journal, möten, meddelanden, placeringar |
| Rättslig grund | Avtal (Art 6.1.b) + berättigat intresse för professionell dokumentation (Art 6.1.f) `[bekräftas]` |
| Kategorier registrerade | Deltagare, konsulenter |
| Kategorier personuppgifter | Journalanteckningar om deltagaren (fritext, kan innehålla känsliga uppgifter), mål med framsteg, mötesanteckningar och tider, meddelanden mellan konsulent och deltagare, placeringar hos arbetsgivare med uppföljning, konsulentens egna inställningar |
| Mottagare | Konsulentens organisation. **Journalanteckningar visas för deltagaren själv sedan DOK1/KS4** (se nedan) — tidigare rad ("visas inte för deltagaren") var en beskrivning av UI:t, inte av RLS: `consultant_journal` saknade helt en SELECT-policy för `participant_id` |
| Tredjelandsöverföring | **Ja indirekt** — `konsulent-rapportutkast` (B6) skickar journalanteckningar till OpenRouter/USA. Klienten skickar aldrig deltagarens namn; personen refereras som "deltagaren" och PII-sanering körs |
| Gallring | Journal och anteckningar 5 år efter avslutat uppdrag (`retention-consultant-journal`), meddelanden 2 år, placeringar 2 år (cron, i drift) |
| Säkerhetsåtgärder | **Rättat 2026-09-02 (DOK1, efter KS2).** Migrationen `supabase/migrations/20260831140000_ks_consultant_rls.sql` är **körd och verifierad mot prod** (roadmapens KS2, klar 2026-08-31; kontrollerad på nytt här 2026-09-02 med `SELECT policyname, cmd, qual FROM pg_policies WHERE tablename IN ('consultant_journal','consultant_goals','consultant_messages')` — alla fem policyer står som migrationen skrev dem). `consultant_journal` och `consultant_goals` har nu en `ALL`-policy som kräver `EXISTS` mot en **aktiv** rad i `consultant_participants`, så en konsulent vars koppling brutits av `revoke_consultant_link()` (eller av deltagaren) tappar läs- och skrivrätten omedelbart — inklusive fritextkategorin "Oro". `consultant_journal` har dessutom fått en egen SELECT-policy för deltagaren (art. 15 hade tidigare ingen teknisk väg för just den tabellen), och `consultant_messages` kräver nu samma aktiva-relation-kontroll vid INSERT. **Det raden inte får påstå: att detta "utlöser gallring".** Åtkomsten upphör — datan gör det inte. Ingen kod raderar eller arkiverar journalrader eller mål när relationen bryts (kontrollerat 2026-09-02: `grep -rl consultant_journal supabase/functions` gav noll träffar, `vercel.json` har en enda cron och den gäller jobbevakningar, och ingen databasfunktion heter något i stil med gallring/retention/purge/cleanup för dessa tabeller). Effekten är alternativ **(c)** i migrationens egen kommentar: raderna låses kvar, oläsbara för alla parter, tills vidare. Öppet produktbeslut (ej avgjort): arkivera dem åt en ny konsulent (a), radera dem (b), eller låta (c) stå som permanent policy — se migrationsfilens huvud för avvägningen |
| Tabeller | `consultant_goals`, `consultant_goal_templates`, `consultant_journal`, `consultant_notes`, `consultant_meetings`, `consultant_messages`, `consultant_placements`, `consultant_requests`, `consultant_settings`, `consultant_consents`, `consultant_job_collections`, `consultant_dashboard_participants` (vy) |

### B16: Karriärplanering och kompetenskartläggning

| Aspekt | Värde |
|---|---|
| Ändamål | Sätta mål, kartlägga kompetensgap, spara intresseguideresultat, planera utbildning, bygga personligt varumärke |
| Rättslig grund | Avtal (Art 6.1.b) för karriärmål, kompetenser och yrkesintressen. **Intresseguidens funktionsdel (ICF) är art. 9-data och redovisas i B4** — se revisionsnoten 2026-08-21. Formuleringen "kan säga något om personens läggning → hanteras med samma varsamhet som B4 `[bekräftas]`" stod här tidigare; frågan är nu avgjord åt det hållet |
| Kategorier registrerade | Deltagare |
| Kategorier personuppgifter | Karriärmål och milstolpar, kompetensskattningar, RIASEC-profil och svarshistorik, favoritryrken, sparade utbildningar och kursrekommendationer, portfölj, certifikat, flyttvillighet, synlighetsinställningar, pitchtexter, varumärkesgranskningar |
| Mottagare | Tilldelad konsulent (om delning godkänd) |
| Tredjelandsöverföring | **Ja indirekt** — `kompetensgap` och `karriarplan` (B6) skickar CV-text, mål och en kompakt RIASEC-rad till OpenRouter/USA |
| Gallring | Med konto-radering eller manuell borttagning |
| Säkerhetsåtgärder | RLS per `user_id` |
| Tabeller | `career_plans`, `career_milestones`, `career_paths`, `skills_analyses`, `user_skills`, `favorite_occupations`, `saved_educations`, `course_recommendations`, `user_recommended_courses`, `courses`, `portfolio_items`, `user_certifications`, `relocation_preferences`, `personal_brand_audits`, `visibility_settings`, `visibility_progress`, `content_calendar`. **`interest_guide_progress` och `interest_guide_history` flyttade till B4 2026-08-21** — de bär ICF-data och hör under art. 9, inte under avtalsgrund |

### B17: Lärande, övningar och aktivitetslogg

| Aspekt | Värde |
|---|---|
| Ändamål | Visa läsförslag, spara framsteg i artiklar och övningar, visa deltagaren vad hen gjort, låta den tilldelade konsulenten se att något har hänt, och mäta var i portalen folk slutar |
| Rättslig grund | Avtal (Art 6.1.b). Mätpunkterna nedan: berättigat intresse (Art 6.1.f) `[bekräftas av jurist]` |
| Kategorier registrerade | Deltagare |
| Kategorier personuppgifter | Lästa och sparade artiklar med läsposition, svar på övningsfrågor (fritext, kan vara personligt), checklistor, aktivitetslogg med tidsstämplar, intervjusimulatorsessioner |
| Mätpunkter i `user_activity_log` | Nedladdat CV, att en jobbsökning gjorts, skapad jobbevakning, klick på nästa steg, och besök (högst en gång per dygn). **Inga söksträngar** |
| Mottagare | Användaren själv. **Tilldelad konsulent** ser genom vyn `deltagare_tidslinje` (migration `20261021b_kc12_tidslinje.sql`) typ, dag, antal och senaste tid för fem slags händelser (CV ändrat, jobb sparat, jobb sökt, artikel läst, intervjuövning klar) och bekräftad plan, högst 90 dagar bakåt. Aldrig titlar eller beskrivningar, aldrig mående eller dagbok, inte mätpunkterna ovan. Åtkomsten upphör när kopplingen tas bort |
| Tredjelandsöverföring | **Ja indirekt** för intervjusimulatorn (B6) — frågor och svar skickas till OpenRouter/USA för feedback och sammanfattning. **Ljudinspelningar lagras inte** i molnet; de laddas ner lokalt på deltagarens enhet |
| Gallring | Aktivitetsloggen (`user_activity_log`, `user_activities`) 12 månader (`retention-activity-logs`, i drift). Övrigt med konto-radering |
| Säkerhetsåtgärder | RLS per `user_id`. Innehållstabellerna (`articles`, `exercises` m.fl.) innehåller inga persondata |
| Tabeller | `article_reading_progress`, `article_bookmarks`, `article_checklists`, `exercise_answers`, `learning_activities`, `user_learning_paths`, `user_activity_log`, `user_activities`, `interview_sessions` |

### B18: Kontoinställningar och tillgänglighetspreferenser

| Aspekt | Värde |
|---|---|
| Ändamål | Spara användarens val: språk, tema, lugnt läge, fokusläge, textstorlek, kontrast, aviseringsval, energinivå, dashboardlayout |
| Rättslig grund | Avtal (Art 6.1.b). **Tillgänglighetsinställningar kan avslöja funktionsnedsättning** → behandlas med samma varsamhet som B4 `[bekräftas]` |
| Kategorier registrerade | Alla användare |
| Kategorier personuppgifter | Språk, tema, lugnt läge, hög kontrast, stor text, fokusläge, energinivå, aviseringsval, jobbaviseringsfrekvens, integrationschecklista, dashboardkonfiguration, senaste inloggning |
| Mottagare | Endast användaren själv |
| Tredjelandsöverföring | Nej |
| Gallring | Med konto-radering |
| Säkerhetsåtgärder | RLS per `user_id` |
| Tabeller | `user_preferences`, `dashboard_preferences`, `notification_settings`, `user_drafts`, `unified_profiles`, `profile_documents`, `profile_skills`, `profile_history` |

### B19: Nätverk och delning

| Aspekt | Värde |
|---|---|
| Ändamål | Deltagaren håller ordning på sitt nätverk och kan dela sin profil via länk |
| Rättslig grund | Avtal (Art 6.1.b) |
| Kategorier registrerade | Deltagare — **och tredje personer** (nätverkskontakter som deltagaren själv lägger in) |
| Kategorier personuppgifter | Kontaktnamn, företag, roll, e-post, telefon, anteckningar om relationen; nätverksevenemang; delningslänkar med visningsräknare |
| Mottagare | Den som får en delningslänk (deltagaren väljer) |
| Tredjelandsöverföring | Nej |
| Gallring | Med konto-radering eller manuell borttagning |
| Säkerhetsåtgärder | RLS. `profile_shares` scopad 2026-07-23 (A7): uppslag via SECURITY DEFINER-RPC `get_shared_profile`, `anon` kan inte enumerera och `password_hash` exponeras inte |
| Tabeller | `network_contacts`, `networking_events`, `profile_shares`, `shared_resources` |
| Anmärkning | Deltagaren blir här personuppgiftsansvarig för sina kontakters uppgifter i praktiken. **Informationstext bör finnas i nätverksvyn** `[åtgärd]` |

### B20: Inbjudningar och kontokoppling

| Aspekt | Värde |
|---|---|
| Ändamål | Konsulent bjuder in deltagare till portalen |
| Rättslig grund | Berättigat intresse (Art 6.1.f) för utskicket, avtal när kontot skapas |
| Kategorier registrerade | Inbjudna personer (innan de är användare) |
| Kategorier personuppgifter | E-postadress, roll, inbjudningstoken, metadata om vem som bjöd in |
| Mottagare | Den inbjudna personen |
| Tredjelandsöverföring | Nej (utskick via Supabase Auth-email) |
| Gallring | `[bekräftas]` Förslag: 90 dagar efter utgången inbjudan |
| Säkerhetsåtgärder | Skärpt 2026-07-23 (A10): öppen `USING(true)`-policy borttagen, tokenmatchad SECURITY DEFINER-RPC `get_invitation_by_token` returnerar bara id/email/roll/metadata, `REVOKE ALL FROM anon` |
| Tabeller | `invitations` |

> **Tillägg 2026-09-13 (AG6):** `invitations` bär nu även inbjudningar till **företagskontakter**
> (`metadata.kind = 'arbetsgivare'`, `consultant_id` NULL, `invited_by` = konsulent eller
> företagskollega, `role = 'USER'`), skapade via vyn `employer_invitations` (INSTEAD OF-trigger,
> demokonton nekas). Kategorier registrerade utökas därmed med företagskontakter; metadatan bär
> företagsnamn, org.nr, kontaktnamn och inbjudarens namn. Mottagare av mejlet är kontaktpersonen.
> Utskicket går via **Resend** (`send-invite-email`, egen mall för företag) sedan DE1 2026-09-12 —
> raden "utskick via Supabase Auth-email" ovan gäller bara reservläget utan `RESEND_API_KEY`.
> Gallring: `retention-invitations` (90 dagar efter utgång). Se B22.

### B21: Drift-, säkerhets- och leveransloggar

| Aspekt | Värde |
|---|---|
| Ändamål | Skydda tjänsten mot missbruk, kunna utreda incidenter, spåra e-postleverans, hantera dataexport |
| Rättslig grund | Berättigat intresse (Art 6.1.f) + rättslig förpliktelse för accountability (Art 6.1.c) |
| Kategorier registrerade | Alla användare |
| Kategorier personuppgifter | User-ID, IP-adress, tidsstämplar, inloggningsförsök, ratelimit-nycklar, mottagaradresser och innehåll i utskickade mejl, exportbegäranden, administratörsåtgärder, ändringsspår på datadelning |
| Mottagare | Endast intern administration |
| Tredjelandsöverföring | Nej |
| Gallring | `login_attempts` 30 dagar, `email_notifications` 90 dagar, skickad `email_queue` 90 dagar, samtyckes-, delnings- och adminloggar 5 år, `rate_limits` städas varje timme (alla cron, i drift) |
| Säkerhetsåtgärder | `email_notifications`, `email_queue`, `rate_limits` är service-role-only (RLS på, noll policyer, `REVOKE` från anon och authenticated) — de saknar `user_id` och kan inte scopas per användare |
| Tabeller | `audit_logs`, `admin_audit_log`, `login_attempts`, `rate_limits`, `data_export_logs`, `data_sharing_audit`, `email_notifications`, `email_queue`, `user_sessions`, `notifications`, `user_notifications` |

### B22: Företagskonto — delning av deltagaruppgifter till ett namngivet företag (AG6, 2026-09-13)

| Aspekt | Värde |
|---|---|
| Ändamål | (1) Låta en konsulent föreslå en namngiven deltagare för en praktik-/arbetsträningsplats hos ett namngivet företag, med deltagarens godkännande per delning; (2) låta företaget registrera platser, svara på förslag, hålla kontakt med konsulenten och lämna avstämningar om en pågående placering |
| Rättslig grund | **Deltagarens uppgifter:** uttryckligt samtycke per delning (Art 6.1.a), dokumenterat i `consent_history` (`consent_type = 'employer_share'`, `reference_id` = förslaget). Återkallbart (`withdrawn`); ett nej loggas inte. Ingen generell brytare "dela med arbetsgivare" finns, med flit. **Företagskontaktens egna uppgifter:** avtal (Art 6.1.b) eller berättigat intresse (Art 6.1.f) — **bedömning krävs, se AG9 avtal** `[bekräftas]` |
| Kategorier registrerade | Deltagare som föreslås; konsulenter; **företagskontakter (ny kategori)** |
| Kategorier personuppgifter | **Om deltagaren, bara godkända fält:** namn (när förslaget accepterats), e-post/telefon/ort (`show_contact`), egen CV-sammanfattning (`show_summary` — personens text, aldrig `ai_summary`), kompetenser (`show_skills`), arbetslivserfarenhet (`show_experience`), utbildning (`show_education`); konsulentens presentationstext. **Om företagskontakten:** namn, e-post, telefon, roll som kontaktperson; företagets namn och org.nr. **Företagets svar** (intresserad/tackade nej + meddelande), meddelanden företag ↔ konsulent, avstämningar (vad som går bra, farhågor, intresse att fortsätta) |
| Mottagare | **Det namngivna företaget** — bara det företag förslaget riktas till, bara godkända fält, via vyn `employer_proposals` (postgres-ägd, vitlistade kolumner, `status = 'accepted'`, giltighetstid, visningstak). Konsulenten ser företagets svar, meddelanden och avstämningar. **Resend** för inbjudningsmejlet till företagskontakten (`send-invite-email`, mall för `metadata.kind = 'arbetsgivare'`, B20) |
| Vad som strukturellt aldrig lämnas ut | Saknas i vyerna — inte bara dolt i UI: `ai_summary`, matchnings-/ATS-poäng, intresseprofil, mående, dagbok, `internal_adaptation_notes`, `participant_supervision_need`, `supervision_notes`, `notes`, `employer_future_needs`, `employer_hiring_interest`, ett nej (`declined`), andra deltagare än den föreslagna. Ingen lista, ingen sökfunktion, ingen AI som väljer eller rangordnar. Ingen meddelandeväg företag → deltagare |
| Tredjelandsöverföring | Nej. Ingen AI-komponent i flödet — presentationstexten skriver konsulenten själv (se `AI-ACT-CLASSIFICATION.md`, avsnittet "Företagskonto") |
| Gallring | **Ingen regel skriven för `employer_*`.** I praktiken cascadar förslag (från placeringen), meddelanden (från förslaget) och avstämningar (från placeringen) med `retention-placements` (2 år från `end_date`); pågående placeringar raderas aldrig, och `employer_profiles`/`employer_places` har ingen gallring. **Ska in i `RETENTION-POLICY.md`** — öppen rad tillagd 2026-09-13. Samtyckesbeviset i `consent_history` följer B9 (5 år) och överlever förslaget (ingen FK, med flit) |
| Säkerhetsåtgärder | RLS på alla fyra nya tabeller (12 policyer, verifierat enligt migrationens verifieringsblock); företaget läser bara två vyer med `auth.uid()`-filter på medlemskap i mottagarföretaget; alla `show_*` `DEFAULT false` (opt-in); `guard_share_proposal_after_decision` låser fälten efter beslut och släpper bara deltagaren själv från `pending` (fail closed även för service role); INSTEAD OF-triggers i stället för anropbara SECURITY DEFINER-funktioner (`lint:grants`-taket står); demokonton kan inte bjuda in; ToS-förbud `terms.noScreening.*` (AG4) vaktat av `juridiska-sidor-i18n.test.ts` |
| Tabeller | `organizations` (kind `arbetsgivare`), `organization_members` (role `arbetsgivare`), `employer_share_proposals` (AG5, + `employer_response`/`employer_message`/`employer_responded_at`), `employer_profiles`, `employer_places`, `employer_checkins`, `employer_messages`; vyer `employer_proposals`, `employer_placements`, `employer_invitations`; `invitations.metadata.kind = 'arbetsgivare'` (B20); `consent_history.reference_id` (B9); `consultant_work_placements.place_id`/`company_account_id` (B15); `spontaneous_companies.company_account_id` (B14, krok — används inte än) |

### B23: Tyck till (idéer och felrapporter)

| Aspekt | Värde |
|---|---|
| Ändamål | Ta emot idéer och felrapporter och kunna svara |
| Rättslig grund | Berättigat intresse (Art 6.1.f) `[bekräftas av jurist]` |
| Kategorier registrerade | Inloggade användare — och personer som nämns i fritexten |
| Kategorier personuppgifter | User-ID, fritext (upp till 4 000 tecken; formuläret ber användaren att inte skriva hälsouppgifter eller uppgifter om andra), sida, roll, språk, webbläsare, senaste tekniska fel, om vi får höra av oss |
| Mottagare | Superadmin i portalen. **Resend** skickar en kopia till supportbrevlådan |
| Tredjelandsöverföring | Se Resend i biträdeslistan |
| Gallring | **VÄNTAR PÅ KÖRNING** — `PENDING_20261227_gd4_tyck_till_gallring.sql` föreslår 12 månader och radering med kontot. Tills den körts finns ingen tidsgräns, och vid kontoradering tas bara kopplingen bort, inte texten. Mejlkopian gallras för hand |
| Säkerhetsåtgärder | Skrivs bara av servern efter verifierad inloggning; personnummer maskeras; bara SUPERADMIN läser (RLS) |
| Tabeller | `tyck_till` |

### B24: Röstinmatning (webbläsarens taligenkänning)

| Aspekt | Värde |
|---|---|
| Ändamål | Låta användaren tala in text eller söka med rösten |
| Rättslig grund | Avtal (Art 6.1.b), startas av användaren `[bekräftas av jurist]` |
| Kategorier registrerade | Användare som trycker på en mikrofonknapp |
| Kategorier personuppgifter | Ljudet av det som sägs och den text det blir |
| Mottagare | Webbläsarens leverantör (i Chrome Google). Jobin tar inte emot eller sparar ljudet |
| Tredjelandsöverföring | Sannolikt, beroende på webbläsare. Vi har inget avtal med leverantören `[bekräftas av jurist]` |
| Gallring | Jobin sparar inget ljud. Texten följer det fält den hamnar i |
| Säkerhetsåtgärder | Upplysning vid varje mikrofonknapp före användning |

---

### B25: Brevskrivarens stilpreferenser (KF13, 2026-12-28)

| Aspekt | Värde |
|---|---|
| Ändamål | Att nästa AI-utkast till personligt brev skrivs i den stil deltagaren brukar ändra till |
| Rättslig grund | Samtycke (Art 6.1.a): avstängt tills användaren kryssar i det under Inställningar `[bekräftas av jurist]` |
| Kategorier registrerade | Användare som slagit på funktionen |
| Kategorier personuppgifter | Högst fem korta rader om stil (högst 100 tecken var) och när de lades till, samt om funktionen är på. Raderna härleds mekaniskt i webbläsaren ur skillnaden mellan AI-utkast och sparat brev, ur en fast lista. Användaren kan skriva om en rad i egna ord; rader som nämner hälsa stoppas med en ordlista, både i webbläsaren och på servern. Ordlistan fångar inte allt |
| Mottagare | Raderna följer med brevanropet till AI-leverantörerna i B6. Ingen konsulentvy visar dem |
| Tredjelandsöverföring | Som B6 |
| Gallring | Tills användaren tar bort dem eller kontot raderas (`ON DELETE CASCADE`). Avstängd funktion behåller raderna men använder dem inte |
| Säkerhetsåtgärder | RLS per `user_id`. Pausad AI (`ai_enabled`) och organisationens AI-brytare stoppar brevanropet på servern. Raderna går att ta bort även när organisationen stängt av AI. Ingår i dataexporten (`export_user_data`) |
| Tabeller | `user_preferences` (kolumnen `brev_stil`) |

---

## Bilaga A — avstämning tabell → behandling (samtliga 150)

> Syftet med bilagan är att registret ska kunna **verifieras**, inte tas på tro. Listan genereras
> ur `supabase/schema-snapshot.json`; kör `npm run schema:refresh` och stäm av vid nästa revision.
> Kolumnen "Status" skiljer levande behandling från sådant som finns i databasen utan att användas.

### A.1 Behandlingar med persondata

| Behandling | Tabeller | Antal |
|---|---|---|
| B1 Konton | `profiles` (+ `auth.users`) | 1 |
| B2 Profil | `profiles`, ~~`user_adaptations`~~ | 1 |
| B3 CV | `cvs`, `cv_versions`, `cv_analyses`, `cv_shares`, `cover_letters`, `elevator_pitches` | 6 |
| B4 Hälsodata | `interest_results`, `interest_guide_progress`, `interest_guide_history`, `user_adaptations`, `participant_data_sharing` | 5 |
| B5 Wellness/dagbok | `mood_logs`, `diary_entries`, `diary_streaks`, `gratitude_entries` | 4 |
| B6 AI | `ai_usage_logs`, `ai_team_sessions` | 2 |
| B7 Konsulentkoppling | `consultant_participants`, `participant_data_sharing`, `data_sharing_audit` | 3 |
| B9 Samtycke | `consent_history`, `user_consent_status` (vy) | 2 |
| B10 Integrationer | `user_credentials`, `calendar_events`, `calendar_goals` | 3 |
| B12 Kontoradering | `account_deletion_requests`, `admin_audit_log` | 2 |
| **B13 STA** | 10 `sta_*`-tabeller | 10 |
| **B14 Jobbsökning** | `saved_jobs`, `application_contacts`, `application_history`, `application_reminders`, `job_alerts`, `job_notifications`, `shared_jobs`, `spontaneous_companies`, `salary_searches`, `email_notifications` | 10 |
| **B15 Konsulentdokumentation** | 12 `consultant_*`-tabeller | 12 |
| **B16 Karriär/kompetens** | 17 tabeller (se B16) | 17 |
| **B17 Lärande** | `article_reading_progress`, `article_bookmarks`, `article_checklists`, `exercise_answers`, `learning_activities`, `user_learning_paths`, `user_activity_log`, `user_activities`, `interview_sessions` (+ vyn `deltagare_tidslinje`) | 9 |
| **B18 Inställningar** | `user_preferences`, `dashboard_preferences`, `notification_settings`, `user_drafts`, `unified_profiles`, `profile_documents`, `profile_skills`, `profile_history` | 8 |
| **B19 Nätverk** | `network_contacts`, `networking_events`, `profile_shares`, `shared_resources` | 4 |
| **B20 Inbjudningar** | `invitations` | 1 |
| **B21 Driftloggar** | `audit_logs`, `login_attempts`, `rate_limits`, `data_export_logs`, `user_sessions`, `notifications`, `user_notifications`, `email_queue` | 8 |
| **B22 Företagskonto** (2026-09-13) | `organizations`, `organization_members`, `employer_share_proposals`, `employer_profiles`, `employer_places`, `employer_checkins`, `employer_messages` (+ vyerna `employer_proposals`, `employer_placements`, `employer_invitations`) | 7 |
| **B23 Tyck till** (2026-12-27) | `tyck_till` | 1 |

### A.2 Innehållstabeller — inga personuppgifter

Redaktionellt innehåll och referensdata. Ingen koppling till en identifierbar person, ingen gallring behövs.

`articles`, `article_categories`, `article_course_links`, `exercises`, `exercise_categories`,
`exercise_questions`, `exercise_steps`, `writing_prompts`, `courses`, `career_paths`,
`consultant_goal_templates`, `application_templates`

### A.3 Dött schema — ✅ RADERAT 2026-07-27

15 tabeller identifierades som döda (noll `.from()`, noll RPC, noll realtime-prenumerationer) och
raderades med migration `20260727140000_drop_dead_schema.sql` efter godkännande.
**Databasen gick från 150 till 135 tabeller/vyer** — registret omfattar därmed 135, inte 150.

| Tabell(er) | Varför de fanns | Rader vid radering |
|---|---|---|
| 12 × `community_*` (buddies, buddy_checkins, buddy_preferences, cheers, feed, group_invites, group_members, group_messages, groups, likes, replies, topics) | Community-funktion som aldrig byggdes klart. Tre hade publika SELECT-policyer + `anon`-grant — **den exponeringen är nu borta** | 0 |
| `community_categories` | Seed-kategorier för samma funktion | 5 |
| `articles_backup` | Engångsbackup från artikelmigrering (`articles` hade 133 rader — backupen var ingen enda kopia) | 2 |
| `user_widget_layouts` | Kvarleva efter widget-systemets arkivering (C1/C10) — en användares dashboardlayout från 2026-04-29 | 2 |

De 9 raderna backupades riktat till `_db-backups/h3-data-backup-2026-07-27.json` **utanför
git-repot** (dumpar innehåller persondata). Tabellernas DDL finns i git-historiken.

**Vad detta betyder för registret:** ingen av tabellerna behöver dokumenteras eller gallras, och
`community_topics`/`_replies`/`_likes` var de enda kvarvarande tabellerna med publik läsrättighet
för `anon` utanför de avsedda (`profile_shares` via RPC).

### A.4 Dubbletter — en levande, en död (ROADMAP H8)

Kartlagt 2026-07-27. Den döda halvan går att radera först när koden städats; ingen av dem
innehåller data utom där annat anges.

| Levande | Död dubblett | Bevis |
|---|---|---|
| `mood_logs` (3 rader) | `mood_history` (0), `calendar_mood_entries` (0) | `mood_history` skrivs bara av `MoodCheck`, som ingen sida monterar. `calendarMoodApi` har noll konsumenter. **Detta är C14** |
| `diary_entries` | `journal_entries` (0) | `journalApi` i cloudStorage har noll konsumenter |
| `saved_jobs` (21 rader) | `platsbanken_saved_jobs` (0), `platsbanken_saved_searches` (0) | `platsbankenApi` har bara ett test som konsument |
| `notification_settings` | `notification_preferences` (0) | `notificationPreferencesApi` har noll konsumenter |
| `job_applications` | — | Utfasad i E12; sista läsaren borttagen i H4. Kan raderas, **innehåller ev. data** |
| **Oavgjort:** `personal_brand_audits` vs `personal_brand_audit` | — | **Båda har levande kod** — `personalBrandAuditsApi` + hub-summan mot den ena, `personalBrandApi` (6 konsumenter) mot den andra. Kräver riktig konsolidering, inte bara radering |
| **Oavgjort:** `notifications` vs `user_notifications` | — | `useNotifications` läser den ena, `notificationsService` och `job-alerts.js` den andra |

---

## Personuppgiftsansvarig — kontaktuppgifter

| Roll | Person/funktion | Email |
|---|---|---|
| Personuppgiftsansvarig | Glänne & Söner, enskild firma (innehavare Mikael Glännström) | privacy@jobin.se |
| Dataskyddsombud (DPO) | [Namn — utse formellt eller dokumentera varför inte krävs] | dpo@jobin.se |
| Tillsynsmyndighet | Integritetsskyddsmyndigheten (IMY) | imy.se |

---

## Personuppgiftsbiträden

| Biträde | Roll | DPA-status | Region | Anmärkning |
|---|---|---|---|---|
| Supabase Inc. | DB, Auth, Storage | DPA på supabase.com | EU/Irland | OK |
| Vercel Inc. | Hosting, serverless functions | DPA på vercel.com | EU/Frankfurt (efter 2026-05-15) | OK |
| Vercel Blob | Filhosting | Del av Vercel-DPA | **Verifieras** | Manuell check |
| Vercel Web Analytics | Besöksstatistik (sidvisningar), sedan 2026-10-19 | Del av Vercel-DPA | Cookiefri; besökar-hash kastas efter 24 h, ingen IP sparas. Appen skickar bara tvättad sidväg (`lib/besoksstatistik.ts`) | OK |
| OpenRouter Inc. | Förmedlar AI-anrop | **Verifieras** | USA | SCC + TIA krävs; TIA-utkast ej undertecknat |
| Amazon Bedrock (AWS), via OpenRouter | Kör språkmodellen | Ingår inte i något eget avtal — verifieras | Irland (eu-west-1) | Enda leverantör för organisationskonton |
| Perplexity AI Inc. (via OpenRouter, modell `perplexity/sonar`) | Sökmodell i `ai-career-assistant`, `ai-company-search`, `ai-company-analysis`, `ai-commute-planner` (+ `ai-industry-radar` utan aktiv anropare) — gör en **webbsökning** på inmatad text; commute-planner skickar användarens adress | **Saknas** | USA | Bara konton utan organisation sedan 2026-09-12 (PX1). Står i integritetspolicyn och AI-policyn |
| Functional Software (Sentry) | Error tracking | DPA på sentry.io | Multi-region | EU-instans rekommenderad |
| ~~LinkedIn Inc.~~ | ~~OAuth + profilimport~~ | — | — | **Utgår 2026-07-27:** ingen LinkedIn-import är implementerad. Ska in igen först när en faktiskt byggs |
| Google LLC | Inloggning med Google (valfritt); Google Översätt (användaren slår på det själv) | Inloggning: Googles villkor; Översätt: **inget biträdesavtal** | USA | Kalenderintegration är inte byggd |
| **Resend** | Utskick av inbjudningar, påminnelser, aktivitetsmejl, jobbaviseringar och Tyck till-kopior | **Verifieras** | EU enligt uppsättningen 2026-09-12 — **bekräftas i kontot** | Används i `client/api/` (`job-alerts.js`, `pass-paminnelse.js`, `aktivitet-mejl.js`, `tyck-till.js`) och `send-invite-email`. Står i integritetspolicyn sedan GD2 |
| Webbläsarens leverantör (t.ex. Google för Chrome) | Taligenkänning när användaren talar in text | **Inget avtal** | Okänd | Se B24 `[bekräftas av jurist]` |
| GitHub | Krypterad nattlig säkerhetskopia | **Verifieras** | Väljs inte av oss | Innehållet är krypterat (AES-256-GCM) |

---

*Detta register uppdateras vid varje ny behandling, ny mottagare eller ändring av rättslig grund.*
