/**
 * AI Company Search Edge Function
 * Uses Perplexity Sonar (via OpenRouter) to search for companies
 * Then verifies against Bolagsverket API
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.38.4'
import { handleCorsPreflightOrNull, createCorsResponse } from '../_shared/cors.ts'
import { checkRateLimit } from '../_shared/rateLimit.ts'
import {
  AI_GATE_CODES,
  checkAiEnabled,
  valjModell, openRouterRouting,
  UTAN_SOKNING_TILLAGG,
  checkDailyTokenCap,
  clampInt,
  createAiErrorResponse,
  createGateDenialResponse,
  createTokenCapResponse,
  sanitizeForPrompt,
  maskeraAllt,
  loggaAiAnvandning,
  tokensIUsage,
} from '../_shared/aiGate.ts'
import { medFelrapport } from '../_shared/sentry.ts'
import { parseCompaniesFromResponse, fyllIOrgnummer, type CompanySearchResult } from './tolka.ts'
import { fetchMedTimeout, TIDSGRANS_AI_MS, TIDSGRANS_EXTERN_MS } from '../_shared/fetchMedTimeout.ts'
import { felstatus } from '../_shared/felstatus.ts'

// Indatagränser. `MAX_RESULTS_*` klampar `maxResults` innan det interpoleras
// in i systemprompten och innan det styr `slice()` + antalet
// Bolagsverket-uppslag. 25 är taket för vad ett sökresultat rimligen ska
// kosta i tredjepartsanrop; klienten skickar 10.
const MAX_RESULTS_MIN = 1
const MAX_RESULTS_MAX = 25
const MAX_RESULTS_DEFAULT = 10
const MAX_QUERY_LENGTH = 300

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions'
const BOLAGSVERKET_API_BASE = 'https://gw.api.bolagsverket.se/vardefulla-datamangder/v1'
const BOLAGSVERKET_TOKEN_URL = 'https://portal.api.bolagsverket.se/oauth2/token'

// Token cache for Bolagsverket
let cachedToken: { token: string; expiresAt: number } | null = null


/**
 * Get Bolagsverket access token
 */
async function getBolagsverketToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60000) {
    return cachedToken.token
  }

  const clientId = Deno.env.get('BOLAGSVERKET_CLIENT_ID')
  const clientSecret = Deno.env.get('BOLAGSVERKET_CLIENT_SECRET')

  if (!clientId || !clientSecret) {
    throw new Error('Bolagsverket credentials not configured')
  }

  const credentials = btoa(`${clientId}:${clientSecret}`)

  const response = await fetchMedTimeout(BOLAGSVERKET_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials&scope=vardefulla-datamangder:read vardefulla-datamangder:ping',
  }, TIDSGRANS_EXTERN_MS)

  if (!response.ok) {
    throw new Error(`Failed to get Bolagsverket token: ${response.status}`)
  }

  const data = await response.json()
  const expiresIn = data.expires_in || 3600

  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + (expiresIn * 1000),
  }

  return data.access_token
}

/**
 * Verify company against Bolagsverket
 */
async function verifyCompany(orgNumber: string): Promise<Record<string, unknown> | null> {
  try {
    const normalized = orgNumber.replace(/[-\s]/g, '').trim()

    if (!/^\d{10}$/.test(normalized)) {
      return null
    }

    const token = await getBolagsverketToken()

    const response = await fetchMedTimeout(`${BOLAGSVERKET_API_BASE}/organisationer`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ identitetsbeteckning: normalized }),
    }, TIDSGRANS_EXTERN_MS)

    if (!response.ok) {
      return null
    }

    const data = await response.json()

    if (data.organisationer && data.organisationer.length > 0) {
      const org = data.organisationer[0]

      // Extract key fields
      const orgNamn = org.organisationsnamn?.organisationsnamnLista?.[0]?.namn
      const orgForm = org.organisationsform?.klartext
      const postAddr = org.postadressOrganisation?.postadress

      return {
        orgNumber: normalized,
        name: orgNamn || '',
        legalForm: orgForm || '',
        address: {
          street: postAddr?.utdelningsadress || '',
          postalCode: postAddr?.postnummer || '',
          city: postAddr?.postort || '',
        },
        verified: true,
      }
    }

    return null
  } catch (err) {
    console.error('Verification error:', err)
    return null
  }
}

