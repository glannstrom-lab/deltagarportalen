const { createClient } = require('@supabase/supabase-js');
const { getRateLimitClient } = require('./_utils/rate-limit-client.js');
const { logAiUsage } = require('./_utils/ai-usage-log');
// BL6 (2026-09-12): felrapport till Sentry, sanerad — se _utils/sentry.js
const { medFelrapport } = require('./_utils/sentry.js');
const { skapaPseudonymiserare, hamtaNamn } = require('./_utils/pseudonym.js');

// ============================================
// Modell-låsning (B18, 2026-08-05)
// ============================================
// `openai/gpt-oss-120b` är låst av kostnadsskäl — användarbeslut 2026-05-09,
// se docs/AI_MODEL_LOCKING.md. Byt ALDRIG modell utan explicit beslut.
//
// Varför en funktion i stället för fyra literaler: modellnamnet stod tidigare
// på fyra ställen i den här filen, och ett av dem läste dessutom
// `process.env.AI_MODEL_HAIKU` först — en kvarleva från Anthropic-eran som
// inte fanns någon annanstans i repot och som kommentaren bredvid påstod
// motsatsen om ("samma modell som AI_MODEL"). Var den satt i Vercels miljö
// körde följdfrågorna en annan modell än låsningen anger, utan att någon kod
// eller dokumentation avslöjade det. Nu finns exakt en väg till modellnamnet.
//
// `AI_MODEL` är kvar som dokumenterad rollback-spak (sätt den i Vercel om
// modellen behöver bytas i drift); den gäller då alla vägar samtidigt.
const LOCKED_MODEL = 'openai/gpt-oss-120b';

/**
 * KSL25 (beslut Mikael 2026-10-11): OpenRouter får bara skicka anropen till
 * leverantörer som varken sparar eller tränar på datan. gpt-oss-120b har 24 leverantörer
 * (mätt 2026-10-11), så urvalet räcker. Läggs bara här — Perplexity (edge-funktionerna)
 * har en enda leverantör och är redan avstängd för organisationer.
 */
const OPENROUTER_PROVIDER = {
  // EU först (beslut Mikael 2026-10-11): Amazon Bedrock i Irland. Reserv tillåts, så AI
  // slutar aldrig fungera om Bedrock är nere — reserven följer data_collection: 'deny'.
  order: ['amazon-bedrock/eu-west-1'],
  allow_fallbacks: true,
  data_collection: 'deny',
};

/**
 * KF8 (beslut Mikael 2026-10-18): konton kopplade till en organisation (personal i
 * organization_members, eller deltagare vars konsulent tillhör en organisation via
 * my_ai_policy) får BARA Bedrock i Irland — ingen reserv. Är Irland nere får de ett
 * ärligt fel i stället för ett svar från en leverantör utanför EU. Det är det som gör
 * att säljmaterialet får säga "AI-data stannar i EU" om organisationers konton.
 * Övriga (fristående deltagare) behåller reserven ovan.
 * Mätt 2026-10-18: 6 av 6 anrop svarade från Amazon Bedrock, 2,2–4,7 s.
 */
const OPENROUTER_PROVIDER_EU_STRIKT = {
  // allow_fallbacks: false = bara leverantörerna i order används (OpenRouters provider routing).
  order: ['amazon-bedrock/eu-west-1'],
  allow_fallbacks: false,
  data_collection: 'deny',
};


/** Enda källan till modellnamnet i den här filen. Lägg aldrig till en till. */
function resolveModel() {
  return process.env.AI_MODEL || LOCKED_MODEL;
}

// ============================================
// SECURITY: Input Sanitization (paritet med supabase/functions/ai-assistant)
// ============================================

// ============================================
// SECURITY: Server-side PII-sanering (B29, 2026-08-12)
// ============================================
// Servern saniterade tidigare BARA `[<>]` ovan — prompt-injection-skydd, INTE
// PII-sanering. Klientens `sanitizeForAi` (client/src/lib/piiSanitizer.ts) gör
// den riktiga PII-strippningen, men den körs bara i webbläsaren. En direkt
// POST mot /api/ai (curl, devtools, en framtida integration) gick alltså
// igenom med personnummer och bankkontonummer intakta ända till OpenRouter —
// bevisat live. Klientsaneringen är ingen sanering; den är en artighet som
// går att kringgå. Servern måste sanera OBEROENDE av vad klienten gjorde.
//
// Mönstren är PORTERADE (inte importerade) från piiSanitizer.ts: den filen är
// ESM/TypeScript som Vite bygger för webbläsaren, den här filen är en
// CommonJS Vercel-funktion — samma klient/server-gräns som redan finns för
// ART9_FUNCTIONS (se synk-kommentaren i aiApi.ts). HÅLL MÖNSTREN I SYNK MED
// piiSanitizer.ts MANUELLT — ändras ett regex där, ändra det här också.
//
// Strategi: MASKERA, avvisa inte. Ett regexbaserat personnummer-/bankkonto-
// mönster ger då och då falska positiva (långa referensnummer, vissa datum-
// kombinationer) — att avvisa hela anropet på en falsk positiv gör
// funktionen oanvändbar för ett legitimt ärende. Ingen av mallarna i PROMPTS
// nedan behöver en riktig e-post/telefon/personnummer/bankkonto i själva
// PROMPTEN för att generera sitt svar (enda undantaget är `data.name` i
// `profile-summary`, som är ett namn, inte en kontrolluppgift) — så en
// maskerad platshållare kostar ingen funktionalitet.
//
// E-post och telefon MASKERAS här (till skillnad från klienten, som bara
// VARNAR och behåller dem obrutna) — uppdraget (B29) kräver dem uttryckligen,
// och ingen prompt-mall behöver dem för att fungera.

/** Luhn-algoritmen — identisk med piiSanitizer.ts. */
function luhnCheck(digits) {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits[i], 10);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

/**
 * Publika myndighetsnummer som släpps igenom — EXAKT match på siffrorna, aldrig
 * prefix. Var tidigare `[BORTTAGET-BANKKONTO]` (0771-416 416 har bankmönstrets
 * 4+3+3 siffror) och sedan `[BORTTAGET-TELEFON]`. HÅLL I SYNK med PUBLIKA_NUMMER
 * i client/src/lib/piiSanitizer.ts (där källorna står). CSN är utelämnat: obelagt.
 */
const PUBLIKA_NUMMER = new Set(['0771416416', '0771524524', '0771567567', '1177', '112', '11414']);
const aerPubliktNummer = (match) => PUBLIKA_NUMMER.has(match.replace(/\D/g, ''));

/**
 * Maskerar PII i en sträng innan den kan nå en AI-prompt. Ordningen är
 * medveten: IBAN före bankkonto (siffrorna överlappar annars).
 */
function stripPii(text) {
  if (typeof text !== 'string' || !text) return text;
  let out = text;

  // Svenska personnummer/samordningsnummer: YYYYMMDD-XXXX, YYMMDD-XXXX,
  // YYMMDD+XXXX, YYYYMMDDXXXX — med och utan sekel, med och utan bindestreck.
  out = out.replace(
    /\b(?:19|20)?\d{2}(?:0[1-9]|1[0-2])(?:[0-2][0-9]|3[01]|[6-8][0-9]|9[01])\s*[-+]?\s*\d{4}\b/g,
    '[BORTTAGET-PERSONNUMMER]'
  );

  // Kreditkortsnummer (Luhn-verifierat) — grov match, sedan checksumma.
  out = out.replace(/\b(?:\d[ -]?){12,18}\d\b/g, (match) => {
    const digits = match.replace(/\D/g, '');
    return digits.length >= 13 && digits.length <= 19 && luhnCheck(digits)
      ? '[BORTTAGET-KORTNUMMER]'
      : match;
  });

  // IBAN — svensk: SE + 22 tecken. Måste köras FÖRE bankRegex.
  out = out.replace(
    /\bSE\d{2}\s?\d{4}\s?\d{4}\s?\d{4}\s?\d{4}\s?\d{4}\b/gi,
    '[BORTTAGET-IBAN]'
  );

  // Svenska bankkonto (clearing + nummer), PlusGiro, BankGiro.
  out = out.replace(/\b\d{4,5}[\s-]\d{3,4}[\s-]\d{3,4}(?:[\s-]\d{1,4})?\b/g, (match) => {
    const digits = match.replace(/\D/g, '');
    if (aerPubliktNummer(match)) return match;
    return digits.length >= 10 && digits.length <= 16 ? '[BORTTAGET-BANKKONTO]' : match;
  });

  // E-post.
  out = out.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[BORTTAGET-EPOST]');

  // Svenska telefonnummer: 070-XXX XX XX, +46 70 XXX XX XX, 08-XX XX XX, etc.
  out = out.replace(/(?:(?<![\w+])\+46[-\s]?|\b0046[-\s]?|\b0)(?:\d[-\s]?){8,11}\b/g, (match) =>
    aerPubliktNummer(match) ? match : '[BORTTAGET-TELEFON]'
  );

  return out;
}

/**
 * Sanera en sträng innan den interpoleras i en AI-prompt.
 * Tar bort potentiella HTML/XML-taggar, maskerar PII (B29) och kapar längd
 * för att förhindra prompt-injection och token-overflow.
 */
function sanitizeInput(input, maxLength = 5000) {
  if (input == null) return '';
  const withoutTags = String(input).slice(0, maxLength).replace(/[<>]/g, '');
  return stripPii(withoutTags).trim();
}

/**
 * Rekursivt sanera alla strängvärden i ett data-objekt.
 * Bevarar struktur (arrays, nested objects, numbers, booleans).
 * Anropas i toppen av handler så att efterföljande PROMPTS-templates får
 * redan saniterad data — ingen sanering behövs sedan i prompt-templates.
 */
function sanitizeAll(obj, depth = 0, maxLength = 5000) {
  if (depth > 10) return obj; // Recursion safety
  if (obj == null) return obj;
  if (typeof obj === 'string') return sanitizeInput(obj, maxLength);
  if (Array.isArray(obj)) return obj.map((v) => sanitizeAll(v, depth + 1));
  if (typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = sanitizeAll(
        v,
        depth + 1,
        Object.prototype.hasOwnProperty.call(LANGA_FALT, k) ? LANGA_FALT[k] : 5000,
      );
    }
    return out;
  }
  return obj; // numbers, booleans
}

/**
 * Fält som en prompt uttryckligen läser längre än standardtaket på 5 000 tecken.
 *
 * 2026-09-24: CV-importen (`cv-import`, `cv-import-erfarenhet`) läser
 * `cvText.substring(0, 10000)` — men saneringen ovan hade redan kapat texten vid
 * 5 000. Ett CV på två sidor är 5 000–9 000 tecken, och det som föll bort var
 * slutet: äldre tjänster och hela utbildningsavsnittet. Modellen fick aldrig se
 * dem, och prompten förbjuder den (med rätta) att gissa — så importen lämnade
 * utbildningen tom utan att någon kunde se varför. Klienten kapar inte texten
 * (`CVImportModal` skickar hela filens text).
 *
 * Taket här ska vara detsamma som promptens egen `substring`. Vaktat av
 * src/test/api-ai-cvtext-langd.test.ts.
 */
const LANGA_FALT = { cvText: 10000 };

// KA3 (2026-09-12): promptbiblioteket och dess delade konstanter (REGELVERKSREGEL,
// SANNINGSREGEL, AGENT_PROMPTS m.fl.) bor i ./_prompts/ — en fil per domän och
// sammansättningen (inkl. sanningsregeln på varje prompt) i ./_prompts/index.js.
const { PROMPTS } = require('./_prompts');
const { citatFinnsIAnnons, normalisera, ANNONS_MAX } = require('./_prompts/_annons');
const { valideraSkal } = require('./_prompts/_matchskal'); // AIX9
const berattelse = require('./_prompts/_berattelse'); // AIX4
const forstaSteg = require('./_prompts/_forstasteg'); // AIX7
const { validera: valideraRattstavning } = require('./_prompts/_rattstavning');
const { validera: valideraTal } = require('./_prompts/_tal');
const { validera: valideraVardag } = require('./_prompts/_vardag'); // AIX2
const { validera: valideraSprak } = require('./_prompts/_sprakvalidering');
const { validera: valideraNamndtext } = require('./_prompts/_namndtext'); // AIX16
const { validera: valideraAktivitetsforslag } = require('./_prompts/_aktivitetsforslag'); // AIX21

