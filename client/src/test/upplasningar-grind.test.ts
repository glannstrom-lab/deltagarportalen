/**
 * Grind för förinspelade uppläsningar (AIX30).
 *
 * Fäller när källtexten ändrats sedan inspelningen, när en ljudfil saknas och
 * när en fil är orimligt kort eller lång för sin text. Rödnar den: spela in
 * klippet på nytt (data/upplasningar.ts), eller ta bort posten och filen så att
 * webbläsarens röst används.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import sv from '@/i18n/locales/sv.json'
import { UPPLASNINGAR, kallhash } from '@/data/upplasningar'
import { textUrMarkdown } from '@/components/knowledge-base/articleMarkdown'
import { krisstodText, ovningsText } from '@/pages/wellness/krisstodText'

const KLIENT = resolve(__dirname, '../..')
const snapshot = JSON.parse(readFileSync(resolve(KLIENT, 'content/articles.snapshot.json'), 'utf8')) as {
  articles: { slug: string; content: string }[]
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { kallhash: byggHash } = require('../../scripts/lib/upplasning.cjs') as {
  kallhash: (s: string) => string
}

const t = (nyckel: string) =>
  nyckel.split('.').reduce<unknown>((o, d) => (o as Record<string, unknown>)[d], sv) as string

/** Källtexten för hashen, och texten som lästes in. */
function underlag(nyckel: string): { kalla: string; upplast: string } | null {
  if (nyckel === 'krisstod') return { kalla: krisstodText(t), upplast: krisstodText(t) }
  if (nyckel === 'krisstod-ovningar') return { kalla: ovningsText(t), upplast: ovningsText(t) }
  const artikel = snapshot.articles.find((a) => a.slug === nyckel)
  return artikel ? { kalla: artikel.content, upplast: textUrMarkdown(artikel.content) } : null
}

/** Filerna är mp3 i 48 kbit/s mono: 6000 byte är en sekund. */
const BYTE_PER_SEKUND = 6000

describe('förinspelade uppläsningar', () => {
  const poster = Object.entries(UPPLASNINGAR)

  it('har krisstödet och tjugotre lättlästa guider', () => {
    expect(poster.length).toBe(25)
    expect(poster.filter(([n]) => n.startsWith('lattsvenska-')).length).toBe(23)
  })

  it.each(poster)('%s: texten är oförändrad sedan inspelningen', (nyckel, klipp) => {
    const u = underlag(nyckel)
    expect(u, `${nyckel} saknar källtext`).not.toBeNull()
    expect(klipp.hash).toBe(kallhash(u!.kalla))
  })

  it.each(poster)('%s: filen finns och är lagom lång för sin text', (nyckel, klipp) => {
    const fil = resolve(KLIENT, 'public' + klipp.fil)
    expect(existsSync(fil), `${klipp.fil} saknas`).toBe(true)
    const sekunder = statSync(fil).size / BYTE_PER_SEKUND
    expect(Math.abs(sekunder - klipp.langd)).toBeLessThan(2)
    // Uppmätt 11,9–13,7 tecken i sekunden. Utanför spannet är något avhugget eller dubbelt.
    const takt = underlag(nyckel)!.upplast.length / sekunder
    expect(takt).toBeGreaterThan(9)
    expect(takt).toBeLessThan(18)
  })

  it('har inga ljudfiler som ingen post pekar på, och håller sig under 25 MB', () => {
    const filer = readdirSync(resolve(KLIENT, 'public/upplasning'))
    expect(filer.map((f) => `/upplasning/${f}`).sort()).toEqual(poster.map(([, k]) => k.fil).sort())
    const byte = filer.reduce((s, f) => s + statSync(resolve(KLIENT, 'public/upplasning', f)).size, 0)
    expect(byte).toBeLessThan(25 * 1024 * 1024)
  })

  it('räknar samma hash i appen och i bygget', () => {
    for (const a of snapshot.articles.slice(0, 40)) expect(byggHash(a.content)).toBe(kallhash(a.content))
    expect(byggHash('a\r\nb ')).toBe(kallhash('a\nb'))
  })
})