Deno.serve(medFelrapport('ai-company-search', async (req) => {
  // Handle CORS preflight
  const preflightResponse = handleCorsPreflightOrNull(req)
  if (preflightResponse) return preflightResponse

  const origin = req.headers.get('Origin')

  if (req.method !== 'POST') {
    return createCorsResponse({ error: 'Method not allowed' }, 405, origin)
  }

  try {
    // Parse request
    const body = await req.json()
    const { query, maxResults } = body

    // All användarstyrd indata saneras INNAN den når prompten. `query` gick
    // tidigare orörd in i användarprompten och `maxResults` otypkontrollerat
    // in i SYSTEMprompten (`Max ${maxResults} företag`) — en sträng därifrån
    // blev ordagrant en instruktion till modellen.
    const sokterm = sanitizeForPrompt(query, MAX_QUERY_LENGTH)
    const antalTraffar = clampInt(maxResults, MAX_RESULTS_MIN, MAX_RESULTS_MAX, MAX_RESULTS_DEFAULT)

    // Vi ber om FLER kandidater än vi ska visa.
    //
    // Uppmätt i drift 2026-08-19: en sökning på "bagerier" gav åtta träffar
    // där SAMTLIGA saknade organisationsnummer — och utan org.nr går företaget
    // varken att verifiera mot Bolagsverket eller att spara, så deltagaren fick
    // åtta rader hon inte kunde göra något med. Sidans hela syfte föll.
    //
    // Prompten krävde redan org.nr i versaler; att skärpa språket mer hjälper
    // inte. Det som hjälper är att ge modellen råd att slänga de kandidater den
    // inte kan belägga och ta nya i stället. Överskottet kostar ett par hundra
    // tokens och är oberoende av hur många som till slut visas.
    const antalKandidater = Math.min(MAX_RESULTS_MAX * 2, antalTraffar * 2 + 4)

    if (sokterm.length < 3) {
      return createAiErrorResponse(
        AI_GATE_CODES.INVALID_INPUT,
        'Söktermen måste vara minst 3 tecken',
        400,
        origin,
      )
    }

    // Auth check
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return createAiErrorResponse(AI_GATE_CODES.UNAUTHORIZED, 'Unauthorized', 401, origin)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const openRouterKey = Deno.env.get('OPENROUTER_API_KEY')

    if (!supabaseUrl || !serviceRoleKey || !openRouterKey) {
      return createAiErrorResponse(
        AI_GATE_CODES.SERVER_MISCONFIGURED,
        'Server configuration error',
        500,
        origin,
      )
    }

    // Verify user
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false }
    })

    const token = authHeader.replace('Bearer ', '')
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)

    if (authError || !user) {
      return createAiErrorResponse(AI_GATE_CODES.UNAUTHORIZED, 'Invalid token', 401, origin)
    }

    // ── Grindar, i ordning: flödesskydd → rättighet → kostnad ──────────────
    //
    // 1. RATE LIMIT (per användare). POLICY: FAIL OPEN, medvetet ärvd från
    //    `_shared/rateLimit.ts` — vid RPC-fel degraderar den till en
    //    in-memory-fallback som filens eget huvud kallar trasig på serverless
    //    (räknaren nollas vid cold start, isolat delar inte state). Den
    //    skyddar en PROJEKT-GLOBAL tredjepartskvot (OpenRouter/Perplexity),
    //    alltså pengar — inte en rättighet — och att neka alla sökningar när
    //    rate-limit-RPC:n hickar vore fel växel. Kompensationen ligger i steg
    //    3: tokentaket nedan failar CLOSED just för att den här failar open,
    //    så det aldrig blir noll kostnadsskydd samtidigt. Filen delas av åtta
    //    andra funktioner och ändras inte härifrån.
    const rateCheck = await checkRateLimit(user.id, 'ai-company-search')
    if (!rateCheck.allowed) {
      return createAiErrorResponse(
        AI_GATE_CODES.RATE_LIMITED,
        'För många sökningar. Vänta en stund och försök igen.',
        429,
        origin,
        { retryAfter: rateCheck.retryAfter ?? 60 },
      )
    }

    // 2. AI-BRYTAREN (`profiles.ai_enabled`). POLICY: FAIL CLOSED.
    //    Fram till 2026-08-19 fanns den inte här alls: ett konto med
    //    `ai_enabled = false` fick HTTP 200 med fullt AI-svar, vilket gjorde
    //    portalens löfte om att AI-behandling kan stängas av osant i drift.
    //    Klienten skickas service-role-klienten med avsikt: den går förbi RLS
    //    och når därför användarens profilrad oavsett hur policyerna på
    //    `profiles` ändras. Skickas en klient med bara anon-nyckeln in här
    //    läser den som `anon`, får 0 rader och nekar ALLA (A19). Se aiGate.ts.
    const aiGate = await checkAiEnabled(supabase, user.id)
    if (!aiGate.allowed) {
      console.warn(`[ai-company-search] Nekad av AI-grind (${aiGate.reason}) för ${user.id}`)
      return createGateDenialResponse(aiGate.reason ?? 'lookup_failed', origin)
    }

    // 3. DAGLIGT TOKENTAK. POLICY: FAIL CLOSED — se motiveringen i aiGate.ts.
    //    Delar budget med `client/api/ai.js` (samma `ai_usage_logs`).
    const tokenCap = await checkDailyTokenCap(supabase, user.id)
    if (!tokenCap.allowed) {
      console.warn(`[ai-company-search] Nekad av tokentak (${tokenCap.reason}) för ${user.id}`)
      return createTokenCapResponse(tokenCap, origin)
    }

    console.log(`[ai-company-search] User ${user.id} searching (${sokterm.length} tecken)`)

    // Build prompt for Perplexity - optimized for finding org numbers
    const systemPrompt = `Du är expert på att hitta svenska företag med deras organisationsnummer.

UPPGIFT: Sök på allabolag.se, proff.se, företagsfakta.se och hitta företag som matchar användarens beskrivning.

KRITISKT VIKTIGT:
1. För VARJE företag du hittar, SÖK AKTIVT efter dess organisationsnummer på allabolag.se
2. URL-mönster på allabolag.se: allabolag.se/[orgnummer]/[företagsnamn]
3. Organisationsnummer är ALLTID 10 siffror (t.ex. 5560747551)
4. Om du nämner ett företag MÅSTE du söka upp dess org.nr

RETURNERA exakt detta JSON-format (inget annat):
[
  {
    "name": "Företagsnamn AB",
    "orgNumber": "5560123456",
    "description": "Vad företaget gör",
    "city": "Stad",
    "industry": "Bransch"
  }
]

REGLER:
- Returnera upp till ${antalKandidater} företag — vi visar ${antalTraffar} av dem
- Endast AKTIVA företag (ej konkurs/likvidation)
- orgNumber MÅSTE vara exakt 10 siffror
- UTELÄMNA företag vars org.nr du inte kunnat hitta, och ta med ett annat i stället.
  Ett företag utan org.nr går inte att använda i vår tjänst — det är bättre att
  returnera färre företag än att fylla listan med sådana som inte går att spara.
- Sök ALLTID på allabolag.se för att hitta org.nr
- Svara ENDAST med JSON-array`

    const userPrompt = `Sök efter svenska företag: "${sokterm}"

För varje företag du hittar, gå till allabolag.se och hämta organisationsnumret. Hittar du inte numret — hoppa över företaget och ta ett annat i stället.`

    // Modellval (PUB-avvikelse 2, beslut 2026-09-12): Perplexity bara för fria konton.
    const modell = await valjModell(supabase, user.id)

    // Anropa modellen via OpenRouter (sonar för fria konton, basmodell för organisationer)
    const aiResponse = await fetchMedTimeout(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openRouterKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': Deno.env.get('SITE_URL') || 'https://jobin.se',
        'X-Title': 'Jobin Company Search',
      },
      // PII maskeras på hela kroppen innan den lämnar oss (KU2).
      body: JSON.stringify(maskeraAllt({
        model: modell.model,
        ...openRouterRouting(modell),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: modell.webbsokning ? userPrompt : userPrompt + UTAN_SOKNING_TILLAGG },
        ],
        max_tokens: 2000,
        temperature: 0.3,
      })),
    }, TIDSGRANS_AI_MS)

    if (!aiResponse.ok) {
      const errorText = await aiResponse.text()
      console.error('[ai-company-search] OpenRouter error:', aiResponse.status, errorText)
      return createAiErrorResponse(
        AI_GATE_CODES.AI_UPSTREAM_ERROR,
        'AI-tjänsten är inte tillgänglig',
        502,
        origin,
      )
    }

    const aiData = await aiResponse.json()

    // Förbrukningen loggas FÖRE tolkningen: tokens är betalda även om svaret
    // sedan inte går att tolka. Se loggaAiAnvandning i aiGate.ts.
    await loggaAiAnvandning(supabase, {
      userId: user.id,
      funktion: 'company-search',
      model: modell.model,
      tokens: tokensIUsage(aiData),
    })

    const content = aiData.choices?.[0]?.message?.content

    if (!content) {
      return createAiErrorResponse(AI_GATE_CODES.AI_UPSTREAM_ERROR, 'Inget svar från AI', 502, origin)
    }

    console.log('[ai-company-search] AI response received, parsing...')

    // Parse companies from response
    let companies = parseCompaniesFromResponse(content)

    console.log(`[ai-company-search] Parsed ${companies.length} companies, ${companies.filter(c => c.orgNumber).length} with org numbers`)

    // Secondary search for companies missing org numbers
    const companiesWithoutOrgNr = companies.filter(c => !c.orgNumber && c.name)
    // Utan webbsökning kan modellen inte slå upp allabolag.se — hoppa över steget
    // i stället för att låta den gissa ett organisationsnummer.
    if (modell.webbsokning && companiesWithoutOrgNr.length > 0 && companiesWithoutOrgNr.length <= 5) {
      console.log(`[ai-company-search] Searching for org numbers for ${companiesWithoutOrgNr.length} companies...`)

      const orgNrSearchPrompt = `Hitta organisationsnummer för dessa svenska företag. Sök på allabolag.se för varje företag.

Företag att söka:
${companiesWithoutOrgNr.map(c => `- ${c.name}${c.city ? ` (${c.city})` : ''}`).join('\n')}

RETURNERA exakt detta format (endast JSON):
[
  {"name": "Företagsnamn", "orgNumber": "5560123456"}
]

Om du inte hittar org.nr för ett företag, inkludera det inte i svaret.`

      try {
        const orgNrResponse = await fetchMedTimeout(OPENROUTER_API_URL, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openRouterKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': Deno.env.get('SITE_URL') || 'https://jobin.se',
            'X-Title': 'Jobin OrgNr Lookup',
          },
          // PII maskeras på hela kroppen innan den lämnar oss (KU2).
          body: JSON.stringify(maskeraAllt({
            model: modell.model,
            ...openRouterRouting(modell),
            messages: [
              { role: 'user', content: orgNrSearchPrompt },
            ],
            max_tokens: 1000,
            temperature: 0.1,
          })),
        }, TIDSGRANS_AI_MS)

        if (orgNrResponse.ok) {
          const orgNrData = await orgNrResponse.json()
          // Andra modellanropet — loggades aldrig tidigare, så dess tokens
          // räknades inte mot dygnstaket.
          await loggaAiAnvandning(supabase, {
            userId: user.id,
            funktion: 'company-search-orgnr',
            model: modell.model,
            tokens: tokensIUsage(orgNrData),
          })
          const orgNrContent = orgNrData.choices?.[0]?.message?.content

          if (orgNrContent) {
            const antal = fyllIOrgnummer(companies, orgNrContent)
            console.log(`[ai-company-search] Org.nr ifyllda i andra sökningen: ${antal}`)
          }
        }
      } catch (e) {
        console.log('[ai-company-search] Secondary org number search failed:', e)
      }
    }

    // Sortera de användbara först, INNAN vi kapar listan.
    //
    // Vi hämtar numera fler kandidater än vi visar (se `antalKandidater`), men
    // en rak `slice(0, n)` hade kunnat kapa bort just de träffar som HAR
    // organisationsnummer och behålla dem som saknar det. Ett företag utan
    // org.nr går varken att verifiera eller spara, så det hör sist — annars
    // fyller det en plats som en användbar träff kunde haft.
    //
    // `sort` är stabil i ES2019+, så inbördes ordning inom varje grupp är
    // AI:ns egen relevansordning.
    const harOrgnummer = (c: CompanySearchResult) =>
      !!c.orgNumber && /^\d{10}$/.test(c.orgNumber.replace(/[-\s]/g, ''))
    companies.sort((a, b) => Number(harOrgnummer(b)) - Number(harOrgnummer(a)))

    // Verify each company against Bolagsverket (in parallel)
    const verificationPromises = companies.slice(0, antalTraffar).map(async (company) => {
      if (company.orgNumber) {
        const verified = await verifyCompany(company.orgNumber)
        if (verified) {
          // `verified` är Record<string, unknown> — `verified.name || company.name`
          // gav typen `{}` och fällde `deno check` (fanns före 2026-08-19, inte
          // ett nytt fel). Samma beteende som förut: tomt namn faller tillbaka
          // på det AI:n hittade.
          const verifieratNamn = typeof verified.name === 'string' && verified.name.length > 0
            ? verified.name
            : company.name
          return {
            ...company,
            name: verifieratNamn,
            verified: true,
            verifiedData: verified,
          }
        }
      }
      return company
    })

    companies = await Promise.all(verificationPromises)

    // Sort: verified first
    companies.sort((a, b) => {
      if (a.verified && !b.verified) return -1
      if (!a.verified && b.verified) return 1
      return 0
    })

    console.log(`[ai-company-search] Found ${companies.length} companies, ${companies.filter(c => c.verified).length} verified`)

    return createCorsResponse({
      success: true,
      query: sokterm,
      companies,
      totalFound: companies.length,
      verified: companies.filter(c => c.verified).length,
    }, 200, origin)

  } catch (err) {
    console.error('[ai-company-search] Error:', err)
    // Timeout mot OpenRouter = 504, inte 500. Se _shared/felstatus.ts.
    const fel = felstatus(err)
    const kod = fel.status === 504 ? AI_GATE_CODES.AI_UPSTREAM_ERROR : AI_GATE_CODES.INTERNAL_ERROR
    return createAiErrorResponse(kod, fel.error, fel.status, origin)
  }
}))