// ============================================
// Rate Limiting Configuration
// ============================================

// Rate limits per AI function (requests per 15 minutes)
const RATE_LIMITS = {
  'personligt-brev': { limit: 10, windowMinutes: 15 },
  'cv-writing': { limit: 20, windowMinutes: 15 },
  'intervju-simulator': { limit: 20, windowMinutes: 15 },
  'intervju-sammanfattning': { limit: 10, windowMinutes: 15 },
  'karriarplan': { limit: 5, windowMinutes: 15 },
  'kompetensgap': { limit: 10, windowMinutes: 15 },
  'adaptation-recommendations': { limit: 10, windowMinutes: 15 },
  'adaptation-conversation': { limit: 10, windowMinutes: 15 },
  'cv-jobbmatchning': { limit: 10, windowMinutes: 15 },
  // CV-importen är TVÅ anrop som körs parallellt (rubrikdelen och
  // erfarenhetsdelen). Uppmätt mot prod 2026-08-19: den låsta modellen ger
  // ~9 tokens/s, och Vercel-funktionen dör vid 60 s. Ett odelat anrop som
  // skulle återge ett helt CV krävde 800–1200 tokens ut och timade ut med
  // 504 för varje CV av normal längd. Två mindre svar hinner klart.
  'cv-import': { limit: 10, windowMinutes: 60 },
  'cv-import-erfarenhet': { limit: 10, windowMinutes: 60 },
  'linkedin-optimering': { limit: 15, windowMinutes: 15 },
  'profile-summary': { limit: 10, windowMinutes: 15 },
  'chatbot': { limit: 30, windowMinutes: 15 },
  'ai-team-chat': { limit: 50, windowMinutes: 15 },
  'vecko-reflektion': { limit: 5, windowMinutes: 60 },
  'konsulent-rapportutkast': { limit: 10, windowMinutes: 15 },
  'konsulent-lagesbild': { limit: 20, windowMinutes: 15 },
  'konsulent-journalpost': { limit: 40, windowMinutes: 15 }, // AIX11 — det konsulenten gör flest gånger per dag
  'konsulent-namndtext': { limit: 10, windowMinutes: 15 }, // AIX16 — en text per kvartal och chef
  'konsulent-aktivitetsforslag': { limit: 30, windowMinutes: 15 }, // AIX21
  // AIX1/AIX5/AIX6 (2026-10-27): deltagarens ansökningsstöd.
  'annons-forklaring': { limit: 15, windowMinutes: 15 },
  'annons-matchning': { limit: 15, windowMinutes: 15 }, // AIX9
  'samtalsmanus': { limit: 10, windowMinutes: 15 },
  'uppfoljningsmejl': { limit: 10, windowMinutes: 15 },
  // AIX4 (2026-10-30): en omgång = en händelse och upp till fyra följdfrågor.
  'intervju-berattelse': { limit: 20, windowMinutes: 15 },
  // AIX27 (2026-10-30): rättstavning av eget brev.
  'ratta-stavning': { limit: 15, windowMinutes: 15 },
  'vad-har-jag-med-mig': { limit: 10, windowMinutes: 15 }, // AIX2
  'rensa-tal': { limit: 15, windowMinutes: 15 }, // AIX8
  // AIX24/AIX29 (2026-10-30): språkstöd.
  'myndighetsbrev': { limit: 10, windowMinutes: 15 },
  'gor-mindre': { limit: 15, windowMinutes: 15 },
  'default': { limit: 20, windowMinutes: 15 }
};

// In-memory fallback för rate limiting när Supabase-RPC failar. Serverless →
// per-instans (delas ej mellan varma instanser), men förhindrar att en
// enskild instans blir helt obegränsad vid DB-avbrott (fail-closed-ish istället
// för fail-open). Föredras framför att släppa igenom allt.
const rlFallbackStore = new Map();
function rateLimitFallback(userId, functionName, config) {
  const key = `${userId}:${functionName}`;
  const now = Date.now();
  const windowMs = config.windowMinutes * 60 * 1000;
  const entry = rlFallbackStore.get(key);
  if (!entry || now > entry.resetTime) {
    rlFallbackStore.set(key, { count: 1, resetTime: now + windowMs });
    return { allowed: true, remaining: config.limit - 1, resetIn: windowMs };
  }
  if (entry.count >= config.limit) {
    return { allowed: false, remaining: 0, resetIn: Math.max(0, entry.resetTime - now) };
  }
  entry.count++;
  return { allowed: true, remaining: config.limit - entry.count, resetIn: Math.max(0, entry.resetTime - now) };
}

/**
 * Check rate limit using Supabase distributed storage
 * @param {object} supabase - Supabase client
 * @param {string} userId - User ID for rate limiting
 * @param {string} functionName - AI function name
 * @returns {Promise<{allowed: boolean, remaining: number, resetIn: number}>}
 */
/**
 * Är `fn` en funktion i promptbiblioteket? Egen nyckel, inte ärvd — se
 * valideringen i handlern.
 * @param {unknown} fn
 * @returns {fn is string}
 */
function arKandFunktion(fn) {
  return typeof fn === 'string' && Object.prototype.hasOwnProperty.call(PROMPTS, fn);
}

async function checkRateLimit(supabase, userId, functionName) {
  const config = Object.prototype.hasOwnProperty.call(RATE_LIMITS, functionName)
    ? RATE_LIMITS[functionName]
    : RATE_LIMITS.default;

  try {
    const { data, error } = await supabase.rpc('check_rate_limit', {
      p_identifier: userId,
      p_endpoint: `ai-${functionName}`,
      p_max_requests: config.limit,
      p_window_minutes: config.windowMinutes
    });

    if (error) {
      console.error('[RateLimit] Supabase error, using in-memory fallback:', error.message);
      return rateLimitFallback(userId, functionName, config);
    }

    if (data && data.length > 0) {
      const result = data[0];
      const resetIn = result.reset_at
        ? Math.max(0, new Date(result.reset_at).getTime() - Date.now())
        : config.windowMinutes * 60 * 1000;

      return {
        allowed: result.allowed,
        remaining: result.remaining || 0,
        resetIn
      };
    }

    return { allowed: true, remaining: config.limit, resetIn: 0 };
  } catch (err) {
    console.error('[RateLimit] Error, using in-memory fallback:', err.message);
    return rateLimitFallback(userId, functionName, config);
  }
}

// ============================================
// Daily Token Cap (C4) — kostnadsskydd per användare
// ============================================
// Räkna tokens_used per dygn från ai_usage_logs. Block om > N.
// Default 50k tokens/dygn räcker för normal användning men stoppar
// abuse där en user kunde bränna 16M tokens/dygn inom rate-limit.
const DAILY_TOKEN_CAP = parseInt(process.env.AI_DAILY_TOKEN_CAP || '50000', 10);

async function checkDailyTokenCap(serviceClient, userId) {
  if (!serviceClient || !userId) return { allowed: true, used: 0 };
  try {
    const { data, error } = await serviceClient
      .from('ai_usage_logs')
      .select('tokens_used')
      .eq('user_id', userId)
      .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
    if (error) {
      console.warn('[TokenCap] query failed (allowing):', error.message);
      return { allowed: true, used: 0 };
    }
    const used = (data || []).reduce((sum, row) => sum + (row.tokens_used || 0), 0);
    return {
      allowed: used < DAILY_TOKEN_CAP,
      used,
      limit: DAILY_TOKEN_CAP,
      remaining: Math.max(0, DAILY_TOKEN_CAP - used),
    };
  } catch (err) {
    console.warn('[TokenCap] threw (allowing):', err.message);
    return { allowed: true, used: 0 };
  }
}

// ============================================
// Art. 9-samtyckesgrind (UX13, 2026-08-03)
// ============================================
// Funktioner som tar emot SÄRSKILDA KATEGORIER av personuppgifter (GDPR art. 9)
// — hälsa, mående, funktionsnedsättning, behov av arbetsplatsanpassning.
// För dem finns ingen laglig grund utan UTTRYCKLIGT samtycke (art. 9.2.a), och
// data går vidare till OpenRouter i USA. Klientens AiConsentGate räcker inte:
// den går att kringgå med ett direkt POST mot /api/ai.
//
// Medvetet UTANFÖR listan:
//  - Konsulentfunktionen (`konsulent-rapportutkast`) behandlar en
//    ANNAN persons uppgifter än den inloggade. Att grinda dem på konsulentens
//    eget `ai_consent_at` vore fel person och falsk trygghet — deras rättsliga
//    grund är en egen fråga för AI-juristen (ROADMAP A2).
//  - Övriga funktioner (CV, brev, intervju, kompetensgap …) är art. 6-data.
//    Att grinda ALL AI på samtycket är ett produktbeslut för Mikael — 75 av 92
//    profiler saknar `ai_consent_at` (mätt i prod 2026-08-03), så det skulle
//    släcka AI för 82 % av användarna. Ligger i ROADMAP:s beslutslogg.
const ART9_FUNCTIONS = new Set([
  'vecko-reflektion',            // dagboksanteckningar + måendeloggar
  'adaptation-recommendations',  // behov av arbetsplatsanpassning
  'adaptation-conversation',     // samma behov, formulerade till arbetsgivaren
  // B16 (2026-08-05): AI-team-chatten skickar art. 9-data om användaren SJÄLV.
  // Inte som en teoretisk möjlighet — det byggs in i prompten:
  //   - `useAITeamContext.ts:421-427` lägger ett [ENERGINIVÅ]-block för
  //     agenten `arbetsterapeut`
  //   - `:295-309` lägger [STÖDMÅL] med `supportGoals.challenges` för
  //     `arbetsterapeut` och `motivationscoach` — personens egna beskrivna
  //     hinder, i praktiken hälsa/funktionsnedsättning
  //   - `AGENT_PROMPTS.arbetsterapeut` nedan säger uttryckligen att agenten
  //     har tillgång till användarens energinivå
  // Att den låg utanför listan var ett förbiseende, inte ett beslut — de tre
  // raderna ovan skrevs innan AI-teamet fick sin kontextbyggare.
  'ai-team-chat',
]);

/**
 * Kontrollerar art. 9-samtycke för den inloggade användaren.
 *
 * **Fail closed.** Går uppslaget inte att göra vet vi inte om samtycke finns,
 * och då får särskilda kategorier inte lämna portalen. Det är motsatt policy
 * mot token-taket ovan (som släpper igenom vid fel) — där är risken en kostnad,
 * här är risken en olaglig överföring.
 *
 * @param {object} supabase - klient som bär användarens token i
 *   `global.headers.Authorization`, så att uppslaget går som `authenticated`
 *   och RLS släpper fram den egna profilraden. En klient byggd på enbart
 *   anon-nyckeln går som `anon` och får 0 rader — då nekar den här grinden
 *   alla, för alltid (A19). Skicka aldrig in den oautentiserade klienten.
 * @param {string} userId
 */
async function checkArt9Consent(supabase, userId) {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('ai_consent_at, ai_enabled')
      .eq('id', userId)
      .single();
    if (error || !data) {
      console.warn('[Art9Consent] uppslag misslyckades (blockerar):', error?.message);
      return { allowed: false, reason: 'lookup_failed' };
    }
    if (!data.ai_consent_at) return { allowed: false, reason: 'no_consent' };
    // ai_enabled är default TRUE; bara explicit FALSE är en art. 21-invändning
    if (data.ai_enabled === false) return { allowed: false, reason: 'opted_out' };
    return { allowed: true };
  } catch (err) {
    console.warn('[Art9Consent] kastade (blockerar):', err.message);
    return { allowed: false, reason: 'lookup_failed' };
  }
}

