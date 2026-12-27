/**
 * IH1 (projektgenomgången 2026-12-27): 171 av 399 guider hade inte visats i
 * Google. Varje publicerad guide ska nås från minst tre andra guider.
 * Körs mot den riktiga snapshoten.
 */
import { describe, it, expect } from 'vitest'

/* eslint-disable @typescript-eslint/no-require-imports */
type A = { slug: string; title: string; category_key: string; difficulty: string }
const { getPublishedArticles, arLattlast } = require('../../scripts/lib/guides.cjs') as {
  getPublishedArticles: () => A[]
  arLattlast: (a: A) => boolean
}
const { byggRelaterade, byggAmneslankar, MIN_INLANKAR, TAK_FLER } = require('../../scripts/lib/related.cjs') as {
  byggRelaterade: (a: A[]) => { karta: Map<string, A[]> }
  byggAmneslankar: (a: A[], k: Map<string, A[]>) => Map<string, A[]>
  MIN_INLANKAR: number
  TAK_FLER: number
}
const { renderGuide } = require('../../scripts/lib/guide-template.cjs') as {
  renderGuide: (a: unknown, r: unknown[], b2b: unknown[], s: Set<string>, fler: unknown[]) => string
}
/* eslint-enable @typescript-eslint/no-require-imports */

const publicerade = getPublishedArticles()
const { karta } = byggRelaterade(publicerade)
const fler = byggAmneslankar(publicerade, karta)

const inlankar = (...listor: Map<string, A[]>[]) => {
  const n = new Map(publicerade.map((a) => [a.slug, 0]))
  for (const m of listor) for (const l of m.values()) for (const r of l) n.set(r.slug, n.get(r.slug)! + 1)
  return [...n.values()]
}

describe('byggAmneslankar', () => {
  it('lyfter varje guide till minst tre inlänkar, vilket Läs vidare ensam inte gör', () => {
    expect(MIN_INLANKAR).toBe(3)
    expect(Math.min(...inlankar(karta))).toBeLessThan(3)
    expect(Math.min(...inlankar(karta, fler))).toBeGreaterThanOrEqual(3)
  }, 30000)

  it('dubblerar inget, länkar inte sig själv och håller taket', () => {
    for (const a of publicerade) {
      const alla = [...karta.get(a.slug)!, ...fler.get(a.slug)!].map((r) => r.slug)
      expect(new Set(alla).size).toBe(alla.length)
      expect(alla).not.toContain(a.slug)
      expect(fler.get(a.slug)!.length).toBeLessThanOrEqual(TAK_FLER)
    }
  })

  it('håller sig i ämnet och skickar inte en lättläst läsare till vanlig text', () => {
    for (const a of publicerade) {
      for (const r of fler.get(a.slug)!) {
        expect(r.category_key).toBe(a.category_key)
        if (arLattlast(a)) expect(arLattlast(r)).toBe(true)
      }
    }
  })

  it('är deterministisk', () => {
    const igen = byggAmneslankar(publicerade, karta)
    const form = (m: Map<string, A[]>) => [...m].map(([s, l]) => [s, l.map((r) => r.slug)])
    expect(form(igen)).toEqual(form(fler))
  }, 30000)

  it('syns på guidesidan under egen rubrik', () => {
    const a = publicerade.find((p) => fler.get(p.slug)!.length)!
    const html = renderGuide({ ...a, content: 'Text.' }, [], [], new Set(), fler.get(a.slug)!)
    expect(html).toContain('Fler guider i samma ämne')
    expect(html).toContain(`/guider/${fler.get(a.slug)![0].slug}/`)
  })
})
