/**
 * Job Alerts Email Notification Service
 * Vercel Serverless Function for sending job alert emails
 *
 * Endpoints:
 * - POST /api/job-alerts?action=check - Check for new jobs and send notifications
 * - POST /api/job-alerts?action=send-digest - Send daily digest email
 */

const { createClient } = require('@supabase/supabase-js');
const { getRateLimitClient } = require('./_utils/rate-limit-client.js');
const { medFelrapport, skickaHandelse } = require('./_utils/sentry.js');
const { avgorSvar, arReserveradAdress } = require('./_utils/mejlutfall.js');

// Service-klient: används för cron-jobb och för operationer som kräver
// service-role (skriva till email_notifications, läsa profiles utan RLS).
// ALDRIG använd utan föregående auth-kontroll (verifyUserAuth eller verifyCronSecret).
const supabase = createClient(
  process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
  // F3-bifynd (2026-09-13): Vercel-env heter SUPABASE_SERVICE_ROLE_KEY — med bara
  // SUPABASE_SERVICE_KEY föll funktionen tyst tillbaka på anon-nyckeln, och cron-
  // körningen läste bevakningar under RLS som anon (= ingenting).
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY
);

// Anon-klient enbart för token-verifiering (ger oss user-id från JWT).
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
const supabaseAnon = SUPABASE_URL && SUPABASE_ANON_KEY
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// DE2 (2026-09-08): länkarna i mejlen föll tillbaka på
// den gamla stagingdomanen deltagarportalen.se (avregistrerad 2026-09) — när VITE_APP_URL saknas, och de
// saknade dessutom brädgården: portalen kör HashRouter, så
// `https://www.jobin.se/job-search` landar på startsidan. `?tab=alerts` har
// aldrig varit en rutt; bevakningarna bor på `/#/job-search/alerts`
// (jfr `byggPortalnotis`, som av samma skäl skriver sökvägen UTAN `#` —
// den går genom `navigate()`, inte genom webbläsarens adressfält).
// Reservvärdet är produktionsdomänen; `jobin.se` utan www svarar 307 dit.
const APP_URL = (process.env.VITE_APP_URL || 'https://www.jobin.se').replace(/\/+$/, '');
const JOBBSOK_URL = `${APP_URL}/#/job-search`;
const BEVAKNINGAR_URL = `${APP_URL}/#/job-search/alerts`;

// Verifiera Bearer-token. Returnerar user-objekt eller null.
async function verifyUserAuth(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization;
  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  if (!supabaseAnon) return null;
  const token = authHeader.substring(7);
  try {
    const { data, error } = await supabaseAnon.auth.getUser(token);
    if (error || !data?.user) return null;
    return data.user;
  } catch (err) {
    console.error('[job-alerts] auth verify error:', err.message);
    return null;
  }
}

// Konstant-tids strängjämförelse — skyddar mot timing-attacker.
function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

// Verifiera cron-secret för server-till-server-anrop. Stöder två format:
//   1. x-cron-secret: <secret>            — t.ex. GitHub Actions, externa cron
//   2. Authorization: Bearer <secret>     — Vercel Cron's konvention
// Den senare gör att samma endpoint fungerar OOTB med Vercel Cron-config i
// vercel.json utan extra wiring. Kollas EFTER user-JWT-verifiering så att
// giltiga user-tokens inte krockar med cron-secret.
function verifyCronSecret(req) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return false;

  const xHeader = req.headers['x-cron-secret'] || req.headers['X-Cron-Secret'];
  if (typeof xHeader === 'string' && constantTimeEqual(xHeader, expected)) {
    return true;
  }

  const authHeader = req.headers.authorization || req.headers.Authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    if (constantTimeEqual(token, expected)) {
      return true;
    }
  }

  return false;
}

