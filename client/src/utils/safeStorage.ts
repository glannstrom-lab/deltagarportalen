/**
 * Rensning av deltagarinnehåll i localStorage vid utloggning.
 *
 * Filen heter `safeStorage` efter en `SafeStorage`-klass (localStorage med
 * `dp_`-prefix och "sanering" av strängar) som hade noll anropare och togs
 * bort 2026-09-22 tillsammans med `utils/security.ts`, dess enda beroende.
 * Klassen var dessutom trasig på ett sätt som hade gjort den farlig att börja
 * använda: `setItem` HTML-eskaperade varje sträng (`/` → `&#x2F;`) men
 * `getItem` avkodade aldrig tillbaka, så en sparad URL kom ut förstörd.
 */

/**
 * A31 (docs/review-2026-08-09/sakerhet-gdpr.md #10): deltagarens CV, personliga
 * brev och annat verktygsinnehåll skrivs på flera ställen direkt till
 * `localStorage` — som molnsync-fallback
 * eller som utkast. `signOut()` nollade tidigare bara zustand-state; de här
 * nycklarna blev kvar på disk. Målgruppen sitter ofta på delade datorer
 * (bibliotek, jobbcentrum), så det är ett normalfall, inte ett kantfall.
 *
 * Detta är en EXPLICIT ALLOWLIST av nycklar att rensa — inte `localStorage.clear()`.
 * Språkval, temaval och cookie-samtycke ska överleva utloggning; de är inte
 * persondata. Håll listan i synk med grep-svepet i CLAUDE.md-uppdraget A31
 * (`grep -rn "localStorage" client/src`) när nya innehållsbärande nycklar
 * tillkommer.
 */
