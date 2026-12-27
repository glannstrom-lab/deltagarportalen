/**
 * AI Industry Radar Edge Function
 * Market trends and industry insights using Perplexity Sonar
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
import { datumISverige } from '../_shared/datum.ts'

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions'

/** Fritext från klienten. Taken kapar en prompt som försöker bli en instruktion. */
const MAX_YRKESLANGD = 120
const MAX_REGIONLANGD = 80
const MAX_INTRESSELANGD = 60
const MAX_ANTAL_INTRESSEN = 10

interface IndustryRadarRequest {
  userInterests?: string[]
  currentOccupation?: string
  region?: string
}

interface IndustryRadarResult {
  trendingIndustries: {
    name: string
    growthIndicator: 'up' | 'stable' | 'down'
    growthPercent: number
    demandLevel: 'high' | 'medium' | 'low'
    salaryTrend: string
  }[]
  emergingSkills: {
    skill: string
    demandGrowth: string
    industries: string[]
    learningTime: string
  }[]
  marketInsights: {
    title: string
    summary: string
    impact: string
  }[]
  personalizedRecommendations: string[]
  lastUpdated: string
}

function buildIndustryRadarPrompt(params: IndustryRadarRequest): string {
  // Saneras här, där fälten blir en prompt — se motiveringen i
  // `ai-commute-planner`. `userInterests` är en array från klienten, så både
  // antalet poster och varje posts längd måste kapas; utan taket på antalet
  // kan en lång lista ensam fylla hela kontextfönstret.
  const currentOccupation = sanitizeForPrompt(params.currentOccupation, MAX_YRKESLANGD)
  const region = sanitizeForPrompt(params.region, MAX_REGIONLANGD)
  const userInterests = Array.isArray(params.userInterests)
    ? params.userInterests
        .slice(0, MAX_ANTAL_INTRESSEN)
        .map((i) => sanitizeForPrompt(i, MAX_INTRESSELANGD))
        .filter(Boolean)
    : []

  return `Du är en expert på arbetsmarknadstrender i Sverige.

UPPGIFT: Ge aktuella arbetsmarknadsinsikter och trender.

${currentOccupation ? `NUVARANDE YRKE: ${currentOccupation}` : ''}
${userInterests && userInterests.length > 0 ? `INTRESSEN: ${userInterests.join(', ')}` : ''}
${region ? `REGION: ${region}` : 'REGION: Hela Sverige'}

Sök efter aktuell data från SCB, Arbetsförmedlingen, branschtidningar och jobbsajter.

RETURNERA exakt detta JSON-format:
{
  "trendingIndustries": [
    {
      "name": "Branschnamn",
      "growthIndicator": "up" | "stable" | "down",
      "growthPercent": 15,
      "demandLevel": "high" | "medium" | "low",
      "salaryTrend": "Beskrivning av lönetrend"
    }
  ],
  "emergingSkills": [
    {
      "skill": "Kompetensnamn",
      "demandGrowth": "+X% senaste året",
      "industries": ["Bransch 1", "Bransch 2"],
      "learningTime": "X månader"
    }
  ],
  "marketInsights": [
    {
      "title": "Insiktstitel",
      "summary": "Kort sammanfattning",
      "impact": "Hur det påverkar jobbsökare"
    }
  ],
  "personalizedRecommendations": [
    "Personlig rekommendation 1",
    "Personlig rekommendation 2"
  ],
  "lastUpdated": "YYYY-MM-DD"
}

Inkludera minst:
- 5 trendande branscher
- 4 kompetenser på uppgång
- 3 marknadsinsikter
- 3 personliga rekommendationer${userInterests ? ` baserat på användarens intressen` : ''}

Svara ENDAST med giltig JSON.`
}

function parseResponse(content: string): IndustryRadarResult | null {
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]) as IndustryRadarResult
    }
    return null
  } catch (e) {
    console.error('[ai-industry-radar] Parse error:', e)
    return null
  }
}

