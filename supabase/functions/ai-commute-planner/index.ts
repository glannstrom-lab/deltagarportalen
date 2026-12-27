/**
 * AI Commute Planner Edge Function
 * Commute analysis and cost estimation using Perplexity Sonar
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.38.4'
import { handleCorsPreflightOrNull, createCorsResponse } from '../_shared/cors.ts'
import { checkRateLimit, createRateLimitResponse } from '../_shared/rateLimit.ts'
import {
  checkAiEnabled,
  valjModell, openRouterRouting,
  UTAN_SOKNING_TILLAGG,
  createGateDenialResponse,
  checkDailyTokenCap,
  createTokenCapResponse,
  sanitizeForPrompt,
  maskeraAllt,
  loggaAiAnvandning,
  tokensIUsage,
} from '../_shared/aiGate.ts'
import { medFelrapport } from '../_shared/sentry.ts'
import { fetchMedTimeout, TIDSGRANS_AI_MS } from '../_shared/fetchMedTimeout.ts'
import { felstatus } from '../_shared/felstatus.ts'

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions'

/** Adresser är korta. Taket finns för att kapa en prompt som försöker bli en instruktion. */
const MAX_ADRESSLANGD = 200

interface CommutePlannerRequest {
  homeAddress: string
  workAddress: string
  preferredMode?: 'public' | 'car' | 'bike' | 'any'
}

interface CommutePlannerResult {
  publicTransit: {
    duration: string
    transfers: number
    lines: string[]
    monthlyCost: string
  } | null
  car: {
    duration: string
    distance: string
    monthlyCost: string
    parkingInfo: string
  } | null
  bike: {
    duration: string
    distance: string
    feasibility: string
  } | null
  recommendation: string
  remoteWorkSuggestion: string
  alternativeJobs?: {
    suggestion: string
  }
}

function buildCommutePlannerPrompt(params: CommutePlannerRequest): string {
  // Saneras här, inte hos anroparen: den här funktionen är det enda stället
  // adresserna blir en prompt, och en sanering som ligger utanför går att
  // glömma vid nästa anropsställe. `sanitizeForPrompt` kapar längd och gör
  // radbrytningar till mellanslag, så en adress inte kan bryta ut ur sitt
  // stycke och se ut som en ny instruktion.
  const homeAddress = sanitizeForPrompt(params.homeAddress, MAX_ADRESSLANGD)
  const workAddress = sanitizeForPrompt(params.workAddress, MAX_ADRESSLANGD)

  return `Du är en expert på pendling och transport i Sverige.

UPPGIFT: Analysera pendlingsalternativ mellan två adresser.

HEMADRESS: ${homeAddress}
ARBETSPLATSADRESS: ${workAddress}

Sök efter restider och kostnader via Google Maps, SL, Västtrafik, Skånetrafiken eller annan relevant kollektivtrafik beroende på region.

RETURNERA exakt detta JSON-format:
{
  "publicTransit": {
    "duration": "XX min (enkel väg)",
    "transfers": 0-5,
    "lines": ["Linje 1", "Linje 2"],
    "monthlyCost": "X XXX kr"
  },
  "car": {
    "duration": "XX min (utan trafik)",
    "distance": "XX km (enkel väg)",
    "monthlyCost": "X XXX kr (bensin + slitage)",
    "parkingInfo": "Information om parkering"
  },
  "bike": {
    "duration": "XX min",
    "distance": "XX km",
    "feasibility": "Bedömning av hur genomförbart det är"
  },
  "recommendation": "Sammanfattad rekommendation om bästa alternativet",
  "remoteWorkSuggestion": "Tips om distansarbete kan vara aktuellt baserat på pendlingstiden",
  "alternativeJobs": {
    "suggestion": "Om pendlingen är lång, förslag på att söka jobb närmare hemmet"
  }
}

Om något alternativ inte är rimligt (t.ex. cykel för 50+ km), sätt det fältet till null.

Uppskatta månadskostnader baserat på:
- Kollektivtrafik: Regionalt månadskort
- Bil: 2,5 kr/km för bensin + slitage, baserat på 22 arbetsdagar/månad

Svara ENDAST med giltig JSON.`
}

function parseResponse(content: string): CommutePlannerResult | null {
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]) as CommutePlannerResult
    }
    return null
  } catch (e) {
    console.error('[ai-commute-planner] Parse error:', e)
    return null
  }
}