// ============================================
// Allmän AI-av-grind (B28, 2026-08-12)
// ============================================
// `profiles.ai_enabled` är användarens GENERELLA på/av-brytare för AI (GDPR
// art. 21 — invändning mot profilering, se useAiConsent.ts). Inställnings-
// sidans knapp heter "Pausa AI" och texten lovar "AI-funktioner är pausade"
// — inte "art. 9-funktionerna är pausade". Innan den här ändringen kollades
// `ai_enabled` bara INUTI `checkArt9Consent`, dvs för de 4 funktionerna i
// ART9_FUNCTIONS. Bevisat live: med `ai_enabled = false` svarade både
// `personligt-brev` och `chatbot` HTTP 200 — 14 av 18 funktioner skickade
// alltså användarens uppgifter till OpenRouter trots att personen stängt av
// AI i Inställningar.
//
// Samma policy som art. 9-grinden ovan: FAIL CLOSED. Går uppslaget fel vet vi
// inte om personen har stängt av AI, och kostnaden för att gissa fel är en
// överföring personen uttryckligen invänt mot — inte en kostnad i kronor.
// Det är den MOTSATTA policyn mot `checkDailyTokenCap` nedan (som failar
// open, för att dess fel bara kostar pengar). Harmonisera dem ALDRIG till
// samma beteende — se CLAUDE.md, lärdomen "Fail closed vs. fail open".
//
// Medvetet UNDANTAGNA — namngivna, inte tyst utelämnade (samma resonemang
// som ART9_FUNCTIONS ovan): konsulentfunktionen behandlar en ANNAN
// persons uppgifter (deltagarens) på uppdrag av den inloggade konsulenten.
// Konsulentens EGEN "Pausa AI"-brytare är fel kontroll för deltagarens data
// — deltagarens rätt att invända mot att konsulenten kör AI på deras
// journal-/aktivitetsdata är en öppen fråga för AI-juristen (ROADMAP A2),
// inte löst här. Art. 6-funktionerna (CV, brev, intervju, kompetensgap …)
// är INTE undantagna — de är precis den läcka B28 hittade.
const AI_ENABLED_EXEMPT_FUNCTIONS = new Set([
  'konsulent-rapportutkast',
  'konsulent-lagesbild', // KF6 — samma resonemang: deltagarens data, personalens anrop
  'konsulent-journalpost', // AIX11 — stolpar om deltagaren, personalens anrop
  'konsulent-namndtext', // AIX16 — aggregerade tal, men organisationens data och personalens anrop
  'konsulent-aktivitetsforslag', // AIX21 — målet om en deltagare, personalens anrop
]);

// SX4 (2026-12-27): spärr A2. Journalpost, nämndtext och aktivitetsförslag är
// dolda i gränssnittet tills juristfrågan om rättslig grund är besvarad; servern
// nekar dem också, så det inte räcker att gå förbi knapparna. Sätt true bara
// tillsammans med `src/components/consultant/a2Sparr.ts` (testet
// src/test/api-ai-a2-sparr.test.ts faller om de går isär). Rapportutkastet och
// lägesbilden är synliga i dag och spärras inte.
const A2_BESVARAD = false;
const A2_FUNKTIONER = new Set([
  'konsulent-journalpost',
  'konsulent-namndtext',
  'konsulent-aktivitetsforslag',
]);

/**
 * Kontrollerar den inloggade användarens `profiles.ai_enabled` — den
 * allmänna AI-av-brytaren. Skild från `checkArt9Consent` ovan (som redan
 * kontrollerar `ai_enabled` OCH `ai_consent_at` för ART9_FUNCTIONS); den här
 * funktionen anropas för alla ÖVRIGA funktioner utom
 * `AI_ENABLED_EXEMPT_FUNCTIONS`.
 *
 * **Fail closed** — se motivering ovan.
 *
 * @param {object} supabase - måste vara den RLS-medvetna, tokenbärande
 *   klienten (`supabaseAsUser`), ALDRIG den oautentiserade — se A19-
 *   kommentaren vid `supabaseAsUser` i handlern. En anon-klient ger 0 rader
 *   och den här grinden nekar då alla, för alltid.
 * @param {string} userId
 */
async function checkAiEnabled(supabase, userId) {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('ai_enabled')
      .eq('id', userId)
      .single();
    if (error || !data) {
      console.warn('[AiEnabledGate] uppslag misslyckades (blockerar):', error?.message);
      return { allowed: false, reason: 'lookup_failed' };
    }
    // ai_enabled är default TRUE; bara explicit FALSE är en art. 21-invändning
    if (data.ai_enabled === false) return { allowed: false, reason: 'opted_out' };
    return { allowed: true };
  } catch (err) {
    console.warn('[AiEnabledGate] kastade (blockerar):', err.message);
    return { allowed: false, reason: 'lookup_failed' };
  }
}

/**
 * Organisationens AI-brytare (kommunspåret, PUB-avvikelse 5). En kommun kan
 * stänga AI för ALLA deltagare kopplade till dess konsulenter, oavsett
 * deltagarens egen `ai_enabled`. Läses genom vyn `my_ai_policy`
 * (migration 20260912010000), som körs med ägarens rättigheter och filtrerar
 * på auth.uid() — därför MÅSTE klienten vara den tokenbärande
 * `supabaseAsUser`, precis som för `checkAiEnabled` (A19-fällan).
 *
 * Ingen rad = deltagaren är inte kopplad till någon organisation = ingen spärr.
 * Fail closed vid uppslagsfel, samma policy som de två andra grindarna:
 * kostnaden för att gissa fel är en behandling kommunen förbjudit.
 */
async function checkOrgAiEnabled(supabase, userId) {
  if (!supabase || !userId) return { allowed: false, reason: 'lookup_failed' };
  try {
    const { data, error } = await supabase.from('my_ai_policy').select('org_name, ai_enabled');
    if (error) {
      console.warn('[OrgAiGate] uppslag misslyckades (blockerar):', error.message);
      return { allowed: false, reason: 'lookup_failed' };
    }
    const sparr = (data || []).find((r) => r && r.ai_enabled === false);
    if (sparr) return { allowed: false, reason: 'org_disabled', orgName: sparr.org_name || null };
    // KF8: en rad = deltagaren hör till en organisation → strikt EU.
    return { allowed: true, orgKopplad: (data || []).length > 0 };
  } catch (err) {
    console.warn('[OrgAiGate] kastade (blockerar):', err.message);
    return { allowed: false, reason: 'lookup_failed' };
  }
}

/**
 * 2026-09-24: de undantagna funktionerna (AI_ENABLED_EXEMPT_FUNCTIONS) är
 * PERSONALENS verktyg — och det var bara ett antagande. Servern kontrollerade
 * aldrig vem som anropade. En vanlig deltagare kunde POSTa
 * `konsulent-rapportutkast` direkt och fick då:
 *  - ingen kontroll av sin egen `ai_enabled` (funktionen är undantagen), och
 *  - ingen organisationsspärr: personalgrinden nedan läser
 *    `organization_members`, där deltagare inte står — de är kopplade via
 *    `consultant_participants`, som bara `my_ai_policy`-grinden läser.
 * En kommun som stängt av AI för sina deltagare kunde alltså ändå få deras
 * text skickad till OpenRouter, en POST bort. Klientens ruttvakt på
 * /consultant hjälper inte: den är en artighet, inte en kontroll.
 *
 * Fail closed. `role` eller `roles` räcker (flerrollskonton bär rollen i
 * arrayen). Klienten MÅSTE vara den tokenbärande `supabaseAsUser` (A19).
 */
const PERSONALROLLER = ['CONSULTANT', 'ADMIN', 'SUPERADMIN'];

async function checkArPersonal(supabase, userId) {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('role, roles')
      .eq('id', userId)
      .single();
    if (error || !data) {
      console.warn('[PersonalGate] uppslag misslyckades (blockerar):', error?.message);
      return { allowed: false, reason: 'lookup_failed' };
    }
    const roller = [data.role, ...(Array.isArray(data.roles) ? data.roles : [])];
    if (roller.some((r) => PERSONALROLLER.includes(String(r || '').toUpperCase()))) {
      return { allowed: true };
    }
    return { allowed: false, reason: 'not_staff' };
  } catch (err) {
    console.warn('[PersonalGate] kastade (blockerar):', err.message);
    return { allowed: false, reason: 'lookup_failed' };
  }
}

/**
 * BL2 (2026-09-20): organisationens AI-brytare för PERSONALENS egna anrop.
 *
 * `checkOrgAiEnabled` ovan läser vyn `my_ai_policy`, som filtrerar på
 * `consultant_participants.participant_id = auth.uid()` — den svarar alltså
 * bara för DELTAGARE. En konsulent som kör `konsulent-rapportutkast` fick
 * därför aldrig någon org-spärr, och funktionen är dessutom undantagen från
 * den personliga brytaren (AI_ENABLED_EXEMPT_FUNCTIONS). Nettot: en kommun som
 * stängt av AI för hela organisationen kunde ändå få deltagardata skickad till
 * OpenRouter genom konsulentens rapportverktyg — medan B2B-sidan lovade
 * motsatsen ("AI-funktionerna kan stängas av för hela organisationen").
 *
 * Det här är INTE den öppna frågan i ROADMAP A2. A2 gäller deltagarens rätt
 * att invända mot att konsulenten kör AI på hens journaldata — en fråga för
 * AI-juristen. Det här är den personuppgiftsANSVARIGES egen instruktion till
 * biträdet: säger kommunen nej till AI, gäller det kommunens egen personal.
 *
 * Kräver service role: `organizations` är inte läsbar för medlemmen själv.
 * **Fail closed**, samma policy som de tre andra grindarna — kostnaden för att
 * gissa fel är en behandling kommunen uttryckligen förbjudit.
 */
async function checkPersonalOrgAiEnabled(serviceClient, userId) {
  if (!serviceClient || !userId) return { allowed: false, reason: 'lookup_failed' };
  try {
    const { data, error } = await serviceClient
      .from('organization_members')
      .select('org_id, organizations!inner(name, ai_enabled)')
      .eq('user_id', userId);
    if (error) {
      console.warn('[PersonalOrgAiGate] uppslag misslyckades (blockerar):', error.message);
      return { allowed: false, reason: 'lookup_failed' };
    }
    for (const rad of data || []) {
      const o = rad && rad.organizations;
      const orgs = Array.isArray(o) ? o : o ? [o] : [];
      const sparr = orgs.find((r) => r && r.ai_enabled === false);
      if (sparr) return { allowed: false, reason: 'org_disabled', orgName: sparr.name || null };
    }
    // KF8: personal med minst ett medlemskap → strikt EU.
    return { allowed: true, orgKopplad: (data || []).length > 0 };
  } catch (err) {
    console.warn('[PersonalOrgAiGate] kastade (blockerar):', err.message);
    return { allowed: false, reason: 'lookup_failed' };
  }
}

/** checkPersonalOrgAiEnabled med service-klienten; saknas nyckeln: fail closed. */
async function personalOrgGrind(userId) {
  const SERVICE_KEY_ORG = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  const SUPABASE_URL_ORG = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  if (!SUPABASE_URL_ORG || !SERVICE_KEY_ORG) return { allowed: false, reason: 'lookup_failed' };
  return checkPersonalOrgAiEnabled(
    createClient(SUPABASE_URL_ORG, SERVICE_KEY_ORG, { auth: { persistSession: false, autoRefreshToken: false } }),
    userId,
  );
}

// ============================================
// Retry-helper för OpenRouter (C6)
// ============================================
// Retrierar 5xx + 429 från OpenRouter med exponential backoff.
// 2 retries totalt → räddar ~80% av tillfälliga 502/503/529-fel.
//
// Tidsgräns för SSE-grenen (ai-team-chat + stream), räknad för hela strömmen
// inklusive följdfrågorna. maxDuration för api/ai.js är 60 s (vercel.json);
// auth, rate limit och grindarna tar några sekunder före strömmen, så 45 s
// lämnar marginal att skriva ett ärligt felmeddelande och [DONE] i stället
// för att Vercel dödar funktionen mitt i en rad.
const STROM_TIDSGRANS_MS = 45_000;

