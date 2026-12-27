/**
 * KU2 (2026-12-27) — personnummer, e-post och telefon maskeras även i de fem
 * edge-funktionerna, inte bara i /api/ai.
 *
 * Två saker vaktas: att mönstren i `_shared/aiGate.ts` ger samma svar som
 * `stripPii` i `api/ai.js`, och att ingen edge-funktion som anropar en modell
 * skickar en request-kropp förbi `maskeraAllt`.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const require_ = (await import('node:module')).createRequire(import.meta.url)
const { stripPii } = require_('../../api/ai.js') as { stripPii: (t: string) => string }

const FUNKTIONER = resolve(__dirname, '../../../supabase/functions')

type Gate = { maskeraPii: (t: string) => string; maskeraAllt: <T>(v: T) => T }
let gate: Gate

beforeAll(async () => {
  // aiGate.ts läser Deno.env på modulnivå.
  vi.stubGlobal('Deno', { env: { get: () => undefined } })
  // `as string`: annars följer tsc importen in i Deno-koden och fäller typtaket.
  gate = (await import('../../../supabase/functions/_shared/aiGate.ts' as string)) as unknown as Gate
})

const MASKERAS = [
  'Mitt personnummer är 19800101-1234.',
  '800101-1234 och 800161+1234 och 198001011234',
  'Skriv till anna.andersson@example.com',
  'Ring 070-123 45 67 eller 08-12 34 56 78',
  'Kort: 4532 0151 1283 0366',
  'IBAN: SE45 5000 0000 0583 9825 7466',
  'Konto: 12345-123 456 7',
]

const BEHALLS = [
  'Jag tjänar 35 000 kr och vill ha 40 000 - 45 000 kr, alltså 540000 om året.',
  'Jag arbetade 2015–2019 och 2020-2024, examen 2012.',
  'Org.nr 556074-7551 eller 5560747551, postnummer 252 25 Helsingborg.',
  'Arbetsförmedlingen 0771-416 416, Försäkringskassan 0771-524 524.',
  'XX 000 kr/mån, 2024-XX-XX, max 300 tecken, 22 arbetsdagar, 2,5 kr/km.',
  'Referens 1234567812345678',
]

describe('KU2: edge-maskeringen följer api/ai.js', () => {
  it.each(MASKERAS)('maskerar: %s', (text) => {
    expect(gate.maskeraPii(text)).toContain('[BORTTAGET-')
    expect(gate.maskeraPii(text)).toBe(stripPii(text))
  })

  it.each(BEHALLS)('behåller: %s', (text) => {
    expect(gate.maskeraPii(text)).toBe(text)
    expect(stripPii(text)).toBe(text)
  })

  // api/ai.js missar de här (\b före +). Edge-funktionerna ska inte göra det.
  it.each(['Ring +46 70 123 45 67', '+46701234567', 'tel: +46 8 123 456 78', '0046 70 123 45 67'])(
    'maskerar landsnummer: %s',
    (text) => {
      expect(gate.maskeraPii(text)).toContain('[BORTTAGET-TELEFON]')
      expect(gate.maskeraPii(text)).not.toMatch(/\d{3}/)
    },
  )

  it('maskerar rekursivt och rör inte tal eller struktur', () => {
    const kropp = {
      model: 'openai/gpt-oss-120b',
      provider: { order: ['amazon-bedrock/eu-west-1'], allow_fallbacks: false },
      messages: [{ role: 'user', content: 'Jag heter A, pnr 19800101-1234, a@b.se' }],
      max_tokens: 2500,
      temperature: 0.3,
    }
    expect(gate.maskeraAllt(kropp)).toEqual({
      ...kropp,
      messages: [{ role: 'user', content: 'Jag heter A, pnr [BORTTAGET-PERSONNUMMER], [BORTTAGET-EPOST]' }],
    })
  })
})

/** Alla .ts-filer i funktionerna, utom tester. */
function kallfiler(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name)
    if (d.isDirectory()) return kallfiler(p)
    return /\.ts$/.test(d.name) && !/\.test\.ts$/.test(d.name) ? [p] : []
  })
}

const MODELLVARD = /openrouter\.ai|OPENROUTER_API_URL|api\.openai\.com|api\.anthropic\.com|api\.perplexity\.ai|chat\/completions/

const anropare = kallfiler(FUNKTIONER)
  .map((p) => ({
    namn: p.replace(/\\/g, '/').split('/supabase/functions/')[1],
    kod: readFileSync(p, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''),
  }))
  .filter((f) => MODELLVARD.test(f.kod))

describe('KU2: ingen modellanropare går förbi maskeringen', () => {
  it('hittar anroparna (annars mäter grinden ingenting)', () => {
    expect(anropare.length).toBeGreaterThanOrEqual(5)
  })

  it.each(anropare.map((f) => [f.namn, f.kod]))('%s: varje request-kropp maskeras', (_namn, kod) => {
    const meddelanden = ((kod as string).match(/\bmessages\s*[:,]/g) || []).length
    const maskerade = ((kod as string).match(/JSON\.stringify\(maskeraAllt\(\{/g) || []).length
    expect(meddelanden).toBeGreaterThan(0)
    expect(maskerade).toBe(meddelanden)
  })
})
