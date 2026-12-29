/**
 * Ett arbetsflöde har ingen användar-JWT. Anropar det en edge-funktion med
 * x-cron-secret måste funktionen ha `verify_jwt = false`, annars svarar
 * plattformen 401 innan hemligheten kontrolleras (DV5, natten 2026-12-29).
 * Och en funktion utan plattformens grind måste ha verifyCronSecret i stället.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const rot = resolve(process.cwd(), '..')
const flodesmapp = resolve(rot, '.github/workflows')
const config = readFileSync(resolve(rot, 'supabase/config.toml'), 'utf8')

const anropade = [...new Set(readdirSync(flodesmapp).flatMap((f) => {
  const jobb = readFileSync(resolve(flodesmapp, f), 'utf8').split(/^ {2}(?=\w[\w-]*:\s*$)/m)
  return jobb.filter((j) => j.includes('x-cron-secret')).flatMap((j) => [...j.matchAll(/functions\/v1\/([a-z0-9-]+)/g)].map((m) => m[1]))
}))]

describe('edge-funktioner som arbetsflöden anropar', () => {
  it('hittar anropen', () => {
    expect(anropade.sort()).toEqual(['gallring-sopare', 'send-inactivity-warning'])
  })

  it.each(anropade)('%s släpps förbi plattformens JWT-grind och kräver CRON_SECRET', (namn) => {
    expect(config).toMatch(new RegExp(`\\[functions\\.${namn}\\]\\s+verify_jwt = false`))
    expect(readFileSync(resolve(rot, `supabase/functions/${namn}/index.ts`), 'utf8')).toContain('verifyCronSecret(req)')
  })
})