Deno.serve(medFelrapport('ai-commute-planner', async (req) => {
  const preflightResponse = handleCorsPreflightOrNull(req)
  if (preflightResponse) return preflightResponse

  const origin = req.headers.get('Origin')

  if (req.method !== 'POST') {
    return createCorsResponse({ error: 'Method not allowed' }, 405, origin)
  }

  try {
    const body = await req.json() as CommutePlannerRequest
    const { homeAddress, workAddress } = body

    if (!homeAddress || !workAddress) {
      return createCorsResponse({ error: 'Båda adresser krävs' }, 400, origin)
    }

    // Auth check
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return createCorsResponse({ error: 'Unauthorized' }, 401, origin)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const openRouterKey = Deno.env.get('OPENROUTER_API_KEY')

    if (!supabaseUrl || !serviceRoleKey || !openRouterKey) {
      return createCorsResponse({ error: 'Server configuration error' }, 500, origin)
    }

    // Verify user
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false }
    })

    const token = authHeader.replace('Bearer ', '')
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)

    if (authError || !user) {
      return createCorsResponse({ error: 'Invalid token' }, 401, origin)
    }

    // AI-BRYTAREN (GDPR art. 21). Den här funktionen skickar användarens
    // HEMADRESS till `perplexity/sonar` — den känsligaste indatan av de fem
    // Perplexity-funktionerna. Grinden fanns i `_shared/aiGate.ts` sedan
    // 2026-08-19 och kopplades in i tre av fem; den här och
    // `ai-industry-radar` blev kvar till 2026-08-21 (JD1). Utan den fick ett
    // konto med `ai_enabled = false` ändå sin bostadsadress vidarebefordrad.
    //
    // `supabase` är service-role-klienten, vilket grinden kräver för att nå
    // profilraden. Skicka aldrig in en anon-klient — det är A19-buggen.
    const aiGate = await checkAiEnabled(supabase, user.id)
    if (!aiGate.allowed) {
      console.warn(`[ai-commute-planner] Nekad av AI-grind (${aiGate.reason}) för ${user.id}`)
      return createGateDenialResponse(aiGate.reason ?? 'lookup_failed', origin)
    }

    // DAGLIGT TOKENTAK. Delar budget med `client/api/ai.js` via samma
    // `ai_usage_logs` — funktionen åt den budgeten utan att räknas mot något.
    const tokenCap = await checkDailyTokenCap(supabase, user.id)
    if (!tokenCap.allowed) {
      console.warn(`[ai-commute-planner] Nekad av tokentak (${tokenCap.reason}) för ${user.id}`)
      return createTokenCapResponse(tokenCap, origin)
    }

    // Rate limiting
    const rateCheck = await checkRateLimit(user.id, 'ai-commute-planner')
    if (!rateCheck.allowed) {
      return createRateLimitResponse(rateCheck.retryAfter!, origin)
    }

    console.log(`[ai-commute-planner] User ${user.id} planning commute`)

    // Build prompt
    const prompt = buildCommutePlannerPrompt(body)

    // Modellval (PUB-avvikelse 2, beslut 2026-09-12): Perplexity bara för fria konton.
    const modell = await valjModell(supabase, user.id)

    // Anropa modellen via OpenRouter (sonar för fria konton, basmodell för organisationer)
    const aiResponse = await fetchMedTimeout(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openRouterKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': Deno.env.get('SITE_URL') || 'https://jobin.se',
        'X-Title': 'Jobin Commute Planner',
      },
      // PII maskeras på hela kroppen innan den lämnar oss (KU2).
      body: JSON.stringify(maskeraAllt({
        model: modell.model,
        ...openRouterRouting(modell),
        messages: [{ role: 'user', content: modell.webbsokning ? prompt : prompt + UTAN_SOKNING_TILLAGG }],
        max_tokens: 1500,
        temperature: 0.3,
      })),
    }, TIDSGRANS_AI_MS)

    if (!aiResponse.ok) {
      const errorText = await aiResponse.text()
      console.error('[ai-commute-planner] OpenRouter error:', aiResponse.status, errorText)
      return createCorsResponse({ error: 'AI-tjänsten är inte tillgänglig' }, 502, origin)
    }

    const aiData = await aiResponse.json()

    // Förbrukningen loggas FÖRE tolkningen: tokens är betalda även om svaret
    // sedan inte går att tolka. Se loggaAiAnvandning i aiGate.ts.
    await loggaAiAnvandning(supabase, {
      userId: user.id,
      funktion: 'commute-planner',
      model: modell.model,
      tokens: tokensIUsage(aiData),
    })

    const content = aiData.choices?.[0]?.message?.content

    if (!content) {
      return createCorsResponse({ error: 'Inget svar från AI' }, 502, origin)
    }

    const result = parseResponse(content)

    if (!result) {
      // Bara längden: svaret återger hem- och arbetsadressen, och loggen är ingen plats för dem.
      console.error(`[ai-commute-planner] Failed to parse AI response (${content.length} tecken)`)
      return createCorsResponse({ error: 'Kunde inte tolka AI-svaret' }, 500, origin)
    }

    console.log(`[ai-commute-planner] Success`)

    return createCorsResponse({
      success: true,
      type: 'commute-planner',
      result,
      citations: aiData.citations || [],
    }, 200, origin)

  } catch (err) {
    console.error('[ai-commute-planner] Error:', err)
    // Timeout mot OpenRouter = 504, inte 500. Se _shared/felstatus.ts.
    const fel = felstatus(err)
    return createCorsResponse({ error: fel.error }, fel.status, origin)
  }
}))