export const USER_SCOPED_STORAGE_KEYS: readonly string[] = [
  // stores/authStore.ts zustand-persist ('partialize' skriver { profile, isAuthenticated }
  // hit på VARJE state-ändring). Profilen innehåller namn, telefon, bio, ort,
  // önskade yrken m.m. — trots kommentaren "only non-sensitive state" i koden.
  // signOut() nollar profile i state EFTER ett lyckat Supabase-anrop, vilket
  // skriver om denna nyckel med profile:null — men om anropet kastar innan dess
  // (catch-grenen) hade nyckeln annars blivit kvar med hela profilen. Rensas
  // därför explicit här också, innan Supabase-anropet ens görs.
  'auth-storage',
  // CV (services/cloudStorage.ts, components/cv/MyCVs.tsx, hooks/useCVAutoSave.ts)
  'cv-edit-version',
  'cv-draft',
  'cv-last-saved',
  'cv-data',
  'default_cv_id',
  // Personligt brev (hooks/useAutoSave.ts nyckel satt av CoverLetterWrite.tsx)
  'cover-letter-write-draft',
  // Spontanansökan (lib/spontaneousFocusDraft.ts)
  'spontaneous-focus-draft',
  // Jobbsökning / ansökningar
  'job-applications-crm',
  'platsbanken_saved_jobs',
  'platsbanken_saved_searches',
  // Intresseguide
  'interest-guide-share',
  'interest-result',
  // Wellness / dagbok / kalender
  'wellness_data',
  'dailyTaskDate',
  'dailyTaskIndex',
  'dailyTaskCompleted',
  'energy-level',
  'calendar_events',
  'calendar_goals',
  'calendar_mood_entries',
  'content-calendar',
  // Personligt varumärke
  'brand-audit-answers',
  'portfolio-items',
  'elevator-pitches',
  'visibility-progress',
  // Övriga verktygssvar/checklistor med deltagarinnehåll
  'article_bookmarks',
  'article-bookmarks',
  'article_checklists',
  'integration-checklist',
  'negotiationChecklist',
  // Löneförhandlingens förberedelse: målön, lägstanivå och egna argument.
  // Skrivs av pages/salary/NegotiationTab.tsx och är innehållsbärande.
  'negotiationPrep',
  'culture-preferences',
  'dashboard_preferences',
  'user_preferences',
  // Sparade jobb (services/jobsApi.ts localStorage-fallback, rad ~187/190)
  // och useSavedJobs.ts:88s egen flagg-nyckel (skild från dess React
  // Query-nyckel ['saved-jobs'], som är samma STRÄNG av misstag men en
  // annan sorts data — bara den här raden är localStorage).
  'savedJobs',
  'saved-jobs',
  // Intervjusimulatorn (services/interviewService.ts) — tre nycklar:
  // huvudsessionerna, simulatorns egna sessioner, och ett utkast under pågående övning.
  'interview_sessions',
  'interview_simulator_sessions',
  'interview_simulator_utkast',
  // Uppdrag "persistens och utloggning" (2026-09-22): försvar på djupet för
  // fyra Zustand-persisterade stores. `lib/rensaVidUtloggning.ts`s register
  // nollställer redan dessa stores i MINNET vid utloggning (se resp. stores
  // egen `registreraRensning(...)`) — men bara om store-modulen redan
  // laddats i sessionen (t.ex. AI-teamet aldrig besökt). Utan den här raden
  // överlever den råa localStorage-blobben ändå, orörd, om modulen aldrig
  // hann importeras innan utloggning. Alla fyra är verifierat rena
  // innehållsnycklar (ingen tillgänglighets-/temainställning i `partialize`)
  // — till skillnad från `deltagarportal-settings`, se kommentaren nedanför.
  'ai-team-storage',
  'cv-ui-storage',
  'energy-storage',
  'profile-storage',
  // 2026-09-24 (mutationsstickprovet): besökshistoriken ("Senast besökt" på
  // Översikt, components/layout/navigation.ts) och dagens jobb
  // (components/jobs/DailyJobTab.tsx — jobbet, datumet, användarens
  // sökfilter och redan visade jobb). Överlevde utloggning, så nästa person
  // på en delad dator såg förra användarens sidor och sökningar.
  'jobin_senaste_sidor',
  'jobin_daily_job',
  'jobin_daily_job_date',
  'jobin_daily_job_filter',
  'jobin_daily_job_seen',
  // AIX29 (2026-10-30): sparade "Gör det mindre"-listor (services/gorDetMindreLista.ts)
  // — personens egna ord om vad hen behöver göra.
  'gor-det-mindre',
  // ST3 (2026-10-31): settingsStore delar sina inställningar över två nycklar
  // (lib/installningarLagring.ts). Innehållsdelen — aviseringar, energinivå,
  // onboarding, synkstämpel — står här och rensas alltid, även om storen
  // aldrig laddats. MEDVETET INTE MED: 'deltagarportal-tillganglighet'
  // (språk, kontrast, textstorlek, lugnt läge, fokusläge, grafikstil), som
  // SKA överleva utloggning på en delad dator. Den gamla blandade nyckeln
  // 'deltagarportal-settings' migreras bort vid uppstart och ska inte heller
  // in här — den bär tillgänglighetsvalen tills migreringen körts.
  'deltagarportal-innehall',
  // SX1 (2026-12-27): intervjuberättelserna (services/berattelseApi.ts, egna
  // minnen i STAR-form) och valet att skicka med sitt mående till AI-teamet
  // (components/ai-team/AgentChat.tsx) — nästa person ska börja på nej.
  'interview_berattelser',
  'jobin-aiteam-med-maende',
  // SX1, svepet: besökta sidor, jobbevakningar och notiser i webbläsaren,
  // och två spår av vad personen gjort.
  'aiTeam_lastVisitedRoute',
  'jobin_visited_features',
  'job-alerts',
  'job-notifications',
  'spontaneous-visited',
  // SX1, sessionStorage: uppskjuten samtyckesfråga (nästa person ska få
  // frågan) och demolägets sparade inloggning (bär en refresh-token).
  'ks3-samtyckesfraga-uppskjuten',
  'jobin_visa_som',
  'jobin_demo_ursprung',
  'jobin_demo_konton',
  // SX6: gästläget i yrkestestet (sessionStorage). Raderas vid utloggning men
  // INTE vid kontobyte, se rensaVidAgarbyte.
  'jobin-gast-yrkestest',
  // G14: CV utan konto. Samma regler som yrkestestet.
  'jobin-gast-cv',
] as const

/** Nycklar med rörligt slut: allt som börjar så här rensas. */
export const USER_SCOPED_STORAGE_PREFIXES: readonly string[] = [
  // Konsulentens rapportutkast om en deltagare (ReportDraftDialog, sessionStorage)
  'jobin-rapportutkast:',
  // Utkast i utloggat läge eller när molnet inte svarar (services/cloud/utkast.ts)
  'drafts_',
] as const

