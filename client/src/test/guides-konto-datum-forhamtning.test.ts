/**
 * Projektgenomgången 2026-12-27, de publika sidorna:
 *   TT3 — verktygsknappen säger att det krävs ett konto, och "direkt" är struket.
 *   IH3 — datePublished är created_at, och "Senast uppdaterad" syns på guiden.
 *   TT5 — appens startpaket förhämtas, men inte på Save-Data eller 2g.
 *   KU3/KU1/KU5 — B2B- och säkerhetstexterna bär inga utgångna datum och
 *   beskriver den väg koden faktiskt har.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/* eslint-disable @typescript-eslint/no-require-imports */
const mall = require('../../scripts/lib/guide-template.cjs') as {
  renderGuide: (a: unknown, r: unknown[]) => string
  renderTool: (t: unknown, g: unknown[]) => string
}
const VERKTYG = (require('../../content/tools.json') as { verktyg: { slug: string; gastRoute?: string; gastNot?: string }[] }).verktyg
const B2B = require('../../content/b2b.json') as { sidor: Record<string, unknown>[] }
const SAKERHET = require('../../content/sakerhet-och-avtal.json') as Record<string, unknown>
const { startpaket, forhamtningsskript } = require('../../scripts/lib/forhamta.cjs') as {
  startpaket: (html: string) => string[]
  forhamtningsskript: (urls: string[]) => string
}
/* eslint-enable @typescript-eslint/no-require-imports */

const artikel = (over: Record<string, unknown> = {}) => ({
  slug: 'cv-grunder', title: 'Så skriver du ett CV', summary: 'Vad som ska stå i ett CV.',
  content: 'En kort brödtext.', category_key: 'job-search', difficulty: 'medium',
  created_at: '2026-05-15 15:37:04.427581+00', updated_at: '2026-11-30 18:57:42.751946+00', ...over,
})

describe('TT3: kontokravet sägs vid knappen', () => {
  it('guide och verktygssida säger det, och lovar inte "direkt"', () => {
    const medKonto = VERKTYG.find((v) => !v.gastRoute)
    const html = mall.renderTool(medKonto, [])
    expect(html).toContain('Kräver gratis konto.')
    expect(html).not.toContain('kommer igång direkt')
  })

  it('verktyg som går att prova utan konto säger var gränsen går, även på guiden', () => {
    const cv = VERKTYG.find((v) => v.slug === 'cv')!
    expect(cv.gastRoute).toBe('/prova-cv')
    for (const html of [mall.renderGuide(artikel({ related_tools: ['/cv'] }), []), mall.renderTool(cv, [])]) {
      expect(html).toContain(cv.gastNot)
      expect(html).toContain('#/prova-cv')
      expect(html).not.toContain('Kräver gratis konto.')
      expect(html).not.toContain('kommer igång direkt')
    }
  })
})

describe('IH3: datum på guiden', () => {
  const jsonLd = (html: string) =>
    JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)![1])['@graph'][0]

  it('datePublished är created_at, dateModified updated_at, och datumet syns', () => {
    const html = mall.renderGuide(artikel(), [])
    expect(jsonLd(html).datePublished).toBe('2026-05-15')
    expect(jsonLd(html).dateModified).toBe('2026-11-30')
    expect(html).toContain('Senast uppdaterad <time datetime="2026-11-30">30 november 2026</time>')
  })

  it('utan underlag påstås ingenting', () => {
    const html = mall.renderGuide(artikel({ created_at: undefined, updated_at: undefined }), [])
    expect(jsonLd(html).datePublished).toBeUndefined()
    expect(html).not.toContain('Senast uppdaterad')
  })

  it('snapshoten bär created_at för varje artikel', () => {
    const snap = JSON.parse(readFileSync(resolve(__dirname, '../../content/articles.snapshot.json'), 'utf8'))
    expect(snap.articles.filter((a: { created_at?: string }) => !a.created_at)).toHaveLength(0)
  })
})

describe('TT5: förhämtning av startpaketet', () => {
  const index = `<link href="https://fonts.googleapis.com/css2?family=X" rel="stylesheet">
<script type="module" crossorigin src="/assets/index-abc.js"></script>
<link rel="modulepreload" crossorigin href="/assets/vendor-def.js">
<link rel="stylesheet" crossorigin href="/assets/index-ghi.css">`

  function kor(connection: unknown) {
    const skript = forhamtningsskript(startpaket(index)).replace(/<\/?script>/g, '')
    const lankar: { rel?: string; href?: string }[] = []
    const lyssnare: (() => void)[] = []
    const fonster = { addEventListener: (_: string, f: () => void) => lyssnare.push(f), requestIdleCallback: true }
    new Function('navigator', 'window', 'document', 'requestIdleCallback', skript)(
      { connection },
      fonster,
      { createElement: () => ({}), head: { appendChild: (l: { href: string }) => lankar.push(l) } },
      (f: () => void) => f(),
    )
    expect(lankar).toHaveLength(0) // inget före load
    lyssnare.forEach((f) => f())
    return lankar
  }

  it('hämtar bara egna /assets/ efter load', () => {
    const lankar = kor(undefined)
    expect(lankar.map((l) => l.href)).toEqual(['/assets/index-abc.js', '/assets/vendor-def.js', '/assets/index-ghi.css'])
    expect(lankar.every((l) => l.rel === 'prefetch')).toBe(true)
  })

  it.each([{ saveData: true }, { effectiveType: '2g' }, { effectiveType: 'slow-2g' }])('hämtar inget vid %o', (c) => {
    expect(kor(c)).toHaveLength(0)
  })

  it('utan filer skrivs inget skript', () => {
    expect(forhamtningsskript([])).toBe('')
  })
})

describe('KU1, KU3, KU5: B2B- och säkerhetstexterna', () => {
  const b2b = JSON.stringify(B2B.sidor)
  const sida = (slug: string) => JSON.stringify(B2B.sidor.find((s) => s.slug === slug))

  it('kommunsidan: chefen bjuder in kollegan innan hen har ett konto', () => {
    const k = sida('for-arbetsmarknadsenheter')
    expect(k).toContain('Chefen bjuder in varje kollega innan hen har ett konto')
    expect(k).not.toContain('Varje konsulent skapar ett konto')
  })

  it('inga utgångna tidsuppgifter', () => {
    expect(b2b).not.toMatch(/hösten 2026|byggs härnäst|från oktober 2026/)
  })

  it('Rusta och matcha-sidan räknar upp det som finns', () => {
    const r = sida('for-rusta-och-matcha')
    expect(r).toContain('flera handledare')
    expect(r).toContain('Överlämning')
    expect(r).not.toContain('Hör av dig om ni vill diskutera hur det passar')
  })

  it('säkerhetssidan säger vad databasen kräver tvåsteg för, och vad den inte gör', () => {
    const s = JSON.stringify(SAKERHET)
    expect(s).toContain('kräver även databasen den andra verifieringen')
    expect(s).toContain('skyddas i gränssnittet')
    expect(s).not.toContain('Den genomgången är planerad men inte gjord')
  })
})