// 2026-09-29: anropet hade ingen tidsgräns. Ett OpenRouter som hängde höll
// funktionen till Vercels maxDuration (60 s), som då dog utan svar — och med
// två retries och backoff kunde en enda hängande begäran multipliceras. Varje
// försök har nu en egen gräns, och hela anropet en gemensam budget så att vi
// alltid hinner svara ärligt före 60 s.
const OPENROUTER_FORSOK_MS = 20_000;
const OPENROUTER_TOTAL_MS = 50_000;

async function fetchWithRetry(url, options, maxRetries = 2, forsokMs = OPENROUTER_FORSOK_MS, totalMs = OPENROUTER_TOTAL_MS) {
  const borjade = Date.now();
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const kvar = totalMs - (Date.now() - borjade);
    try {
      const signal = AbortSignal.timeout(Math.max(1, Math.min(forsokMs, kvar)));
      const response = await fetch(url, { ...options, signal: options?.signal ? AbortSignal.any([options.signal, signal]) : signal });
      // 5xx + 429 → retry. Annars returnera direkt (succees eller permanenta fel)
      if (response.ok || (response.status < 500 && response.status !== 429)) {
        return response;
      }
      lastError = new Error(`HTTP ${response.status}`);
      const backoff = 2000 * Math.pow(2, attempt); // 2s, 4s
      if (attempt < maxRetries && Date.now() - borjade + backoff < totalMs) {
        console.warn(`[AI] ${response.status} from OpenRouter, retry ${attempt + 1}/${maxRetries} in ${backoff}ms`);
        await new Promise(r => setTimeout(r, backoff));
        continue;
      }
      return response; // sista försöket eller slut på budget: returnera vad vi har
    } catch (err) {
      lastError = err;
      const backoff = 2000 * Math.pow(2, attempt);
      if (attempt < maxRetries && Date.now() - borjade + backoff < totalMs) {
        console.warn(`[AI] Network error, retry ${attempt + 1}/${maxRetries} in ${backoff}ms:`, err.message);
        await new Promise(r => setTimeout(r, backoff));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError;
}

// ============================================
// Security: Allowed origins for CORS
// ============================================
const ALLOWED_ORIGINS = [
  // Produktionsdomanen. www.jobin.se STAR FORST: ALLOWED_ORIGINS[0] ar vad ett okant
  // ursprung far tillbaka i getCorsHeaders. (jobin.se svarar 307 till www.)
  // deltagarportalen.se ar borttagen 2026-09-24 (BS1): domanen ar avregistrerad
  // (NXDOMAIN) och kan tas av vem som helst. Vaktat av cors-avregistrerad-doman.test.ts.
  'https://www.jobin.se',
  'https://jobin.se',
  'https://deltagarportalen.vercel.app',
  'https://deltagarportal.vercel.app',
  // Environment-specific frontend URL
  process.env.FRONTEND_URL,
  // Allow localhost in development only
  ...(process.env.NODE_ENV !== 'production' ? [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:3000',
    'http://127.0.0.1:5173'
  ] : []),
  // Deployens egen URL. Vercel satter dessa per deployment - de kan inte sattas av
  // nagon annans projekt, till skillnad fran den gamla namnmatchningen (A32).
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
  process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : null,
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : null,
].filter(Boolean);

/**
 * A32 (2026-09-01) - den gamla preview-regexen var forfalskningsbar.
 *
 * Den matchade VILKEN vercel.app-deploy som helst vars projektnamn borjar med
 * `deltagarportal`. Vem som helst kan skapa ett Vercel-projekt med det namnet och far da
 * en URL pa formen `deltagarportalen-<hash>-<egen-team-slug>.vercel.app`.
 *
 * Bevisat mot skarp drift 2026-09-01:
 *   curl -i -X POST https://www.jobin.se/api/ai
 *        -H 'Origin: https://deltagarportalen-abc123-evilteam.vercel.app'
 *   -> Access-Control-Allow-Origin reflekterade angriparens origin,
 *      och svaret bar dessutom credentials-rubriken.
 * (En helt frammande origin foll korrekt tillbaka pa deltagarportalen.se - numera
 *  www.jobin.se, eftersom deltagarportalen.se ar avregistrerad, BS1 2026-09-24.)
 *
 * ATGARD: monstermatchningen ar borta. I stallet tillater varje deploy SIN EGEN URL,
 * hamtad ur Vercels systemvariabler. De satts av plattformen per deployment och kan inte
 * sattas av nagon annans projekt, sa previews fortsatter fungera medan gissningsytan ar noll.
 *
 * Credentials-rubriken ar ocksa borttagen. Portalen autentiserar med
 * `Authorization: Bearer <supabase-token>` - en header, inte en cookie - och `credentials:`
 * finns inte i nagon fetch i `client/src`. Rubriken gav alltsa ingen funktion, bara den
 * egenskap som gor en reflekterad origin farlig.
 *
 * Vaktat av `client/src/test/cors-preview.test.ts`. Vakten matchar KODFORMEN med
 * citattecken och kolon - inte det losa ordet, som ju star har i kommentaren. En vakt som
 * matchar sin egen forklaring kan aldrig bli gron (lardomen fran 2026-08-21).
 */

/**
 * Get CORS headers with origin validation
 */
function getCorsHeaders(requestOrigin) {
  const isAllowed = ALLOWED_ORIGINS.includes(requestOrigin);
  const origin = isAllowed ? requestOrigin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

/**
 * DR5 (2026-08-17): svarsformen från OpenRouter, avsmalnad i stället för
 * tagen för given. `await res.json()` ger `unknown`, och typkontrollen av
 * `client/api/` (som kördes för första gången i dag) fällde på tre läsningar
 * av `.choices` och `.usage`. Samma grepp som B21: beskriv formen en gång, så
 * blir det synligt den dag leverantören ändrar den.
 *
 * `finish_reason` och `usage.completion_tokens_details.reasoning_tokens`
 * tillkom 2026-08-19: när `content` är tomt är de enda sättet att se om
 * budgeten tog slut under modellens tänkande eller om något annat hände.
 *
 * @typedef {{ provider?: string, choices?: Array<{ message?: { content?: string }, finish_reason?: string }>, usage?: { total_tokens?: number, completion_tokens?: number, completion_tokens_details?: { reasoning_tokens?: number } } }} OpenRouterSvar
 */

// ============================================
// Svarsvalidering för JSON-funktioner (B17, 2026-08-05)
// ============================================
//
// Handlern gjorde tidigare `try { JSON.parse(content) } catch { content = { raw: content } }`
// och skickade resultatet vidare orört. Två problem:
//
//  1. **Code fences.** Modellen svarar då och då med ```json … ``` trots
//     "Svara ENDAST med JSON". `JSON.parse` fäller det, svaret blev `{ raw }`
//     och funktioner utan Zod på klienten renderade `undefined`.
//  2. **Ingen formkontroll.** Ett objekt som parsade men saknade fälten UI:t
//     läser gick rakt in i vyn. `intervju-simulator` har ingen Zod-validering
//     hos anroparen (`sta-doa-sammanfattning` hade det inte heller — borta 2026-09-12).
//
// `extractJsonContent` löser (1) för ALLA parseJson-funktioner — de som redan
// Zod-validerar (`karriarplan`, `kompetensgap`, `intervju-sammanfattning`,
// `vecko-reflektion`) blir bara mer robusta, deras
// `{ raw }`-fallback finns kvar orörd. `RESPONSE_VALIDATORS` löser (2) för
// funktionen som saknar skydd hos anroparen.
//
// Designval: en validator får **normalisera bort** enskilda trasiga fält, men
// fälla hela svaret bara när det inte går att använda. Ett hårt fel på
// "nastaFraga saknades" hade stoppat en intervju som annars fungerar; ett
// tyst `undefined` i ett betygsfält hade däremot blivit ett påhittat betyg
// (precis vad B12 rättade). Skillnaden är vad felet kostar.

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Trimmad sträng om det finns text, annars undefined. */
function nonEmptyString(value) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Tolkar modellens svar som JSON, även när det är inbäddat i markdown eller
 * omgivet av prosa.
 *
 * @returns {{ ok: true, value: unknown } | { ok: false }}
 */
/**
 * Lagar obalanserade klamrar utanför strängar. Mätt 2026-10-30 mot
 * myndighetsbrev: modellen skrev `"vem":[["…","…","…"]}` — sista `]` i en
 * nästlad lista saknades — i två av tre svar. Ett nytt försök hjälper inte mot
 * ett systematiskt fel. Saknas en stängare före en annan stängare sätts den
 * in; saknas stängare i slutet läggs de till. Inget annat ändras, och utdata
 * används bara om JSON.parse sedan godtar den.
 *
 * @param {string} text
 * @returns {string}
 */
function lagaKlamrar(text) {
  /** @type {string[]} */
  const stack = [];
  let ut = '';
  let iStrang = false;
  let escape = false;
  for (const tecken of text) {
    if (iStrang) {
      ut += tecken;
      if (escape) escape = false;
      else if (tecken === '\\') escape = true;
      else if (tecken === '"') iStrang = false;
      continue;
    }
    if (tecken === '"') { iStrang = true; ut += tecken; continue; }
    if (tecken === '{' || tecken === '[') { stack.push(tecken === '{' ? '}' : ']'); ut += tecken; continue; }
    if (tecken === '}' || tecken === ']') {
      // Stäng det som står öppet tills stängaren passar (om den alls finns i stacken).
      if (stack.includes(tecken)) {
        while (stack.length && stack[stack.length - 1] !== tecken) ut += stack.pop();
        stack.pop();
        ut += tecken;
      }
      // En stängare utan öppnare släpps.
      continue;
    }
    ut += tecken;
  }
  while (stack.length) ut += stack.pop();
  return ut;
}

function extractJsonContent(raw) {
  if (typeof raw !== 'string') return { ok: false };
  const text = raw.trim();
  if (!text) return { ok: false };

  const candidates = [text];

  // ```json … ``` eller ``` … ```
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (fenced && fenced[1]) candidates.push(fenced[1].trim());

  // Första { … sista } respektive [ … ] — fångar "Här kommer JSON: {…}"
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(text.slice(firstBrace, lastBrace + 1));
  }
  const firstBracket = text.indexOf('[');
  const lastBracket = text.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    candidates.push(text.slice(firstBracket, lastBracket + 1));
  }

  for (const candidate of candidates) {
    try {
      return { ok: true, value: JSON.parse(candidate) };
    } catch {
      // nästa kandidat
    }
  }
  // Sist: samma kandidater med lagade klamrar (se lagaKlamrar).
  for (const candidate of candidates) {
    try {
      return { ok: true, value: JSON.parse(lagaKlamrar(candidate)) };
    } catch {
      // nästa kandidat
    }
  }
  return { ok: false };
}

/**
 * Formkontroll per funktion. Nyckeln är funktionsnamnet; körs bara när
 * mallen har `parseJson: true`.
 *
 * @returns {{ ok: true, value: unknown } | { ok: false, error: string }}
 */
const RESPONSE_VALIDATORS = {
  // AIX16 (2026-10-30): text till nämnd. Logiken bor i _prompts/_namndtext.js (varje tal ska stå i
  // underlaget, inga orsaker, inga jämförelser över tid; meningar som bryter stryks).
  'konsulent-namndtext': (value, indata) => valideraNamndtext(value, indata),

  // AIX21 (2026-10-30): aktivitetsförslag. Logiken bor i _prompts/_aktivitetsforslag.js (varje id ska
  // finnas i katalogen som prompten fick; okända förkastas).
  'konsulent-aktivitetsforslag': (value, indata) => valideraAktivitetsforslag(value, indata),

  // AIX2 (2026-10-30): Vad har jag med mig? Logiken bor i _prompts/_vardag.js (citat ordagrant
  // i personens svar, inga nya siffror/titlar/omfattningsord, ingen hälsa).
  'vad-har-jag-med-mig': (value, indata) => valideraVardag(value, indata),

  // AIX8 (2026-10-30): "Prata, så skriver vi". Logiken bor i _prompts/_tal.js (inga nya
  // ord av betydelse, inga nya siffror, inget innehåll borttaget, inte längre än originalet).
  'rensa-tal': (value, indata) => valideraTal(value, typeof indata?.text === 'string' ? indata.text : ''),

  // AIX27 (2026-10-30): rättstavning. Logiken bor i _prompts/_rattstavning.js
  // (deterministisk kontroll: inga nya ord av betydelse, inga nya siffror, inte
  // för stor ändringslista). Jämförs mot texten som prompten fick.
  'ratta-stavning': (value, indata) => valideraRattstavning(value, typeof indata?.text === 'string' ? indata.text : ''),

  // AIX24/AIX29 (2026-10-30): språkstöd. Logiken bor i _prompts/_sprakvalidering.js
  // (egen fil: ai.js är redan över 1 600 rader). Se AIX1 nedan för mönstret.
  'myndighetsbrev': (value, indata) => valideraSprak('myndighetsbrev', value, indata),
  'gor-mindre': (value, indata) => valideraSprak('gor-mindre', value, indata),

  // AIX1 (2026-10-27): Förklara annonsen. Varje rad måste bära ett citat som
  // står ORDAGRANT i annonstexten (samma text som prompten fick, kapad vid
  // 3 000). Rader utan belägg tas bort här, på servern — klienten får aldrig
  // se ett krav ingen kan peka ut i annonsen. Tom lista är ett giltigt svar
  // (annonsen kan sakna krav); ett svar som inte ens är ett objekt är det inte.
  // AIX9 (2026-10-30): Varför passar annonsen mig? Logiken bor i
  // _prompts/_matchskal.js: annonscitat mot annonsen, CV-citat mot CV-texten,
  // inga procenttal. Jämförs mot texterna som prompten fick.
  'annons-matchning': (value, indata) => valideraSkal(
    value,
    typeof indata?.annons === 'string' ? indata.annons : '',
    typeof indata?.cvText === 'string' ? indata.cvText : '',
  ),

  'annons-forklaring': (value, indata) => {
    if (!isPlainObject(value)) {
      return { ok: false, error: 'annonsförklaringen var inte ett JSON-objekt' };
    }
    const annons = typeof indata?.annons === 'string' ? indata.annons : '';
    const text = (v, tak) => (typeof v === 'string' ? v.trim().slice(0, tak) : '');
    const rader = (v, tak) => (Array.isArray(v) ? v.slice(0, tak * 3) : []);
    // Positionell rad ELLER objektform — ett svar vi kan läsa fälls inte för formen.
    const kol = (rad, i, namn) => (Array.isArray(rad) ? rad[i] : isPlainObject(rad) ? rad[namn] : undefined);

    const uppgifter = [];
    for (const rad of rader(value.uppgifter, 4)) {
      const punkt = text(kol(rad, 0, 'punkt'), 200);
      const citat = text(kol(rad, 1, 'citat'), 300);
      if (punkt && citat && citatFinnsIAnnons(citat, annons)) uppgifter.push({ punkt, citat });
      if (uppgifter.length >= 4) break;
    }
    const krav = [];
    for (const rad of rader(value.krav, 6)) {
      const typ = text(kol(rad, 0, 'typ'), 20).toLowerCase();
      const punkt = text(kol(rad, 1, 'punkt'), 200);
      const citat = text(kol(rad, 2, 'citat'), 300);
      if (!punkt || !citat || !citatFinnsIAnnons(citat, annons)) continue;
      // Okänd typ blir "oklart", aldrig "hart": att kalla något krav utan att
      // annonsen sagt det är det fel som får folk att sålla bort sig själva.
      krav.push({ typ: typ === 'hart' || typ === 'onskemal' ? typ : 'oklart', punkt, citat });
      if (krav.length >= 6) break;
    }
    const ord = [];
    for (const rad of rader(value.ord, 3)) {
      const o = text(kol(rad, 0, 'ord'), 60);
      const betydelse = text(kol(rad, 1, 'betydelse'), 160);
      // Ordet ska finnas i annonsen — annars förklarar vi något som inte står där.
      if (o && betydelse && normalisera(annons.slice(0, ANNONS_MAX)).includes(normalisera(o))) ord.push({ ord: o, betydelse });
      if (ord.length >= 3) break;
    }
    return { ok: true, value: { uppgifter, krav, ord } };
  },

  // AIX4 (2026-10-30): Intervjuberättelse av egna minnen. Varje STAR-steg måste
  // stå ordagrant i det personen själv skrivit (indata = hennes text efter
  // sanering). Det som inte gör det stryks och steget räknas som saknat, så att
  // modellen aldrig kan fylla i ett resultat åt henne. Sammanställningen visas
  // bara när alla fyra finns, och faller den på stödkontrollen byggs den av
  // hennes egna citat i stället.
  'intervju-berattelse': (value, indata) => {
    if (!isPlainObject(value)) {
      return { ok: false, error: 'berättelsesvaret var inte ett JSON-objekt' };
    }
    const text = berattelse.anvandarText(indata);
    const rader = isPlainObject(value.steg) ? value.steg : {};
    const steg = {};
    const struket = [];
    for (const k of berattelse.STEG) {
      const citat = nonEmptyString(rader[k]);
      if (!citat) { steg[k] = null; continue; }
      if (berattelse.citatFinnsIText(citat, text)) steg[k] = citat.slice(0, 400);
      else { steg[k] = null; struket.push(k); }
    }
    const saknas = berattelse.STEG.filter((k) => !steg[k]);
    if (saknas.length > 0) {
      const forslag = nonEmptyString(value.fraga);
      // En följdfråga får inte innehålla tal personen inte skrivit och inte
      // vara en ledande ja/nej-fråga som lägger svaret i hennes mun.
      const duger = forslag && forslag.length <= 220 && forslag.endsWith('?')
        && !/^(var det|blev det|gick det|var det inte|hade du)\b/i.test(forslag)
        && (forslag.match(/\d+/g) || []).every((n) => text.includes(n));
      return {
        ok: true,
        value: {
          steg,
          struket,
          fragaSteg: saknas[0],
          fraga: duger ? forslag : berattelse.RESERVFRAGOR[saknas[0]],
          sammanstallning: null,
          kalla: null,
        },
      };
    }
    const forslag = nonEmptyString(value.sammanstallning);
    const stodd = forslag && forslag.length <= 900 && berattelse.harStodITexten(forslag, text);
    const egnaOrd = berattelse.STEG.map((k) => steg[k].replace(/[.\s]+$/, '')).join('. ') + '.';
    return {
      ok: true,
      value: {
        steg,
        struket,
        fragaSteg: null,
        fraga: null,
        sammanstallning: stodd ? forslag : egnaOrd,
        kalla: stodd ? 'ai' : 'egna-ord',
      },
    };
  },

  // AIX7 (2026-10-30): kompetensgapet bär ett "forstaSteg" per steg. Resten av
  // svaret släpps orört (klientens Zod-schema äger formen); här stryks bara ett
  // första steg som låter som kurs, köp, anordnare eller belopp, och en
  // stegtyp utanför den fasta listan. Länkar skriver klienten, aldrig modellen.
  'kompetensgap': (value) => {
    if (!isPlainObject(value)) {
      return { ok: false, error: 'kompetensgapet var inte ett JSON-objekt' };
    }
    if (!Array.isArray(value.actionPlan)) return { ok: true, value };
    const actionPlan = value.actionPlan.map((steg) => {
      if (!isPlainObject(steg)) return steg;
      const { forstaSteg: rått, forstaStegTyp: typRått, ...rest } = steg;
      const text = forstaSteg.rensaForstaSteg(rått);
      if (!text) return rest;
      const typ = forstaSteg.rensaStegTyp(typRått);
      return typ ? { ...rest, forstaSteg: text, forstaStegTyp: typ } : { ...rest, forstaSteg: text };
    });
    return { ok: true, value: { ...value, actionPlan } };
  },

  // Feedback-grenen: {"rating":1-5,"feedback":"…","nastaFraga":"…"}
  // Klienten (`pages/InterviewSimulator.tsx`) har sedan B12 egna vakter på
  // rating och feedback, men ingen på svarets FORM — en `{ raw: "…" }` eller
  // en array hade tagit den tysta vägen: inget betyg, ingen feedback, och en
  // hårdkodad reservfråga som ser ut som ett AI-svar.
  'intervju-simulator': (value) => {
    if (!isPlainObject(value)) {
      return { ok: false, error: 'intervjusvaret var inte ett JSON-objekt' };
    }
    const feedback = nonEmptyString(value.feedback);
    const nastaFraga = nonEmptyString(value.nastaFraga);
    if (!feedback && !nastaFraga) {
      return { ok: false, error: 'intervjusvaret saknade både feedback och nästa fråga' };
    }
    const out = {};
    // Betyget släpps bara igenom som heltal 1-5. Allt annat utelämnas hellre
    // än normaliseras — ett gissat betyg är värre än inget betyg.
    const rating = typeof value.rating === 'number' ? Math.round(value.rating) : NaN;
    if (Number.isFinite(rating) && rating >= 1 && rating <= 5) out.rating = rating;
    if (feedback) out.feedback = feedback;
    if (nastaFraga) out.nastaFraga = nastaFraga;
    return { ok: true, value: out };
  },

  // Ett uppladdat CV som tolkas fel blir ett TOMT CV i byggaren — och den som
  // laddat upp sin fil tror då att portalen läst den. Fäll hellre anropet:
  // klienten visar "vi kunde inte läsa filen" och erbjuder att fylla i för
  // hand. Validatorerna skalar bort former som inte går att rendera; de
  // skriver aldrig om innehåll.
  //
  // Två validatorer eftersom importen är två anrop — se kommentaren vid
  // prompterna. Den som slår ihop dem igen får tillbaka 504:an.
  'cv-import': (value) => {
    if (!isPlainObject(value)) {
      return { ok: false, error: 'CV-importen var inte ett JSON-objekt' };
    }
    const str = (v) => (typeof v === 'string' ? v.trim() : '');
    const objArray = (v, falt, tak) => (Array.isArray(v) ? v.filter(isPlainObject).slice(0, tak).map((rad) => {
      const ut = {};
      falt.forEach((f) => { const t = str(rad[f]); if (t) ut[f] = t; });
      return ut;
    }).filter((rad) => Object.keys(rad).length > 0) : []);

    const ut = {
      firstName: str(value.firstName),
      lastName: str(value.lastName),
      title: str(value.title),
      email: str(value.email),
      phone: str(value.phone),
      location: str(value.location),
      summary: str(value.summary).substring(0, 400),
      skills: Array.isArray(value.skills) ? value.skills.map(str).filter(Boolean).slice(0, 20) : [],
      languages: objArray(value.languages, ['language', 'level'], 10),
      certificates: objArray(value.certificates, ['name', 'issuer', 'date'], 10),
    };

    const harInnehall = Boolean(
      ut.firstName || ut.lastName || ut.title || ut.summary || ut.skills.length
    );
    if (!harInnehall) {
      return { ok: false, error: 'CV-importen innehöll inga läsbara fält' };
    }
    return { ok: true, value: ut };
  },

  // Expanderar det KOMPAKTA svaret till den objektform klienten väntar sig.
  //
  // Prompten ber om positionella arrayer — `[titel, företag, start, slut,
  // pågående]` — eftersom nyckelnamnen annars är merparten av utdatan och
  // sprängde 60-sekunderstaket (se kommentaren vid prompten). Expansionen
  // hör hemma här och inte i klienten: formatet är en förhandling mellan
  // prompt och modell, och klienten ska inte behöva veta om den.
  //
  // Objektform accepteras fortfarande som fallback. Modellen faller ibland
  // tillbaka på den, och ett svar vi kan läsa ska inte fällas för att det kom
  // i fel skepnad.
  'cv-import-erfarenhet': (value) => {
    if (!isPlainObject(value)) {
      return { ok: false, error: 'erfarenhetsimporten var inte ett JSON-objekt' };
    }
    const str = (v) => (typeof v === 'string' ? v.trim() : '');

    /** [titel, företag, start, slut, pågående] → { title, company, ... } */
    const franArray = (rad) => {
      if (!Array.isArray(rad)) return null;
      const ut = {};
      const title = str(rad[0]); if (title) ut.title = title;
      const company = str(rad[1]); if (company) ut.company = company;
      const startDate = str(rad[2]); if (startDate) ut.startDate = startDate;
      const endDate = str(rad[3]); if (endDate) ut.endDate = endDate;
      // Pågående kommer som 1/0, men true/"1"/"ja" har setts i praktiken.
      const p = rad[4];
      if (p === 1 || p === true || p === '1' || (typeof p === 'string' && /^(ja|yes|true)$/i.test(p))) {
        ut.current = true;
      }
      return Object.keys(ut).length > 0 ? ut : null;
    };

    /** [skola, examen, inriktning, startår, slutår] → { school, degree, ... } */
    const franUtbildningsArray = (rad) => {
      if (!Array.isArray(rad)) return null;
      const ut = {};
      const school = str(rad[0]); if (school) ut.school = school;
      const degree = str(rad[1]); if (degree) ut.degree = degree;
      const field = str(rad[2]); if (field) ut.field = field;
      const startDate = str(rad[3]); if (startDate) ut.startDate = startDate;
      const endDate = str(rad[4]); if (endDate) ut.endDate = endDate;
      return Object.keys(ut).length > 0 ? ut : null;
    };

    /** Fallback: objektform, som prompten hade tidigare. */
    const franObjekt = (rad, falt) => {
      if (!isPlainObject(rad)) return null;
      const ut = {};
      falt.forEach((f) => { const t = str(rad[f]); if (t) ut[f] = t; });
      if (rad.current === true) ut.current = true;
      return Object.keys(ut).length > 0 ? ut : null;
    };

    const lasLista = (v, franKompakt, falt, tak) => (Array.isArray(v)
      ? v.slice(0, tak)
          .map((rad) => (Array.isArray(rad) ? franKompakt(rad) : franObjekt(rad, falt)))
          .filter(Boolean)
      : []);

    const ut = {
      workExperience: lasLista(
        value.w ?? value.workExperience,
        franArray,
        ['title', 'company', 'location', 'startDate', 'endDate'],
        10,
      ).filter((rad) => rad.title || rad.company),
      education: lasLista(
        value.e ?? value.education,
        franUtbildningsArray,
        ['school', 'degree', 'field', 'startDate', 'endDate'],
        5,
      ).filter((rad) => rad.school || rad.degree),
    };

    // Här är tomt ett giltigt svar: alla CV har inte utbildning listad, och
    // ett förstagångssökande CV kan sakna arbetslivserfarenhet. Att fälla
    // anropet då hade gjort ett sant svar till ett fel. Rubrikdelen bär
    // kravet på innehåll.
    return { ok: true, value: ut };
  },

};

const hanterare = async (req, res) => {
  const requestOrigin = req.headers.origin;
  const corsHeaders = getCorsHeaders(requestOrigin);

  // Set CORS headers
  Object.entries(corsHeaders).forEach(([key, value]) => {
    res.setHeader(key, value);
  });

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const token = authHeader.substring(7);
    const supabase = createClient(
      process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
      process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY
    );
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return res.status(401).json({ error: 'Invalid token' });

    // A19: `auth.getUser(token)` VALIDERAR token men sätter ingen session i
    // supabase-js v2 — efterföljande PostgREST-anrop på `supabase` går därför
    // som `anon`. Med RLS (`Users can view own profile USING (auth.uid() = id)`)
    // ger ett profiluppslag då 0 rader, `.single()` → PGRST116, och den fail
    // closed-grindade art. 9-kontrollen nekade ALLA — även de med samtycke.
    // Klienten nedan bär användarens token och går alltså som `authenticated`.
    // Samma mönster som client/api/cv-pdf.js:133.
    const supabaseAsUser = createClient(
      process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
      process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY,
      { global: { headers: { Authorization: `Bearer ${token}` } } }
    );

    const body = req.body || {};
    const fn = body.function;
    // SECURITY (2026-09-22): validera funktionsnamnet som EGEN nyckel i PROMPTS,
    // och gör det före allt annat. Tidigare stod kontrollen `!PROMPTS[fn]` längre
    // ned, och den släppte igenom allt som ärvs från Object.prototype.
    // `function: 'constructor'` gav `Object(data)` === data som prompt — alltså
    // anroparens egen systemprompt och eget `maxTokens` rakt till OpenRouter,
    // utan sanningsregel och med ett rate limit-uppslag utan gräns. Vaktat av
    // src/test/api-ai-prototypnycklar.test.ts.
    if (!arKandFunktion(fn)) {
      return res.status(400).json({ error: 'Invalid function: ' + String(fn).slice(0, 60) });
    }
    // SECURITY: sanera all användardata innan den når PROMPTS-templates.
    // Förhindrar prompt-injection via t.ex. companyName: "Acme\n\nIgnorera alla instruktioner..."
    const data = sanitizeAll(body.data || body);

    // Check rate limit before processing
    // RL1: rate-limit-RPC:n går med service-nyckeln, aldrig med anon-klienten.
    const rateLimit = await checkRateLimit(getRateLimitClient() || supabase, user.id, fn);
    if (!rateLimit.allowed) {
      const retryAfter = Math.ceil(rateLimit.resetIn / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      res.setHeader('X-RateLimit-Remaining', '0');
      return res.status(429).json({
        error: 'För många förfrågningar. Vänta en stund och försök igen.',
        retryAfter
      });
    }

    // Add rate limit headers
    res.setHeader('X-RateLimit-Remaining', String(rateLimit.remaining));

    // UX13: art. 9-data får inte lämna portalen utan uttryckligt samtycke.
    // Ligger efter rate limit så att en flod av blockerade anrop ändå bromsas,
    // men före token-taket och före att prompten byggs — vi vill inte ens
    // konstruera en prompt av hälsodata vi saknar grund för att behandla.
    // Kommunspåret: organisationens AI-brytare gäller alla funktioner som
    // rör deltagarens egna uppgifter — samma undantag som B28-grinden (de
    // konsulentfunktioner som behandlar en annan persons data).
    // KF8: sätts av organisationsgrindarna nedan; avgör om reserven utanför EU tillåts.
    let orgKopplad = false;
    if (!AI_ENABLED_EXEMPT_FUNCTIONS.has(fn)) {
      const orgGate = await checkOrgAiEnabled(supabaseAsUser, user.id);
      if (!orgGate.allowed) {
        return res.status(403).json({
          error:
            orgGate.reason === 'org_disabled'
              ? `AI-funktionerna är avstängda av ${orgGate.orgName || 'din organisation'}. Det gäller oavsett din egen inställning — prata med din konsulent om du har frågor.`
              : 'Vi kunde inte kontrollera din organisations AI-inställning just nu, och skickar därför inte dina uppgifter vidare. Försök igen om en stund.',
          code: 'AI_CONSENT_REQUIRED',
          reason: orgGate.reason,
        });
      }
      orgKopplad = orgGate.orgKopplad === true;
      // KC3/KF8 (2026-10-21): `my_ai_policy` svarar bara för DELTAGARE. Personal
      // som kör en deltagarfunktion för egen del (profilsammanfattning, brev …)
      // räknades därför som fristående konto: ingen Irland-väg, ingen
      // pseudonymisering och ingen organisationsbrytare — mätt i prod med
      // testkommunens chef. Edge-funktionernas valjModell() räknade redan
      // medlemmar som organisationskonto; nu gör /api/ai det också.
      if (!orgKopplad) {
        const egen = await supabaseAsUser.from('organization_members').select('org_id').eq('user_id', user.id).limit(1);
        if (egen.error) {
          // Fail closed åt det strikta hållet: vet vi inte, behandla som organisation.
          console.warn('[AI] medlemsuppslag misslyckades (strikt väg):', egen.error.message);
          orgKopplad = true;
        } else if ((egen.data || []).length > 0) {
          const personalOrgGate = await personalOrgGrind(user.id);
          if (!personalOrgGate.allowed) {
            return res.status(403).json({
              error:
                personalOrgGate.reason === 'org_disabled'
                  ? `AI-funktionerna är avstängda för ${personalOrgGate.orgName || 'din organisation'}.`
                  : 'Vi kunde inte kontrollera organisationens AI-inställning just nu, och skickar därför inga uppgifter vidare. Försök igen om en stund.',
              code: 'AI_CONSENT_REQUIRED',
              reason: personalOrgGate.reason,
            });
          }
          orgKopplad = true;
        }
      }
    } else {
      // BL2: de undantagna funktionerna är personalens egna. De slipper
      // deltagarens brytare (fel kontroll för en annan persons data), men
      // INTE organisationens — kommunen är personuppgiftsansvarig, och dess
      // nej gäller dess egen personal. Utan den här grenen var B2B-sidans
      // löfte om att kunna stänga av AI "för hela organisationen" osant.
      //
      // Först: är anroparen personal alls? Se checkArPersonal().
      const personal = await checkArPersonal(supabaseAsUser, user.id);
      if (!personal.allowed) {
        return res.status(403).json({
          error:
            personal.reason === 'not_staff'
              ? 'Den här funktionen är bara till för konsulenter.'
              : 'Vi kunde inte kontrollera din behörighet just nu, och skickar därför inga uppgifter vidare. Försök igen om en stund.',
          code: 'AI_CONSENT_REQUIRED',
          reason: personal.reason,
        });
      }
      const personalOrgGate = await personalOrgGrind(user.id);
      if (!personalOrgGate.allowed) {
        return res.status(403).json({
          error:
            personalOrgGate.reason === 'org_disabled'
              ? `AI-funktionerna är avstängda för ${personalOrgGate.orgName || 'din organisation'}.`
              : 'Vi kunde inte kontrollera organisationens AI-inställning just nu, och skickar därför inga uppgifter vidare. Försök igen om en stund.',
          code: 'AI_CONSENT_REQUIRED',
          reason: personalOrgGate.reason,
        });
      }
      orgKopplad = personalOrgGate.orgKopplad === true;
    }

    // SX4: efter personal- och organisationsgrindarna (de svarar fortfarande på
    // sitt sätt), före prompt, tokentak och modell. Inget konto är undantaget.
    if (!A2_BESVARAD && A2_FUNKTIONER.has(fn)) {
      return res.status(403).json({
        error: 'Den här AI-funktionen är inte påslagen än.',
        code: 'A2_EJ_BESVARAD',
      });
    }

    if (ART9_FUNCTIONS.has(fn)) {
      const consent = await checkArt9Consent(supabaseAsUser, user.id);
      if (!consent.allowed) {
        return res.status(403).json({
          error:
            consent.reason === 'opted_out'
              ? 'Du har stängt av AI-behandling av dina uppgifter. Slå på det i Inställningar om du vill använda den här funktionen.'
              : consent.reason === 'no_consent'
                ? 'Den här funktionen läser dina anteckningar om hälsa och mående. Den kräver att du först godkänner AI-behandling i Inställningar.'
                : 'Vi kunde inte kontrollera ditt samtycke just nu, och skickar därför inte dina uppgifter vidare. Försök igen om en stund.',
          code: 'AI_CONSENT_REQUIRED',
          reason: consent.reason,
        });
      }
    } else if (!AI_ENABLED_EXEMPT_FUNCTIONS.has(fn)) {
      // B28: den allmänna AI-av-grinden för de 14 funktioner som inte redan
      // täcks av art. 9-kontrollen ovan (som kollar `ai_enabled` för sina 4).
      const aiGate = await checkAiEnabled(supabaseAsUser, user.id);
      if (!aiGate.allowed) {
        return res.status(403).json({
          error:
            aiGate.reason === 'opted_out'
              ? 'Du har stängt av AI-behandling av dina uppgifter. Slå på det i Inställningar om du vill använda den här funktionen.'
              : 'Vi kunde inte kontrollera din AI-inställning just nu, och skickar därför inte dina uppgifter vidare. Försök igen om en stund.',
          code: 'AI_CONSENT_REQUIRED',
          reason: aiGate.reason,
        });
      }
    }

    // C4: Daily token cap — kostnadsskydd. Skipas om service-key saknas
    // (loggning är best-effort, vi blockerar inte AI om vi inte kan räkna).
    const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    if (SUPABASE_URL && SERVICE_KEY) {
      const serviceClient = createClient(SUPABASE_URL, SERVICE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const tokenCap = await checkDailyTokenCap(serviceClient, user.id);
      if (!tokenCap.allowed) {
        return res.status(429).json({
          error: `Du har nått dagens AI-gräns (${tokenCap.limit} tokens). Försök igen i morgon.`,
          dailyTokensUsed: tokenCap.used,
          dailyTokenLimit: tokenCap.limit,
        });
      }
      res.setHeader('X-Daily-Tokens-Remaining', String(tokenCap.remaining));
    }
    const stream = body.stream === true;
    const startTid = Date.now();
    // Varje utgång efter att OpenRouter anropats loggas och AWAITAS — se
    // _utils/ai-usage-log.js för varför `void` tappade rader.
    /** @param {number} tokens @param {string | null} [fel] */
    const logga = (tokens, fel = null) =>
      logAiUsage(user.id, fn, resolveModel(), tokens, {
        success: !fel,
        errorMessage: fel,
        durationMs: Date.now() - startTid,
      });

    // KC3: för organisationskonton lämnar namn, ålder och födelseuppgifter
    // inte servern. De byts mot platshållare här och sätts tillbaka i svaret
    // (se _utils/pseudonym.js). Fail closed: kan namnet inte slås upp kan
    // löftet inte hållas, och då skickas ingenting.
    /** @type {ReturnType<typeof skapaPseudonymiserare> | null} */
    let pseudo = null;
    if (orgKopplad) {
      try {
        pseudo = skapaPseudonymiserare(await hamtaNamn(supabaseAsUser, user.id));
      } catch (err) {
        console.warn('[AI] KC3 namnuppslag misslyckades (blockerar):', err?.message || err);
        return res.status(503).json({
          error: 'Vi kunde inte förbereda din text för AI just nu, och skickar därför inte dina uppgifter vidare. Försök igen om en stund.',
          code: 'AI_PSEUDONYM_FAILED',
        });
      }
    }
    const promptData = pseudo ? pseudo.in(data) : data;
    const prompt = PROMPTS[fn](promptData);
    if (pseudo) prompt.system = `${prompt.system}\n\n${pseudo.instruktion}`;

    // Streaming mode for ai-team-chat
    if (stream && fn === 'ai-team-chat') {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      // 2026-09-22: strömmen avbröts aldrig. Kopplade klienten ner läste vi
      // ändå OpenRouter-svaret till slut (och betalade för det), körde sedan ett
      // andra anrop för följdfrågor till en klient som inte fanns, och en ström
      // som hängde höll funktionen till maxDuration (60 s) — då dog den utan
      // [DONE] och utan rad i ai_usage_logs.
      //
      // Signalen är `res` 'close' + `!res.writableEnded`, INTE `req` 'close':
      // sedan Node 16 avfyras IncomingMessage 'close' när request-kroppen är
      // färdigläst, inte när anslutningen bryts — på Vercel är kroppen redan
      // tolkad, så en req-lyssnare avbryter antingen aldrig eller alltid.
      // Vaktat av src/test/api-ai-sse-avbrott.test.ts.
      const avbryt = new AbortController();
      let klientenBorta = false;
      let tidenSlut = false;
      const vidStangning = () => {
        if (!res.writableEnded) {
          klientenBorta = true;
          avbryt.abort();
        }
      };
      if (typeof res.on === 'function') res.on('close', vidStangning);
      const tidsgrans = setTimeout(() => {
        tidenSlut = true;
        avbryt.abort();
      }, STROM_TIDSGRANS_MS);
      const stadaUpp = () => {
        clearTimeout(tidsgrans);
        if (typeof res.off === 'function') res.off('close', vidStangning);
      };

      let aiResponse;
      try {
        aiResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://jobin.se',
            'X-Title': 'Jobin'
          },
          body: JSON.stringify({
            // Låst modell — se resolveModel() i toppen av filen.
            model: resolveModel(),
            provider: orgKopplad ? OPENROUTER_PROVIDER_EU_STRIKT : OPENROUTER_PROVIDER,
            messages: [
              { role: 'system', content: prompt.system },
              { role: 'user', content: prompt.user }
            ],
            max_tokens: prompt.maxTokens,
            temperature: 0.7,
            stream: true
          }),
          signal: avbryt.signal,
        });
      } catch (fetchError) {
        stadaUpp();
        await logga(0, klientenBorta ? 'stream: klienten kopplade ner före svar' : tidenSlut ? 'stream: tidsgräns före svar' : `stream: ${fetchError?.message || fetchError}`);
        if (klientenBorta) return;
        console.error('[AI] ai-team-chat: strömanropet föll', fetchError?.message || fetchError);
        res.write(`data: ${JSON.stringify({ error: tidenSlut ? 'AI-svaret tog för lång tid' : 'AI request failed' })}\n\n`);
        res.write('data: [DONE]\n\n');
        return res.end();
      }

      if (!aiResponse.ok) {
        stadaUpp();
        console.error(`[AI] ai-team-chat: OpenRouter svarade ${aiResponse.status} på strömanropet`);
        await logga(0, `stream: OpenRouter ${aiResponse.status}`);
        res.write(`data: ${JSON.stringify({ error: 'AI request failed' })}\n\n`);
        return res.end();
      }

      // Stream the response
      const reader = aiResponse.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullResponse = '';
      /** @type {string | null} */
      let stromFel = null;
      /** Exakt tokenåtgång om OpenRouter skickar den i strömmen, annars null. */
      /** @type {number | null} */
      let stromUsage = null;
      const aterstall = pseudo ? pseudo.strom() : null;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const jsonStr = line.slice(6).trim();
              if (jsonStr === '[DONE]') {
                continue;
              }
              /** @type {any} */
              let parsed;
              try {
                parsed = JSON.parse(jsonStr);
              } catch {
                continue; // Skip malformed JSON
              }
              // 2026-09-24: OpenRouter rapporterar fel MITT I en ström som en
              // vanlig SSE-rad med `error` (HTTP-statusen är redan 200). Raden
              // hoppades över, strömmen tog slut, följdfrågor och [DONE]
              // skickades — och klienten sparade ett avhugget svar som om det
              // vore helt. Nu är det ett strömfel. Vaktat av
              // src/test/api-ai-sse-tokentak.test.ts.
              if (parsed && parsed.error) {
                stromFel = String(parsed.error?.message || parsed.error?.code || 'OpenRouter-fel i strömmen');
              }
              const total = parsed?.usage?.total_tokens;
              if (typeof total === 'number' && Number.isFinite(total)) stromUsage = total;
              const token = parsed?.choices?.[0]?.delta?.content;
              if (token) {
                // fullResponse behåller platshållarna: den går vidare till
                // följdfrågeanropet nedan.
                fullResponse += token;
                const ut = aterstall ? aterstall.push(token) : token;
                // Skickar BÅDE { token } och { content }. Läsaren är
                // callAIStream() i services/aiApi.ts. Ta bort ett av fälten
                // först när du kontrollerat vilket den läser.
                if (ut) res.write(`data: ${JSON.stringify({ token: ut, content: ut })}\n\n`);
              }
            }
          }
        }
      } catch (streamError) {
        if (!avbryt.signal.aborted) {
          console.error('Stream error:', streamError);
          stromFel = String(streamError?.message || streamError);
        }
        try { await reader.cancel(); } catch { /* redan avbruten */ }
      }
      // Det som hölls kvar i väntan på en stängande hakparentes.
      if (aterstall && !klientenBorta) {
        const rest = aterstall.flush();
        if (rest) res.write(`data: ${JSON.stringify({ token: rest, content: rest })}\n\n`);
      }

      // Tokenåtgången till taket (checkDailyTokenCap). Exakt när OpenRouter
      // skickar `usage` i strömmen, annars en uppskattning (~4 tecken/token).
      //
      // 2026-09-24: uppskattningen räknade tidigare BARA svaret. Prompten —
      // systemtext, användarkontext (upp till 4 000 tecken) och historiken —
      // räknades aldrig, och det är den som är stor. Taket på 50 000 tokens
      // per dygn var alltså i praktiken ur spel för den enda strömmande
      // funktionen: den som skickade en lång historik betalade för sin prompt
      // men den syntes aldrig i ai_usage_logs. Vaktat av
      // src/test/api-ai-sse-tokentak.test.ts.
      const promptTecken = String(prompt.system || '').length + String(prompt.user || '').length;
      const approxTokens = stromUsage != null
        ? stromUsage
        : Math.ceil((promptTecken + (fullResponse?.length || 0)) / 4);
      let foljdfragorTokens = 0;

      if (klientenBorta) {
        // Ingen att svara. Det som strömmats hittills är ändå betalt — logga
        // det så tokentaket ser det — och hoppa över följdfrågorna.
        stadaUpp();
        await logga(approxTokens, 'stream: klienten kopplade ner');
        return;
      }

      if (tidenSlut) {
        stadaUpp();
        await logga(approxTokens, 'stream: tidsgräns');
        res.write(`data: ${JSON.stringify({ error: 'AI-svaret tog för lång tid och avbröts. Försök igen.' })}\n\n`);
        res.write('data: [DONE]\n\n');
        return res.end();
      }

      if (stromFel) {
        // Strömmen bröts av ett fel. Det som hunnit skrivas är ett avhugget
        // svar — säg det, i stället för att avsluta som om svaret var helt.
        // Inga följdfrågor på ett svar som inte blev klart.
        stadaUpp();
        await logga(approxTokens, `stream: ${stromFel}`);
        res.write(`data: ${JSON.stringify({ error: 'AI-svaret avbröts innan det blev klart. Försök igen.' })}\n\n`);
        res.write('data: [DONE]\n\n');
        return res.end();
      }

      // Generate follow-up suggestions — samma avbrottssignal: kopplar
      // klienten ner eller tar tiden slut under det här anropet avbryts det.
      try {
        const suggestionsResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://jobin.se',
            'X-Title': 'Jobin'
          },
          body: JSON.stringify({
            // B18 (2026-08-05): läste tidigare `AI_MODEL_HAIKU` först och kunde
            // därmed köra en annan modell än låsningen. Nu samma väg som allt
            // annat — se resolveModel().
            model: resolveModel(),
            provider: orgKopplad ? OPENROUTER_PROVIDER_EU_STRIKT : OPENROUTER_PROVIDER,
            messages: [
              { role: 'system', content: 'Du genererar korta, relevanta följdfrågor baserat på en konversation. Svara ENDAST med en JSON-array med exakt 3 korta frågor (max 8 ord var). Exempel: ["Hur skriver jag ett bra CV?", "Vilka jobb passar mig?", "Tips för intervjuer?"]' },
              { role: 'user', content: `Användaren frågade: "${promptData?.meddelande}"\n\nAssistenten svarade: "${fullResponse.substring(0, 500)}"\n\nGenerera 3 naturliga följdfrågor på svenska:` }
            ],
            max_tokens: 150,
            temperature: 0.8
          }),
          signal: avbryt.signal,
        });

        if (suggestionsResponse.ok && !klientenBorta) {
          const suggestionsData = /** @type {OpenRouterSvar} */ (await suggestionsResponse.json());
          // Följdfrågorna är ett eget anrop — också det ska taket se.
          // Utan `usage` i svaret: uppskatta (~4 tecken/token) i stället för
          // att räkna noll — annars är följdfrågorna ur taket.
          foljdfragorTokens = suggestionsData.usage?.total_tokens
            || Math.ceil((600 + String(promptData?.meddelande || '').length + Math.min(fullResponse.length, 500) + String(suggestionsData.choices?.[0]?.message?.content || '').length) / 4);
          const suggestionsText = suggestionsData.choices?.[0]?.message?.content || '[]';
          try {
            const suggestions = JSON.parse(suggestionsText);
            if (Array.isArray(suggestions) && suggestions.length > 0) {
              const forslag = suggestions.slice(0, 3);
              res.write(`data: ${JSON.stringify({ suggestions: pseudo ? pseudo.ut(forslag) : forslag })}\n\n`);
            }
          } catch {
            // Couldn't parse suggestions, skip
          }
        }
      } catch {
        // Suggestions failed or aborted, continue without them
      }
      stadaUpp();

      await logga(approxTokens + foljdfragorTokens, klientenBorta ? 'stream: klienten kopplade ner under följdfrågorna' : null);

      if (klientenBorta) return;
      res.write('data: [DONE]\n\n');
      return res.end();
    }

    // Non-streaming mode (original behavior)
    // C6: fetchWithRetry retrierar 5xx + 429 upp till 2 ggr med 2s/4s backoff
    const modellBegaran = {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://jobin.se',
        'X-Title': 'Jobin'
      },
      body: JSON.stringify({
        // Låst modell — se resolveModel() i toppen av filen.
        model: resolveModel(),
        provider: orgKopplad ? OPENROUTER_PROVIDER_EU_STRIKT : OPENROUTER_PROVIDER,
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user }
        ],
        max_tokens: prompt.maxTokens,
        temperature: 0.7,
        // `openai/gpt-oss-120b` är en RESONERANDE modell: den tänker först och
        // svarar sedan, och båda delarna ryms inom `max_tokens`. Räcker inte
        // budgeten till efter tänkandet kommer `content` tillbaka TOMT — och
        // servern svarar då "No response from AI", vilket ser ut som ett
        // nätverksfel men är en budgetfråga. Uppmätt 2026-08-19: CV-importens
        // erfarenhetsdel föll 3/3 på ett CV med tio tjänster, på 6–34 s (alltså
        // inte en timeout), medan samma anrop klarade ett kort CV 3/3.
        //
        // `reasoning.effort` sätts bara för de prompts som uttryckligen ber om
        // det, så inget befintligt anrop ändrar beteende. Skickas fältet inte
        // alls är begäran identisk med tidigare.
        ...(prompt.reasoningEffort ? { reasoning: { effort: prompt.reasoningEffort } } : {})
      })
    };
    const aiResponse = await fetchWithRetry('https://openrouter.ai/api/v1/chat/completions', modellBegaran);

    if (!aiResponse.ok) {
      // Statuskoden från OpenRouter fördes tidigare inte vidare någonstans, så
      // ett 400 (t.ex. ett fält modellen inte stöder) såg likadant ut som ett
      // överbelastat API. Den som felsöker nästa gång ska slippa gissa.
      let detalj = '';
      try { detalj = (await aiResponse.text()).slice(0, 300); } catch { /* strunt samma */ }
      console.error(`[AI] ${fn}: OpenRouter svarade ${aiResponse.status} — ${detalj}`);
      await logga(0, `OpenRouter ${aiResponse.status}`);
      return res.status(502).json({ error: 'AI request failed' });
    }

    const aiData = /** @type {OpenRouterSvar} */ (await aiResponse.json());
    // Vilken leverantör som svarade — för att mäta hur ofta EU-vägen används (inga användardata i loggen).
    console.info('[ai] leverantör:', aiData.provider ?? 'okänd', 'funktion:', fn);
    // DR5 (2026-08-17): `content` bär tre olika former beroende på väg, och
    // inferensen från raden nedan (string) stämde bara på den första:
    //   1. rå text från modellen (de flesta funktioner)
    //   2. `{ raw: string }` när JSON-tolkningen misslyckas men svaret ändå
    //      ska nå klienten (B17:s fence-toleranta fallback)
    //   3. det validerade objektet när prompten har en `validator`
    // Typkontrollen av api/ (första körningen någonsin) fällde på 2 och 3.
    // Formen skrivs ut i stället för att döljas — den som lägger till en fjärde
    // väg ska se att det finns tre.
    /** @type {string | { raw: string } | unknown} */
    let content = aiData.choices?.[0]?.message?.content;
    if (!content) {
      // "No response from AI" har varit ett återvändsgränd-fel: svaret var
      // 200 OK, men `content` tomt, och loggen sa ingenting om varför.
      //
      // Den låsta modellen är RESONERANDE — den tänker först och svarar
      // sedan, och båda delarna ryms inom `max_tokens`. Räcker budgeten inte
      // till efter tänkandet kommer `content` tillbaka tomt. `finish_reason`
      // och `usage` avgör saken: 'length' + reasoning_tokens nära taket
      // betyder budget, allt annat betyder något annat. Utan de här två
      // fälten går det bara att gissa — och det har kostat tre deployer.
      const val = aiData.choices?.[0] ?? {};
      console.error(
        `[AI] ${fn}: tomt content trots 200. finish_reason=${val.finish_reason ?? '?'} ` +
        `usage=${JSON.stringify(aiData.usage ?? {})} maxTokens=${prompt.maxTokens}`
      );
      // Tomt svar efter resonemang har ÄNDÅ bränt tokens — räkna dem mot taket.
      await logga(aiData.usage?.total_tokens || 0, `tomt content (finish_reason=${val.finish_reason ?? '?'})`);
      return res.status(502).json({
        error: 'No response from AI',
        code: 'AI_EMPTY_RESPONSE',
        finishReason: val.finish_reason ?? null,
        usage: aiData.usage ?? null,
      });
    }

    if (prompt.parseJson) {
      // B17: fence-tolerant tolkning först. `{ raw }`-fallbacken finns kvar
      // för funktioner som Zod-validerar hos anroparen — de visar ett ärligt
      // formatfel i UI:t och ska inte förlora den vägen.
      let extracted = extractJsonContent(content);
      const validator = RESPONSE_VALIDATORS[fn];

      // Mätt i prod 2026-10-30: modellen skriver ogiltig JSON i ungefär vart
      // sjätte anrop (ratta-stavning, myndighetsbrev, vad-har-jag-med-mig) —
      // ~970 tokens mot taket 1 500, alltså inte ett kapat svar. Ett nytt
      // försök med samma begäran, EN gång, innan användaren får ett fel.
      if (!extracted.ok && validator) {
        try {
          const omforsok = await fetchWithRetry('https://openrouter.ai/api/v1/chat/completions', modellBegaran);
          if (omforsok.ok) {
            const omData = /** @type {OpenRouterSvar} */ (await omforsok.json());
            const omContent = omData.choices?.[0]?.message?.content;
            const omExtracted = extractJsonContent(omContent);
            await logga(aiData.usage?.total_tokens || 0, 'ogiltig JSON, nytt försök gjort');
            if (omExtracted.ok) {
              extracted = omExtracted;
              aiData.usage = omData.usage ?? aiData.usage;
            }
          }
        } catch (err) {
          console.warn(`[AI] ${fn}: nytt försök efter ogiltig JSON misslyckades — ${err && err.message}`);
        }
      }

      if (!extracted.ok) {
        if (validator) {
          await logga(aiData.usage?.total_tokens || 0, 'svaret gick inte att tolka som JSON');
          return res.status(502).json({
            error: 'AI-svaret gick inte att tolka. Försök igen om en stund.',
            code: 'AI_INVALID_RESPONSE',
          });
        }
        content = { raw: content };
      } else if (validator) {
        // Andra argumentet: indata efter sanering, för validatorer som måste
        // jämföra svaret mot underlaget (AIX1: citat mot annonstexten).
        const checked = validator(extracted.value, promptData);
        if (!checked.ok) {
          console.warn(`[AI] ${fn}: ogiltig svarsform — ${checked.error}`);
          await logga(aiData.usage?.total_tokens || 0, `ogiltig svarsform: ${checked.error}`);
          return res.status(502).json({
            error: 'AI-svaret hade inte det format som behövdes. Försök igen om en stund.',
            code: 'AI_INVALID_RESPONSE',
          });
        }
        content = checked.value;
      } else {
        content = extracted.value;
      }
    }

    // OpenRouter returnerar usage i icke-strömmande svar — exakt tokensiffra.
    // Awaitas: se _utils/ai-usage-log.js.
    await logga(aiData.usage?.total_tokens || 0);

    return res.status(200).json({ success: true, [prompt.responseKey]: pseudo ? pseudo.ut(content) : content });
  } catch (error) {
    console.error('Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = medFelrapport('ai', hanterare);

// Exponerat enbart för test — Vercel anropar bara default-exporten ovan.
// Art. 9-grinden är den enda kontroll som inte går att kringgå från klienten,
// så dess fail-closed-beteende ska vara testat, inte antaget (UX13).
module.exports.ART9_FUNCTIONS = ART9_FUNCTIONS;
module.exports.checkArt9Consent = checkArt9Consent;
// B28: den allmänna AI-av-grinden och dess namngivna undantagslista — samma
// motivering som ovan, testat är bättre än antaget för en fail-closed-grind.
module.exports.AI_ENABLED_EXEMPT_FUNCTIONS = AI_ENABLED_EXEMPT_FUNCTIONS;
module.exports.OPENROUTER_PROVIDER_EU_STRIKT = OPENROUTER_PROVIDER_EU_STRIKT;
module.exports.checkAiEnabled = checkAiEnabled;
// B29: PII-maskeringen. Exponerad så att servermaskering kan testas oberoende
// av OpenRouter-anropet — annars syns ett trasigt regex bara som ett
// personnummer i en riktig leverantörs loggar.
module.exports.stripPii = stripPii;
// AR4 (2026-08-17): promptbiblioteket. Exponerat så att sanningsregeln kan
// kontrolleras maskinellt i stället för att upptäckas i en granskning var
// tredje vecka. `personligt-brev` fick regeln i C11, `ai-cover-letter` fick
// den aldrig, `profile-summary` skrev påhittad persona till databasen och
// `karriarplan` gav amerikanska medelklassråd till någon utan inkomst — fyra
// prompter, samma lucka, upptäckt en i taget. Testet gör luckan omöjlig att
// införa tyst i en femte.
module.exports.PROMPTS = PROMPTS;
// (B14: samma export bär också sanningskraven i CV-prompten till test — en
// prompt som ber modellen "föreslå rimliga siffror" syns annars bara i
// användarens färdiga CV.)
module.exports.sanitizeInput = sanitizeInput;
// B17/B18: svarsvalideringen och modell-låsningen är de två grindar som
// bestämmer vad som lämnar respektive når portalen. Båda exponeras för test —
// ett fel i dem syns annars först som en tom ruta i ett AF-dokument eller som
// en oväntad faktura.
module.exports.extractJsonContent = extractJsonContent;
module.exports.RESPONSE_VALIDATORS = RESPONSE_VALIDATORS;
module.exports.A2_BESVARAD = A2_BESVARAD;
module.exports.A2_FUNKTIONER = A2_FUNKTIONER;
module.exports.resolveModel = resolveModel;
module.exports.LOCKED_MODEL = LOCKED_MODEL;
module.exports.fetchWithRetry = fetchWithRetry;
// BL2: organisationens AI-brytare för personalens egna anrop. Exponeras för
// test av samma skäl som grindarna ovan — det är den som gör B2B-sidans löfte
// ("AI-funktionerna kan stängas av för hela organisationen") sant.
module.exports.checkPersonalOrgAiEnabled = checkPersonalOrgAiEnabled;
module.exports.checkArPersonal = checkArPersonal;