/**
 * Rensar allt deltagarinnehåll ur localStorage och sessionStorage vid
 * utloggning. Anropas från `authStore.signOut()` — portalens enda logout-väg
 * (Sidebar + TopBar går båda via `useAuthStore().signOut()`). Rör INTE
 * språkval, temaval eller cookie-samtycke.
 *
 * sessionStorage tillkom 2026-12-27 (SX1): `cv-draft` stod i listan men skrivs
 * dit (hooks/useCVAutoSave.ts), så den raderades aldrig. Fliken lever vidare
 * efter utloggning, alltså även det.
 */
export function clearUserScopedStorage(
  lagren: ReadonlyArray<() => Storage> = [() => localStorage, () => sessionStorage],
  behall: readonly string[] = [],
): void {
  for (const lager of lagren) {
    try {
      const storage = lager()
      const medPrefix: string[] = []
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i)
        if (key && USER_SCOPED_STORAGE_PREFIXES.some((p) => key.startsWith(p))) medPrefix.push(key)
      }
      for (const key of [...USER_SCOPED_STORAGE_KEYS, ...medPrefix]) {
        if (!behall.includes(key)) storage.removeItem(key)
      }
    } catch {
      // lagringen kan vara otillgänglig (privat läge) — best effort
    }
  }
}

/**
 * SX6 (2026-12-28): vems är den lokala datan? Ett användar-id (inget innehåll)
 * sparas i båda lagren. Det står INTE i listan ovan: det måste överleva
 * utgången session och utloggning för att nästa konto ska kunna jämföras.
 * localStorage delas av alla flikar, sessionStorage är flikens egen, så varje
 * lager bär sin egen markering.
 */
export const DATA_AGARE_KEY = 'jobin-data-agare'

/** "Visa som" och demoläget (services/visaSomApi.ts). Byter konto med flit. */
const DEMO_NYCKLAR = ['jobin_visa_som', 'jobin_demo_ursprung', 'jobin_demo_konton'] as const

/** Gästsvar som ska följa med in i det konto som just skapas. */
const GAST_NYCKLAR = ['jobin-gast-yrkestest', 'jobin-gast-cv'] as const

function lasAgare(lager: () => Storage): string | null {
  try {
    return lager().getItem(DATA_AGARE_KEY)
  } catch {
    return null
  }
}

/**
 * Anropas för varje inloggad session. Ägde ett ANNAT konto den lokala datan
 * rensas den. Samma konto igen rör ingenting. Saknas markering (första gången)
 * går det inte att veta vems datan är, och då rensas inget.
 *
 * @param minnesId senaste id som den här fliken sett sedan sidan laddades
 * @returns true vid kontobyte, så att anroparen tömmer cache och stores
 */
export function rensaVidAgarbyte(nyttId: string, minnesId: string | null): boolean {
  const lokalAgare = lasAgare(() => localStorage)
  const flikAgare = lasAgare(() => sessionStorage)
  const bytIMinnet = minnesId !== null && minnesId !== nyttId
  const bytLokalt = lokalAgare !== null ? lokalAgare !== nyttId : bytIMinnet
  const bytIFliken = flikAgare !== null ? flikAgare !== nyttId : bytLokalt || bytIMinnet
  const behall = [...DEMO_NYCKLAR, ...GAST_NYCKLAR]

  if (bytLokalt) clearUserScopedStorage([() => localStorage], behall)
  if (bytIFliken) clearUserScopedStorage([() => sessionStorage], behall)
  sattDataAgare(nyttId)

  return bytIMinnet || bytLokalt || bytIFliken
}

export function sattDataAgare(id: string): void {
  for (const lager of [() => localStorage, () => sessionStorage]) {
    try {
      lager().setItem(DATA_AGARE_KEY, id)
    } catch {
      // best effort
    }
  }
}

/** Första besöket efter deploy: utgå från den profil som redan ligger sparad. */
export function sattDataAgareOmSaknas(id: string): void {
  if (lasAgare(() => localStorage) === null) sattDataAgare(id)
}

/** En människa loggar in själv: då är ett kvarlämnat demoläge slut. */
export function avslutaDemolage(): void {
  try {
    for (const key of DEMO_NYCKLAR) sessionStorage.removeItem(key)
  } catch {
    // best effort
  }
}

/** Sessionen tog slut: det fliken sparat för gäst och demo följer inte med vidare. */
export function rensaFlikenVidSessionsslut(): void {
  try {
    for (const key of [...DEMO_NYCKLAR, ...GAST_NYCKLAR]) sessionStorage.removeItem(key)
  } catch {
    // best effort
  }
}
