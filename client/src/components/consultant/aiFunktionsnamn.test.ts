/**
 * Chefen såg "gor-mindre" och "myndighetsbrev" i AI-loggen (prod 2026-12-28).
 * Listan läses ur koden, så en ny AI-funktion utan namn fäller testet.
 */
import { createRequire } from 'node:module'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FUNKTIONSNAMN } from './aiFunktionsnamn'

const { PROMPTS } = createRequire(import.meta.url)('../../../api/_prompts/index.js') as { PROMPTS: Record<string, unknown> }

function edgeFunktioner(): string[] {
  const rot = resolve(process.cwd(), '../supabase/functions')
  return readdirSync(rot).filter((d) => d.startsWith('ai-')).flatMap((d) => {
    const kod = readFileSync(resolve(rot, d, 'index.ts'), 'utf8')
    return [...kod.matchAll(/funktion: (['`])(.+?)\1,/g)].flatMap(([, , namn]) =>
      namn.includes('${type}')
        ? [...new Set([...kod.matchAll(/case '([a-z-]+)':/g)].map((m) => namn.replace('${type}', m[1])))]
        : [namn])
  })
}

describe('AI-loggens funktionsnamn', () => {
  it('varje funktion i /api/ai har ett läsbart namn', () => {
    const alla = Object.keys(PROMPTS)
    expect(alla.length).toBeGreaterThan(25)
    expect(alla.filter((f) => !FUNKTIONSNAMN[f])).toEqual([])
  })

  it('varje edge-funktion som loggar AI-anrop har ett läsbart namn', () => {
    const alla = edgeFunktioner()
    expect(alla.length).toBeGreaterThan(7)
    expect(alla.filter((f) => !FUNKTIONSNAMN[f])).toEqual([])
  })
})