// Security: Allowed origins for CORS
const ALLOWED_ORIGINS = [
  // www.jobin.se STAR FORST: ALLOWED_ORIGINS[0] ar vad ett okant ursprung far tillbaka.
  // deltagarportalen.se borttagen 2026-09-24 (BS1): avregistrerad (NXDOMAIN).
  // Vaktat av cors-avregistrerad-doman.test.ts.
  'https://www.jobin.se',
  'https://jobin.se',
  'https://deltagarportalen.vercel.app',
  'https://deltagarportal.vercel.app',
  process.env.FRONTEND_URL,
  ...(process.env.NODE_ENV !== 'production' ? [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:3000',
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
 * (En helt frammande origin faller tillbaka pa www.jobin.se sedan BS1, 2026-09-24.)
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

function getCorsHeaders(requestOrigin) {
  const isAllowed = ALLOWED_ORIGINS.includes(requestOrigin);
  const origin = isAllowed ? requestOrigin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  };
}

// ============================================
// Rate Limiting
// ============================================

const JOB_ALERT_RATE_LIMITS = {
  'check': { limit: 5, windowMinutes: 60 },      // Cron job
  'check-user': { limit: 10, windowMinutes: 15 }, // User-triggered
  'send-digest': { limit: 2, windowMinutes: 60 }, // Daily digest
  'default': { limit: 10, windowMinutes: 15 }
};

// In-memory fallback när Supabase-RPC failar (per-instans). Förhindrar
// obegränsade anrop vid DB-avbrott istället för att släppa igenom allt.
const rlFallbackStore = new Map();
function rateLimitFallback(identifier, action, config) {
  const key = `${identifier}:${action}`;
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

async function checkRateLimit(identifier, action) {
  const config = JOB_ALERT_RATE_LIMITS[action] || JOB_ALERT_RATE_LIMITS.default;

  try {
    // RL1: egen rate-limit-klient (service-nyckel, bara för RPC:n). Faller på den
    // allmänna klienten om URL saknas helt.
    const { data, error } = await (getRateLimitClient() || supabase).rpc('check_rate_limit', {
      p_identifier: identifier,
      p_endpoint: `job-alerts-${action}`,
      p_max_requests: config.limit,
      p_window_minutes: config.windowMinutes
    });

    if (error) {
      console.error('[RateLimit] Error, using in-memory fallback:', error.message);
      return rateLimitFallback(identifier, action, config);
    }

    if (data && data.length > 0) {
      const result = data[0];
      return {
        allowed: result.allowed,
        remaining: result.remaining || 0,
        resetIn: result.reset_at
          ? Math.max(0, new Date(result.reset_at).getTime() - Date.now())
          : config.windowMinutes * 60 * 1000
      };
    }

    return { allowed: true, remaining: config.limit, resetIn: 0 };
  } catch (err) {
    console.error('[RateLimit] Error, using in-memory fallback:', err.message);
    return rateLimitFallback(identifier, action, config);
  }
}

// Arbetsförmedlingen API
const AF_API_URL = 'https://jobsearch.api.jobtechdev.se/search';

/**
 * HTML-eskapering för allt i mejlmallarna som inte är vår egen text:
 * bevakningsnamnet skriver användaren, annonsfälten kommer från AF.
 * Samma funktion som aktivitet-mejl.js och pass-paminnelse.js (DE1).
 * Vaktat av src/test/api-job-alerts-eskapering.test.ts.
 */
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Email templates
const templates = {
  newJobsAlert: (alertName, jobs, _userEmail) => ({
    subject: `🔔 ${jobs.length} nya jobb matchar "${alertName}"`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Nya jobbmatchningar</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 0; background-color: #f5f5f5;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%); padding: 30px; border-radius: 16px 16px 0 0;">
      <h1 style="color: white; margin: 0; font-size: 24px;">🔔 Nya jobbmatchningar</h1>
      <p style="color: rgba(255,255,255,0.9); margin: 10px 0 0 0;">Din bevakning "${esc(alertName)}" har ${jobs.length} nya träffar</p>
    </div>

    <div style="background: white; padding: 20px; border-radius: 0 0 16px 16px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
      ${jobs.slice(0, 5).map(job => `
        <div style="border-bottom: 1px solid #e5e5e5; padding: 15px 0;">
          <h3 style="margin: 0 0 5px 0; color: #1f2937;">${esc(job.headline || job.title)}</h3>
          <p style="margin: 0 0 5px 0; color: #6b7280; font-size: 14px;">${esc(job.employer?.name || job.company)}</p>
          <p style="margin: 0; color: #9ca3af; font-size: 12px;">
            📍 ${esc(job.workplace_address?.municipality || job.location || 'Plats ej angiven')}
            ${job.publication_date ? ` • 📅 ${new Date(job.publication_date).toLocaleDateString('sv-SE')}` : ''}
          </p>
          <a href="https://arbetsformedlingen.se/platsbanken/annonser/${encodeURIComponent(String(job.id ?? ''))}"
             style="display: inline-block; margin-top: 10px; padding: 8px 16px; background: #14b8a6; color: white; text-decoration: none; border-radius: 8px; font-size: 14px;">
            Läs mer →
          </a>
        </div>
      `).join('')}

      ${jobs.length > 5 ? `
        <p style="text-align: center; padding: 15px 0; color: #6b7280;">
          ... och ${jobs.length - 5} fler jobb
        </p>
      ` : ''}

      <div style="text-align: center; padding-top: 20px;">
        <a href="${JOBBSOK_URL}"
           style="display: inline-block; padding: 12px 24px; background: #0d9488; color: white; text-decoration: none; border-radius: 10px; font-weight: 600;">
          Se alla matchningar
        </a>
      </div>
    </div>

    <div style="text-align: center; padding: 20px; color: #9ca3af; font-size: 12px;">
      <p>Du får detta mail för att du har en aktiv bevakning.</p>
      <p>
        <a href="${BEVAKNINGAR_URL}" style="color: #14b8a6;">
          Hantera bevakningar
        </a>
      </p>
    </div>
  </div>
</body>
</html>
    `,
    text: `Nya jobbmatchningar för "${alertName}"\n\n${jobs.slice(0, 5).map(job =>
      `${job.headline || job.title}\n${job.employer?.name || job.company}\n${job.workplace_address?.municipality || 'Plats ej angiven'}\n`
    ).join('\n')}\n\nSe alla matchningar: ${JOBBSOK_URL}`
  }),

  dailyDigest: (alerts, _userEmail) => {
    const totalJobs = alerts.reduce((sum, a) => sum + a.newJobs.length, 0);
    return {
      subject: `📊 Din dagliga jobbsammanfattning - ${totalJobs} nya jobb`,
      html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 0; background-color: #f5f5f5;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%); padding: 30px; border-radius: 16px 16px 0 0;">
      <h1 style="color: white; margin: 0; font-size: 24px;">📊 Din dagliga jobbsammanfattning</h1>
      <p style="color: rgba(255,255,255,0.9); margin: 10px 0 0 0;">${new Date().toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    </div>

    <div style="background: white; padding: 20px; border-radius: 0 0 16px 16px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
      <div style="background: #f3f4f6; padding: 15px; border-radius: 12px; margin-bottom: 20px; text-align: center;">
        <p style="margin: 0; color: #6b7280; font-size: 14px;">Totalt nya jobb idag</p>
        <p style="margin: 5px 0 0 0; color: #1f2937; font-size: 36px; font-weight: bold;">${totalJobs}</p>
      </div>

      ${alerts.map(alert => `
        <div style="border: 1px solid #e5e5e5; border-radius: 12px; padding: 15px; margin-bottom: 15px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <h3 style="margin: 0; color: #1f2937; font-size: 16px;">🔔 ${esc(alert.name)}</h3>
            <span style="background: ${alert.newJobs.length > 0 ? '#dcfce7' : '#f3f4f6'}; color: ${alert.newJobs.length > 0 ? '#166534' : '#6b7280'}; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600;">
              ${alert.newJobs.length} nya
            </span>
          </div>
          ${alert.newJobs.length > 0 ? `
            <div style="margin-top: 10px;">
              ${alert.newJobs.slice(0, 2).map(job => `
                <p style="margin: 5px 0; font-size: 14px; color: #4b5563;">
                  • ${esc(job.headline || job.title || job.job_title)} - ${esc(job.employer?.name || (typeof job.employer === 'string' ? job.employer : '') || job.company)}
                </p>
              `).join('')}
              ${alert.newJobs.length > 2 ? `<p style="margin: 5px 0; font-size: 12px; color: #9ca3af;">... och ${alert.newJobs.length - 2} fler</p>` : ''}
            </div>
          ` : ''}
        </div>
      `).join('')}

      <div style="text-align: center; padding-top: 10px;">
        <a href="${JOBBSOK_URL}"
           style="display: inline-block; padding: 12px 24px; background: #7c3aed; color: white; text-decoration: none; border-radius: 10px; font-weight: 600;">
          Utforska alla jobb
        </a>
      </div>
    </div>
  </div>
</body>
</html>
      `,
      text: `Din dagliga jobbsammanfattning\n${totalJobs} nya jobb idag\n\n${alerts.map(a => `${a.name}: ${a.newJobs.length} nya jobb`).join('\n')}`
    };
  }
};

/**
 * NUTS-3-kod → länskod som JobSearch-API:et förstår.
 *
 * 2026-09-24: bevakningarna sparar länet som NUTS-3 (`SE224`), eftersom det är
 * koden `data/afRegions.ts` och jobbsökets länsväljare använder. Men JobSearch
 * förstår INTE NUTS-koder: `region=SE224` ger noll träffar, utan felkod.
 * Klienten har aldrig skickat koden till AF — den filtrerar lokalt på
 * länsnamn (`getRegionNames` i services/arbetsformedlingenApi.ts). Cron-vägen
 * skickade den rakt av. Uppmätt mot AF samma dag: prodens enda aktiva
 * bevakning (Skåne, skapad 2026-09-10) hade 3 matchande annonser under sin
 * livstid och hittade 0 — `region=12` ger de 3. Varje länsbunden bevakning
 * har alltså varit tyst sedan den skapades.
 *
 * Tabellen är en kopia av `lanskod` i client/src/data/afRegions.ts (den filen
 * är TypeScript för webbläsaren, den här CommonJS). Testet
 * src/test/api-job-alerts-sokparametrar.test.ts jämför dem, så de kan inte
 * glida isär tyst. Okänd kod → ingen länsparameter hellre än en gissning som
 * ger noll träffar.
 */
const NUTS_TILL_LANSKOD = {
  SE110: '01', SE232: '14', SE224: '12', SE121: '03', SE122: '04',
  SE123: '05', SE211: '06', SE212: '07', SE213: '08', SE214: '09',
  SE221: '10', SE231: '13', SE311: '17', SE124: '18', SE125: '19',
  SE312: '20', SE313: '21', SE321: '22', SE322: '23', SE331: '24',
  SE332: '25',
};

/**
 * Länskoden AF ska ha, eller null. Tar emot både NUTS (`SE224`) och en redan
 * tvåsiffrig länskod (`12`).
 * @param {unknown} region
 * @returns {string | null}
 */
function afLanskod(region) {
  if (typeof region !== 'string' || !region.trim()) return null;
  const r = region.trim().toUpperCase();
  if (Object.prototype.hasOwnProperty.call(NUTS_TILL_LANSKOD, r)) return NUTS_TILL_LANSKOD[r];
  if (/^\d{2}$/.test(r) && Object.values(NUTS_TILL_LANSKOD).includes(r)) return r;
  return null;
}

const AF_ANSTALLNINGSTYP = {
  // Samma koncept-id som klientens jobbsök (services/arbetsformedlingenApi.ts).
  heltid: 'Y29uY2VwdF9pZDovVFlCLzEwL0FCL0FVRA',
  deltid: 'Y29uY2VwdF9pZDovVFlCLzEwL0FCL0FWUQ',
};

/**
 * Anställningstyper som AF inte filtrerar på server-side (allt utom heltid/deltid)
 * filtreras på träffarnas etikett, som klienten gör.
 *
 * @template T
 * @param {T[]} hits
 * @param {string | null | undefined} typ
 * @returns {T[]}
 */
function filtreraAnstallningstyp(hits, typ) {
  const t = String(typ || '').trim().toLowerCase();
  if (!t || AF_ANSTALLNINGSTYP[t]) return hits;
  return hits.filter((j) => String(/** @type {{ employment_type?: { label?: string } }} */ (j).employment_type?.label || '').toLowerCase().includes(t));
}

/**
 * Bygger AF-frågan för en bevakning — samma tolkning som jobbsöket i klienten.
 *
 * Kommunen är ett NAMN (fritext från formuläret, t.ex. "Malmö"), inte en
 * kommunkod. `municipality=Malmö` ger noll träffar hos AF; klienten lägger
 * därför namnet i fritextsökningen (`searchJobs` i arbetsformedlingenApi.ts),
 * och det gör vi här också.
 *
 * @param {{ query?: string | null, region?: string | null, municipality?: string | null,
 *   remote?: boolean | null, employmentType?: string | null, publishedAfter?: string, limit?: number | string }} params
 * @returns {URLSearchParams}
 */
function byggAfSokparametrar(params) {
  const searchParams = new URLSearchParams();
  let q = typeof params.query === 'string' ? params.query.trim() : '';
  const kommun = typeof params.municipality === 'string' ? params.municipality.trim() : '';
  if (kommun && !q.toLowerCase().includes(kommun.toLowerCase())) {
    q = q ? `${q} ${kommun}` : kommun;
  }
  if (q) searchParams.append('q', q);
  const lan = afLanskod(params.region);
  if (lan) searchParams.append('region', lan);
  if (params.remote) searchParams.append('remote', 'true');
  const anstTyp = AF_ANSTALLNINGSTYP[String(params.employmentType || '').trim().toLowerCase()];
  if (anstTyp) searchParams.append('employment-type', anstTyp);
  if (params.publishedAfter) searchParams.append('published-after', params.publishedAfter);
  searchParams.append('limit', String(params.limit || '20'));
  return searchParams;
}

/**
 * Search jobs from Arbetsförmedlingen.
 *
 * Returnerar `null` när AF inte gav något svar att lita på (timeout, 5xx,
 * nätverksfel). Tidigare blev det `{ hits: [] }`, och då kunde anroparen inte
 * skilja ett avbrott från "inga nya jobb": bevakningens `last_checked_at`
 * flyttades fram och varje annons från avbrottet föll bort för gott
 * (2026-09-22, vaktat av src/test/api-job-alerts-af-avbrott.test.ts).
 *
 * @returns {Promise<unknown | null>}
 */
async function searchJobs(params) {
  const searchParams = byggAfSokparametrar(params);

  // A15 (2026-07-23): 8s timeout så en hängande AF-anslutning inte kan
  // hålla serverless-instansen till Vercels maxDuration (jfr af-jobsearch-edgen)
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${AF_API_URL}?${searchParams.toString()}`, {
      headers: { 'Accept': 'application/json' },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`AF API error: ${response.status}`);
    return await response.json();
  } catch (error) {
    console.error('Error searching jobs:', error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// E-postleverans via Resend — samma tjänst som supabase/functions/
// send-invite-email. Kräver RESEND_API_KEY + EMAIL_FROM i Vercel-env.
// Utan nyckel köas mejlet som 'pending' i email_notifications utan leverans
// (tidigare beteende) så inget går förlorat, men då mejlas inga bevakningar.
//
// DE2 (2026-09-08): EMAIL_FROM föll tidigare tillbaka på
// `onboarding@resend.dev` — Resends sandlåda, som bara levererar till
// kontoägaren. Ett mejl därifrån ser skickat ut i loggen och når aldrig
// deltagaren. Saknas adressen är det nu ett fel som syns: handlern svarar
// 500 (se `saknarAvsandare`), och skulle vi ändå hamna här markeras mejlet
// 'failed' i stället för att gå till sandlådan.
//
// DV2 (2026-12-27): svaret säger vad som hände, så att körningen kan räkna:
// 'skickat', 'misslyckat' (även 'pending' utan nyckel — inget når mottagaren)
// eller 'reserverat' (demoadress, varken skickat eller fel).
/** @returns {Promise<'skickat' | 'misslyckat' | 'reserverat'>} */
async function sendEmail(to, subject, html, text) {
  // 2026-09-29: demo-/testkonton ligger på reserverade domäner (@example.com,
  // .test …) som aldrig kan ta emot post. Resend svarar 422 och mejlet loggades
  // som `failed`. Överhoppat, inte fel — samma regel som pass-paminnelse och
  // aktivitet-mejl. Vaktat av src/test/api-job-alerts-reserverade-domaner.test.ts.
  if (arReserveradAdress(to)) return 'reserverat';

  const resendApiKey = process.env.RESEND_API_KEY;
  const emailFrom = process.env.EMAIL_FROM;

  let status = 'pending';
  if (resendApiKey && !emailFrom) {
    console.error('[job-alerts] EMAIL_FROM saknas — mejlet skickas inte (ingen sandlådeadress som reserv)');
    status = 'failed';
  } else if (resendApiKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: emailFrom, to: [to], subject, html, text }),
      });
      if (!response.ok) {
        const errBody = await response.text().catch(() => 'unknown');
        throw new Error(`Resend ${response.status}: ${errBody}`);
      }
      status = 'sent';
    } catch (error) {
      console.error('[job-alerts] Resend-leverans misslyckades:', error);
      status = 'failed';
    }
  } else {
    console.warn('[job-alerts] RESEND_API_KEY saknas — mejl köas som pending utan leverans');
  }

  // Logga alltid mejlet i databasen (leveransspårning). Går loggningen fel
  // ändrar det inte utfallet: mejlet har gått iväg, eller inte, redan innan.
  // supabase-js kastar inte vid databasfel, det svarar med `{ error }`.
  const { error: loggfel } = await supabase.from('email_notifications').insert({
    recipient: to,
    subject,
    body_html: html,
    body_text: text,
    status,
    created_at: new Date().toISOString()
  });
  if (loggfel) console.error('Error storing email notification:', loggfel.message);

  return status === 'sent' ? 'skickat' : 'misslyckat';
}

/**
 * Skapar notisen som syns på klockan i portalens toppnav.
 *
 * Klockan (`NotificationBell` → `useNotifications`) läser tabellen
 * `notifications`. Fram till 2026-08-26 skrev ingenting i portalen dit:
 * `createNotification()` i `hooks/useNotifications.ts` hade **noll anropare**,
 * och prod hade noll rader. Klockan kunde alltså aldrig visa något — den var
 * tom av konstruktion, inte för att inget hänt.
 *
 * Den här funktionen kör med service role och går därför förbi RLS-policyn
 * (`auth.uid() = user_id`), som annars bara låter användaren skriva åt sig själv.
 *
 * En notis per bevakning och körning — inte en per jobb. Tio nya träffar ska
 * inte ge tio rader att bocka av.
 *
 * @param {string} userId
 * @param {{ id: string, name?: string }} alert
 * @param {number} antalNyaJobb
 */
async function skapaPortalnotis(userId, alert, antalNyaJobb) {
  try {
    const { error } = await supabase.from('notifications').insert(
      byggPortalnotis(userId, alert, antalNyaJobb)
    );
    if (error) throw error;
  } catch (error) {
    // Notisen är en bonus ovanpå mejlet. Faller den ska körningen fortsätta
    // för resten av användarnas bevakningar.
    console.error('[job-alerts] Kunde inte skapa portalnotis:', error);
  }
}

/**
 * Bygger raden. Egen funktion för att den ska gå att pröva utan databas —
 * ett test som mockar `.insert()` bevisar bara att mocken anropades.
 *
 * `action_url` är en **router-sökväg utan `#`**. Portalen kör HashRouter, och
 * `NotificationBell` navigerar med `navigate(action_url)`. Ett värde som
 * `/#/job-search/alerts` blir då `#/#/job-search/alerts` och leder ingenstans.
 *
 * @param {string} userId
 * @param {{ id: string, name?: string }} alert
 * @param {number} antalNyaJobb
 */
function byggPortalnotis(userId, alert, antalNyaJobb) {
  const namn = alert.name || 'din bevakning';
  const jobbtext = antalNyaJobb === 1 ? 'ett nytt jobb' : `${antalNyaJobb} nya jobb`;
  return {
    user_id: userId,
    type: 'job_match',
    title: antalNyaJobb === 1 ? 'Ett nytt jobb i din bevakning' : `${antalNyaJobb} nya jobb i din bevakning`,
    message: `Bevakningen "${namn}" har hittat ${jobbtext} sedan förra kontrollen.`,
    action_url: '/job-search/alerts',
    data: { alert_id: alert.id, new_jobs: antalNyaJobb }
  };
}

/**
 * Ska den här bevakningen mejlas i dagens körning?
 *
 * Cron-schemat i `client/vercel.json` kör `action=check` **en gång per dygn**
 * (06:00 UTC). Utan den här grinden fick varje bevakning med frekvens ≠ 'none'
 * ett mejl varje dygn — även de som användaren satt till 'weekly'. Det är samma
 * felklass som resten av portalen betalat av: gränssnittet lovar en sak och
 * koden gör en annan.
 *
 * - `none`   → aldrig mejl (aviseringen finns kvar i `job_notifications`)
 * - `weekly` → bara på måndagar
 * - allt annat (`daily`, `instant`, saknat värde) → varje körning, alltså dagligen
 *
 * `instant` levereras alltså dagligen, inte direkt. Ingen kodväg sätter det
 * värdet i dag — `useJobAlerts.ts` skapar alltid `daily` — men typen i
 * `services/jobsApi.ts` tillåter det, så beteendet står skrivet här i stället
 * för att gissas. Vill vi ha äkta `instant` krävs tätare cron, vilket i sin tur
 * kräver att Vercel-planen tillåter det.
 *
 * @param {string | null | undefined} frequency
 * @param {Date} [now] Injicerbar för test.
 * @returns {boolean}
 */
function shouldEmailToday(frequency, now = new Date()) {
  if (frequency === 'none') return false;
  if (frequency === 'weekly') return now.getUTCDay() === 1; // måndag
  return true;
}

/**
 * Är huvudbrytaren för e-post påslagen för den här användaren?
 *
 * Källan är `user_preferences.email_notifications`, som `settingsStore` skriver
 * när användaren rör reglaget på /settings.
 *
 * **Fail open, med avsikt.** Saknas raden har användaren aldrig rört reglaget,
 * och `settingsStore` har `true` som standard — att tolka frånvaro som "nej"
 * hade tystat bevakningar användaren själv skapat. Går uppslaget fel skickar vi
 * också, eftersom kostnaden är ett mejl för mycket, inte en förlorad rättighet.
 * Jämför art. 9-samtyckesgrinden, som är fail closed just för att kostnaden där
 * är den motsatta (se CLAUDE.md, lärdomen 2026-08-03).
 *
 * Bara ett uttryckligt `false` stoppar mejlet.
 *
 * @param {string} userId
 * @returns {Promise<boolean>}
 */
async function mejlArPaslaget(userId) {
  try {
    const { data, error } = await supabase
      .from('user_preferences')
      .select('email_notifications')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    return tolkaMejlbrytare(data);
  } catch (error) {
    console.error('[job-alerts] Kunde inte läsa e-postbrytaren, skickar ändå:', error);
    return true;
  }
}

/**
 * Själva beslutet, utan databas — så att det går att pröva.
 *
 * @param {{ email_notifications?: boolean | null } | null | undefined} rad
 * @returns {boolean} true = mejla
 */
function tolkaMejlbrytare(rad) {
  return rad?.email_notifications !== false;
}

/** Ett läsfel är inte "inget att göra". */
function lasfel(vad, error) {
  return new Error(`Kunde inte läsa ${vad}: ${error.message}`);
}

const DYGN = 24 * 60 * 60 * 1000;

/**
 * Vilket fönster AF ska frågas om, och om mejl ska gå ut i den här körningen.
 *
 * `last_checked_at` styr både mejlet och portalnotisen, och det finns ingen
 * egen kolumn för "senast mejlad". Därför flyttas den bara fram när inget mejl
 * är skyldigt (DV2, 2026-12-27):
 *   - dagligen: fram efter lyckat utskick, kvar när utskicket föll
 *   - veckovis: kvar mellan mejlen, så att den i praktiken är "senast mejlad".
 *     Har det gått mer än en vecka har måndagsmejlet fallit, och det skickas
 *     nästa körning.
 * Portalnotisen dubbleras ändå inte: den räknar bara jobb som inte redan finns
 * i `job_notifications`.
 *
 * @param {{ last_checked_at?: string | null, notification_frequency?: string | null }} alert
 * @param {boolean} villMejla - adress finns, brytaren på, frekvensen inte 'none'
 * @param {Date} nu
 */
function planeraBevakning(alert, villMejla, nu) {
  const vecka = alert.notification_frequency === 'weekly';
  const senast = alert.last_checked_at ? new Date(alert.last_checked_at) : null;
  const alder = senast ? nu.getTime() - senast.getTime() : 0;
  const forsenat = vecka && alder > 7.5 * DYGN;
  const mejlaNu = villMejla && (shouldEmailToday(alert.notification_frequency, nu) || forsenat);

  let fran = senast || new Date(nu.getTime() - DYGN);
  // Har något annat flyttat tidsstämpeln sedan förra mejlet (ny bevakning,
  // "Sök nu" i portalen) får måndagsmejlet ändå hela veckan. Gränsen 5,5 dygn
  // gör att ett sent mejl (tisdag) inte skickas en gång till veckan efter.
  if (vecka && mejlaNu && alder < 5.5 * DYGN) fran = new Date(nu.getTime() - 7 * DYGN);

  return { fran: fran.toISOString(), mejlaNu, vantar: villMejla && vecka && !mejlaNu };
}

// Check alerts for a specific user
async function checkUserAlerts(userId) {
  const utfall = { checked: 0, newJobs: 0, afFel: 0, skickade: 0, fel: 0, ejMarkerade: 0, lasfel: 0 };

  // Get user's active alerts
  const { data: alerts, error: alertsError } = await supabase
    .from('job_alerts')
    .select('*')
    .eq('user_id', userId)
    .eq('is_active', true);

  if (alertsError) throw lasfel('bevakningarna', alertsError);
  if (!alerts?.length) return utfall;
  utfall.checked = alerts.length;

  // Get user email. `maybeSingle`: en saknad profil är inget läsfel, men ett
  // fel får inte bli "ingen adress" — då flyttas fönstret utan mejl.
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('email')
    .eq('id', userId)
    .maybeSingle();
  if (profileError) throw lasfel('profilen', profileError);

  const userEmail = profile?.email;

  // Huvudbrytaren på /settings → Notifikationer → "E-postnotiser". Den skrivs
  // av `settingsStore` till `user_preferences.email_notifications` men lästes
  // fram till 2026-08-26 av ingen avsändare alls — brytaren stängde av
  // ingenting. Samma felklass som AI-brytaren i A23: en grind som finns i
  // gränssnittet men inte gäller.
  const skickaMejl = await mejlArPaslaget(userId);
  const nu = new Date();

  for (const alert of alerts) {
    const villMejla = Boolean(userEmail) && skickaMejl && alert.notification_frequency !== 'none';
    const plan = planeraBevakning(alert, villMejla, nu);

    const result = await searchJobs({
      query: alert.query,
      region: alert.region,
      municipality: alert.municipality,
      remote: alert.remote,
      employmentType: alert.employment_type,
      publishedAfter: plan.fran,
      limit: 50
    });

    // AF svarade inte: rör INTE last_checked_at. Nästa körning frågar då
    // efter samma fönster igen i stället för att hoppa över avbrottet.
    if (result === null) {
      utfall.afFel++;
      continue;
    }

    // DR5 (2026-08-17): `result` kommer ur ett otypat JSON-svar från AF:s
    // platsbanks-API. Formen nedan är de fält koden faktiskt läser — inte en
    // fullständig beskrivning av API:et. Avsmalnad i stället för tagen för
    // given, så att en ändrad fältstruktur syns här i stället för som en tom
    // avisering hos en användare.
    /** @typedef {{ id?: string, headline?: string, employer?: { name?: string },
     *   workplace_address?: { municipality?: string }, publication_date?: string }} AfJobb */
    const newJobs = filtreraAnstallningstyp(/** @type {{ hits?: AfJobb[] }} */ (result).hits || [], alert.employment_type);

    // Vilka av träffarna har portalen redan berättat om? Ett kvarhållet
    // fönster lämnar tillbaka dem igen, och de ska inte notifieras två gånger.
    const medId = newJobs.filter((j) => j.id);
    let osedda = medId;
    if (medId.length > 0) {
      const { data: kanda, error: kandaFel } = await supabase
        .from('job_notifications')
        .select('job_id')
        .eq('alert_id', alert.id)
        .in('job_id', medId.map((j) => j.id));
      if (kandaFel) {
        console.error('[job-alerts] Kunde inte läsa jobbnotiserna:', kandaFel.message);
        utfall.lasfel++;
        continue;
      }
      const sedda = new Set((kanda || []).map((r) => r.job_id));
      osedda = medId.filter((j) => !sedda.has(j.id));
    }

    // Store notifications
    // job_id, job_title och employer är NOT NULL i prod. En annons utan
    // arbetsgivarnamn (AF har sådana) fick förr hela upsert:en att avvisas,
    // och felet lästes aldrig — annonsen föll bort tyst. Nu reservvärde för
    // titel/arbetsgivare, överhopp utan id, och felet loggas.
    for (const job of osedda) {
      const { error: notisFel } = await supabase.from('job_notifications').upsert({
        alert_id: alert.id,
        user_id: userId,
        job_id: job.id,
        job_title: job.headline || 'Jobb utan rubrik',
        employer: job.employer?.name || 'Arbetsgivare ej angiven',
        location: job.workplace_address?.municipality,
        publication_date: job.publication_date,
        read: false,
        created_at: new Date().toISOString()
      }, { onConflict: 'alert_id,job_id' });
      if (notisFel) console.error('[job-alerts] Kunde inte spara jobbnotis:', notisFel.message);
    }

    // Notisen på klockan i toppnaven. Den lyder INTE under shouldEmailToday()
    // — frekvensen styr mejl, inte vad portalen visar när man är inne i den.
    // `none` betyder "mejla mig inte", inte "dölj att det finns nya jobb".
    if (osedda.length > 0) {
      utfall.newJobs += osedda.length;
      await skapaPortalnotis(userId, alert, osedda.length);
    }

    // Mejlet — bara om huvudbrytaren är på OCH bevakningens frekvens säger
    // att den ska levereras nu. Se planeraBevakning().
    let utskick = null;
    if (plan.mejlaNu && newJobs.length > 0) {
      const template = templates.newJobsAlert(alert.name, newJobs, userEmail);
      utskick = await sendEmail(userEmail, template.subject, template.html, template.text);
      if (utskick === 'skickat') utfall.skickade++;
      if (utskick === 'misslyckat') utfall.fel++;
    }

    // Flytta fönstret bara när inget mejl är skyldigt. En veckobevakning utan
    // tidigare kontroll får fönstrets början, annars glider "senaste dygnet"
    // med och måndagsmejlet tappar resten av veckan.
    const andring = {};
    if (newJobs.length > 0) andring.new_jobs_count = newJobs.length;
    if (utskick !== 'misslyckat') {
      if (!plan.vantar) andring.last_checked_at = new Date().toISOString();
      else if (!alert.last_checked_at) andring.last_checked_at = plan.fran;
    }
    if (Object.keys(andring).length === 0) continue;

    const { error: flyttFel } = await supabase.from('job_alerts').update(andring).eq('id', alert.id);
    if (flyttFel) {
      console.error('[job-alerts] Kunde inte uppdatera bevakningen', alert.id, flyttFel.message);
      // Mejlet är redan ute: nästa körning skickar det igen. Det ska synas.
      if (utskick === 'skickat') utfall.ejMarkerade++;
    }
  }

  return utfall;
}

// Check all active alerts (for cron job)
async function checkAllAlerts() {
  // Get all users with active alerts
  const { data: userIds, error } = await supabase
    .from('job_alerts')
    .select('user_id')
    .eq('is_active', true);

  if (error) throw lasfel('bevakningarna', error);

  const uniqueUsers = [...new Set((userIds || []).map(u => u.user_id))];
  const summa = { users: uniqueUsers.length, alerts: 0, newJobs: 0, afFel: 0, skickade: 0, fel: 0, ejMarkerade: 0, lasfel: 0 };

  for (const userId of uniqueUsers) {
    // Ett läsfel för en användare får inte stoppa de andras mejl.
    try {
      const r = await checkUserAlerts(userId);
      summa.alerts += r.checked;
      for (const k of ['newJobs', 'afFel', 'skickade', 'fel', 'ejMarkerade', 'lasfel']) summa[k] += r[k];
    } catch (e) {
      console.error('[job-alerts]', e instanceof Error ? e.message : e);
      summa.lasfel++;
    }
  }

  return summa;
}

// Send daily digest to a user
/** @returns {Promise<'skickat' | 'misslyckat' | 'reserverat' | 'inget'>} */
async function sendDailyDigest(userId) {
  // Get user's alerts with their new jobs
  const { data: alerts, error } = await supabase
    .from('job_alerts')
    .select('*, job_notifications(*)')
    .eq('user_id', userId)
    .eq('is_active', true)
    .eq('notification_frequency', 'daily');

  if (error) throw lasfel('bevakningarna', error);
  if (!alerts?.length) return 'inget';

  // Get user email
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('email')
    .eq('id', userId)
    .maybeSingle();

  if (profileError) throw lasfel('profilen', profileError);
  if (!profile?.email) return 'inget';

  // Samma huvudbrytare som i checkUserAlerts. Utan den här raden hade
  // sammanfattningsmejlet fortsatt gå ut till en användare som stängt av
  // e-postnotiser — brytaren hade då gällt på en av två utskicksvägar, vilket
  // är samma sorts halvgrind som sanningsregeln på en av fem AI-agenter.
  if (!(await mejlArPaslaget(userId))) return 'inget';

  // Format alerts with new jobs
  const alertsWithJobs = alerts.map(alert => ({
    name: alert.name,
    newJobs: (alert.job_notifications || []).filter(n => !n.read)
  }));

  if (alertsWithJobs.every(a => a.newJobs.length === 0)) {
    return 'inget'; // No new jobs, skip digest
  }

  const template = templates.dailyDigest(alertsWithJobs, profile.email);
  return sendEmail(profile.email, template.subject, template.html, template.text);
}

/**
 * DV2: cron-svaret. Läsfel → 500 (inte "0 bevakningar"), annars samma regel
 * som de andra mejljobben (_utils/mejlutfall.js).
 */
async function cronSvar(res, utfall, kropp, annanStatus) {
  const svar = avgorSvar(utfall);
  const status = utfall.lasfel > 0 ? 500 : annanStatus || svar.status;
  if (svar.larm) {
    console.error('[job-alerts]', svar.larm);
    // 5xx rapporteras redan av medFelrapport(); delvisa fel gör det inte.
    if (status < 500) {
      await skickaHandelse({ funktion: 'job-alerts', typ: 'MejlutskickDelvisFel', meddelande: svar.larm });
    }
  }
  return res.status(status).json({ success: status < 400, ...kropp });
}

/**
 * DE2: Resend-nyckel utan avsändaradress är en felkonfiguration som ska
 * synas, inte tystas med en sandlådeadress. Egen funktion så beslutet går
 * att pröva utan handler.
 *
 * @param {Record<string, string | undefined>} env - normalt process.env
 * @returns {boolean}
 */
function saknarAvsandare(env) {
  return Boolean(env.RESEND_API_KEY) && !env.EMAIL_FROM;
}

// Main handler
const hanterare = async (req, res) => {
  const requestOrigin = req.headers.origin;
  const corsHeaders = getCorsHeaders(requestOrigin);

  // Set CORS headers
  Object.entries(corsHeaders).forEach(([key, value]) => {
    res.setHeader(key, value);
  });

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // A15 (2026-07-23): explicit metod-allowlist — samma mönster som
  // ai.js/cv-pdf.js/upload-image.js. Auth per action fanns redan, men
  // GET/PUT/DELETE ska avvisas på metodnivå.
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const action = req.query.action || req.body?.action;

  // Auth-grindar PER ACTION. Detta är säkerhetspatch 2026-05-09 — tidigare
  // saknade endpointen all auth, vilket gjorde service-key-skrivningar
  // exploitbara via { action: 'check-user', userId: <godtycklig-uuid> }.
  let authedUserId = null;
  let isCron = false;

  if (action === 'check-user') {
    // Användar-triggad: kräver giltig Bearer-token. UserId tas FRÅN tokenen,
    // inte från req.body — annars kan en angripare skicka annan användares uuid.
    const user = await verifyUserAuth(req);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    authedUserId = user.id;
  } else if (action === 'check') {
    // Cron: kräver delad hemlighet.
    if (!verifyCronSecret(req)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    isCron = true;
  } else if (action === 'send-digest') {
    // Hybrid: en inloggad användare kan begära sin egen digest (Bearer),
    // ELLER en cron-process kan triggar alla (cron-secret).
    const user = await verifyUserAuth(req);
    if (user) {
      authedUserId = user.id;
    } else if (verifyCronSecret(req)) {
      isCron = true;
    } else {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  // Rate limiting: använd den autentiserade user-iden om vi har en, annars IP.
  const clientIP = req.headers['x-forwarded-for']?.split(',')[0]?.trim()
    || req.headers['x-real-ip']
    || 'unknown';
  const rateLimitId = authedUserId || clientIP;

  const rateLimit = await checkRateLimit(rateLimitId, action || 'default');
  if (!rateLimit.allowed) {
    const retryAfter = Math.ceil(rateLimit.resetIn / 1000);
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).json({
      error: 'Too many requests. Please try again later.',
      retryAfter
    });
  }

  // DE2: högljutt fel i stället för sandlådeadress. Kontrolleras EFTER auth
  // och rate-limit så att en oautentiserad anropare inte kan läsa av
  // konfigurationen.
  //
  // `send-digest` finns bara för att skicka mejl → 500. `check`/`check-user`
  // skriver också portalnotiser (`notifications`), som i dag är den enda
  // kanal som når fram (DE1: DNS saknar Resend) — de körs vidare, mejlen
  // markeras `failed` i sendEmail, och felet står i svaret så att cron-loggen
  // visar det i klartext i stället för att notiserna tystnar med.
  const emailConfigError = saknarAvsandare(process.env)
    ? 'E-postavsändare saknas (EMAIL_FROM). Inga bevakningsmejl skickas förrän den är satt.'
    : null;
  if (emailConfigError) {
    console.error('[job-alerts] EMAIL_FROM saknas i miljön — RESEND_API_KEY är satt men ingen avsändaradress. Sätt EMAIL_FROM (t.ex. "Jobin <noreply@jobin.se>") i Vercel.');
  }
  if (emailConfigError && action === 'send-digest') {
    return res.status(500).json({ error: emailConfigError });
  }

  try {
    switch (action) {
      case 'check': {
        // Cron: kontrollera alla aktiva bevakningar
        const result = await checkAllAlerts();
        // Föll VARJE AF-sökning är det vägen dit som är trasig, inte att
        // marknaden var tom — då ska cron-körningen synas som misslyckad
        // (samma regel som mejl-cronerna, _utils/mejlutfall.js). Delvisa fel
        // står i svaret; de bevakningarna prövas igen nästa körning.
        const allaAfFoll = result.afFel > 0 && result.afFel === result.alerts;
        return cronSvar(res, result, {
          message: `Checked ${result.alerts} alerts for ${result.users} users, found ${result.newJobs} new jobs`,
          ...result,
          ...(emailConfigError ? { emailConfigError } : {})
        }, allaAfFoll ? 502 : 0);
      }

      case 'check-user': {
        // Verifierad användare — alltid använd authedUserId, ignorera ev. userId i body
        const result = await checkUserAlerts(authedUserId);
        return res.json({ success: true, ...result, ...(emailConfigError ? { emailConfigError } : {}) });
      }

      case 'send-digest': {
        // Inloggad användare → bara sin egen digest (authedUserId override:ar body).
        // Cron → alla användare med daily-frekvens.
        if (authedUserId) {
          const utskick = await sendDailyDigest(authedUserId);
          return res.json({ success: true, sent: utskick === 'skickat' || utskick === 'reserverat' });
        }
        if (!isCron) {
          // Säkerhetsbälte — borde aldrig hända pga auth-gate ovan.
          return res.status(401).json({ error: 'Unauthorized' });
        }

        const { data: users, error: usersError } = await supabase
          .from('job_alerts')
          .select('user_id')
          .eq('is_active', true)
          .eq('notification_frequency', 'daily');
        if (usersError) throw lasfel('bevakningarna', usersError);

        const uniqueUsers = [...new Set((users || []).map(u => u.user_id))];
        const utfall = { skickade: 0, fel: 0, lasfel: 0 };
        for (const uid of uniqueUsers) {
          try {
            const utskick = await sendDailyDigest(uid);
            if (utskick === 'skickat') utfall.skickade++;
            if (utskick === 'misslyckat') utfall.fel++;
          } catch (e) {
            console.error('[job-alerts]', e instanceof Error ? e.message : e);
            utfall.lasfel++;
          }
        }
        return cronSvar(res, utfall, { digestsSent: utfall.skickade, totalUsers: uniqueUsers.length, ...utfall });
      }

      default:
        return res.status(400).json({ error: 'Invalid action. Use: check, check-user, send-digest' });
    }
  } catch (error) {
    console.error('Job alerts error:', error);
    return res.status(500).json({ error: error.message });
  }
};

// BL6: felrapportering till Sentry (sanerad) — se _utils/sentry.js
module.exports = medFelrapport('job-alerts', hanterare);

// Exponerad för test (O1, 2026-08-25). Vercel bryr sig bara om att
// `module.exports` är en funktion; extra egenskaper på den är osynliga i drift.
module.exports.shouldEmailToday = shouldEmailToday;
module.exports.byggPortalnotis = byggPortalnotis;
module.exports.tolkaMejlbrytare = tolkaMejlbrytare;
module.exports.saknarAvsandare = saknarAvsandare;
// Mejlmallarna — exponerade för src/test/api-job-alerts-eskapering.test.ts.
module.exports.templates = templates;
// 2026-09-24: AF-frågan och länsöversättningen — src/test/api-job-alerts-sokparametrar.test.ts.
module.exports.byggAfSokparametrar = byggAfSokparametrar;
module.exports.filtreraAnstallningstyp = filtreraAnstallningstyp;
module.exports.NUTS_TILL_LANSKOD = NUTS_TILL_LANSKOD;