Deno.serve(medFelrapport('ai-industry-radar', async (req) => {
  const preflightResponse = handleCorsPreflightOrNull(req)
  if (preflightResponse) return preflightResponse

  const origin = req.headers.get('Origin')

  if (req.method !== 'POST') {
    return createCorsResponse({ error: 'Method not allowed' }, 405, origin)
  }

  try {
    const body = await req.json() as IndustryRadarRequest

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

    // AI-BRYTAREN (GDPR art. 21). Skickar yrke, intressen och region till
    // `perplexity/sonar`. Grinden fanns i `_shared/aiGate.ts` sedan
    // 2026-08-19 men var inkopplad i bara tre av de fem Perplexity-
    // funktionerna; den här och `ai-commute-planner` blev kvar till
    // 2026-08-21 (JD1).
    //
    // `supabase` är service-role-klienten, vilket grinden kräver för att nå
    // profilraden. Skicka aldrig in en anon-klient — det är A19-buggen.
    const aiGate = await checkAiEnabled(supabase, user.id)
    if (!aiGate.allowed) {
      console.warn(`[ai-industry-radar] Nekad av AI-grind (${aiGate.reason}) för ${user.id}`)
      return createGateDenialResponse(aiGate.reason ?? 'lookup_failed', origin)
    }

    // DAGLIGT TOKENTAK. Delar budget med `client/api/ai.js` via samma
    // `ai_usage_logs` — funktionen åt den budgeten utan att räknas mot något.
    const tokenCap = await checkDailyTokenCap(supabase, user.id)
    if (!tokenCap.allowed) {
      console.warn(`[ai-industry-radar] Nekad av tokentak (${tokenCap.reason}) för ${user.id}`)
      return createTokenCapResponse(tokenCap, origin)
    }

    // Rate limiting
    const rateCheck = await checkRateLimit(user.id, 'ai-industry-radar')
    if (!rateCheck.allowed) {
      return createRateLimitResponse(rateCheck.retryAfter!, origin)
    }

    console.log(`[ai-industry-radar] User ${user.id} requesting trends`)

    // Build prompt
    const prompt = buildIndustryRadarPrompt(body)

    // Modellval (PUB-avvikelse 2, beslut 2026-09-12): Perplexity bara för fria konton.
    const modell = await valjModell(supabase, user.id)

    // Anropa modellen via OpenRouter (sonar för fria konton, basmodell för organisationer)
    const aiResponse = await fetchMedTimeout(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openRouterKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': Deno.env.get('SITE_URL') || 'https://jobin.se',
        'X-Title': 'Jobin Industry Radar',
      },
      // PII maskeras på hela kroppen innan den lämnar oss (KU2).
      body: JSON.stringify(maskeraAllt({
        model: modell.model,
        ...openRouterRouting(modell),
        messages: [{ role: 'user', content: modell.webbsokning ? prompt : prompt + UTAN_SOKNING_TILLAGG }],
        max_tokens: 2500,
        temperature: 0.3,
      })),
    }, TIDSGRANS_AI_MS)

    if (!aiResponse.ok) {
      const errorText = await aiResponse.text()
      console.error('[ai-industry-radar] OpenRouter error:', aiResponse.status, errorText)
      return createCorsResponse({ error: 'AI-tjänsten är inte tillgänglig' }, 502, origin)
    }

    const aiData = await aiResponse.json()

    // Förbrukningen loggas FÖRE tolkningen: tokens är betalda även om svaret
    // sedan inte går att tolka. Se loggaAiAnvandning i aiGate.ts.
    await loggaAiAnvandning(supabase, {
      userId: user.id,
      funktion: 'industry-radar',
      model: modell.model,
      tokens: tokensIUsage(aiData),
    })

    const content = aiData.choices?.[0]?.message?.content

    if (!content) {
      return createCorsResponse({ error: 'Inget svar från AI' }, 502, origin)
    }

    const result = parseResponse(content)

    if (!result) {
      console.error('[ai-industry-radar] Failed to parse:', content.substring(0, 500))
      return createCorsResponse({ error: 'Kunde inte tolka AI-svaret' }, 500, origin)
    }

    // Ensure lastUpdated is set
    if (!result.lastUpdated) {
      // Svenskt dygn — toISOString gav gårdagens datum 00–02 svensk tid.
      result.lastUpdated = datumISverige()
    }

    console.log(`[ai-industry-radar] Success`)

    return createCorsResponse({
      success: true,
      type: 'industry-radar',
      result,
      citations: aiData.citations || [],
    }, 200, origin)

  } catch (err) {
    console.error('[ai-industry-radar] Error:', err)
    // Timeout mot OpenRouter = 504, inte 500. Se _shared/felstatus.ts.
    const fel = felstatus(err)
    return createCorsResponse({ error: fel.error }, fel.status, origin)
  }
}))
