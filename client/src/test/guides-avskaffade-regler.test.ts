/**
 * Vakt mot begrepp ur regelverk som inte längre gäller (innehållsomgång 10,
 * 2026-09-21). Mönstren bor i `scripts/lib/avskaffat.cjs`, med datum och källa.
 *
 * Fyndet: `a-kassa-sa-fungerar-det` beskrev arbetsvillkoret och en fast
 * grundersättning elva månader efter att systemet upphört, på båda språken.
 *
 * Regeln: ett avskaffat begrepp får bara stå där texten själv säger att det är
 * gammalt. Fäller grinden på en korrekt mening: skriv om meningen så att den
 * säger det, eller smalna av mönstret och lägg till ett test för det.
 *
 * Svenskan läses ur `articles.snapshot.json` (publicerade guider, även
 * checklista och knappar). Engelskan ur `articles-en.snapshot.json` (alla
 * artiklar som har engelska). Båda skrivs av `npm run content:refresh`. Har
 * du bara ändrat engelskan i prod, kör refresh: annars ser grinden den inte.
 *
 * Vad grinden INTE ser: begrepp ingen har lagt in i listan.
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const require = createRequire(import.meta.url)
type Sprak = 'sv' | 'en'
type Artikel = { slug: string } & Record<string, unknown>
const { hittaAvskaffatDetalj, falten, REGLER } = require('../../scripts/lib/avskaffat.cjs') as {
  hittaAvskaffatDetalj: (text: unknown, sprak?: Sprak) => { id: string; vad: string; citat: string }[]
  falten: (a: Artikel, sprak: Sprak) => Record<string, unknown>
  REGLER: Record<Sprak, { id: string }[]>
}

const las = (fil: string) => JSON.parse(readFileSync(resolve(__dirname, '../../content', fil), 'utf8'))

/**
 * Fel som finns i prod 2026-12-28 och väntar på en godkänd skrivning.
 * Format: "slug|fält|regel". Listan får bara krympa: när prod är rättad och
 * snapshoten hämtad fäller testet på raden tills den tas bort.
 */
const KANDA_FEL: string[] = [
  'jobbsokar-ordlista|content_en|allman-visstid',
  'jobbsokar-ordlista|content_en|karensdag-sjuklon',
  'jobbsokar-ordlista|content|allman-visstid',
  'jobbsokar-ordlista|content|karensdag-sjuklon',
  'jobbsokning-funktionsnedsattning|content|saklig-grund',
  'lattsvenska-nar-du-blir-sjuk|content_en|karensdag-sjuklon',
  'lattsvenska-nar-du-blir-sjuk|content|karensdag-sjuklon',
  'resa-bort-som-arbetslos|checklist|kassakort',
  'resa-bort-som-arbetslos|summary_en|kassakort',
  'sommarjobb-och-extrajobb|content_en|allman-visstid',
  'sommarjobb-och-extrajobb|content|allman-visstid',
]

function alla(): string[] {
  const publicerade = new Set((las('publish-list.json') as { published: string[] }).published)
  const sv = (las('articles.snapshot.json').articles as Artikel[]).filter((a) => publicerade.has(a.slug))
  const en = las('articles-en.snapshot.json').articles as Artikel[]
  const fynd = new Set<string>()
  for (const [sprak, lista] of [['sv', sv], ['en', en]] as const) {
    for (const a of lista) {
      for (const [falt, text] of Object.entries(falten(a, sprak))) {
        for (const f of hittaAvskaffatDetalj(text, sprak)) fynd.add(`${a.slug}|${falt}|${f.id}`)
      }
    }
  }
  return [...fynd].sort()
}

const idn = (text: string, sprak: Sprak = 'sv') => hittaAvskaffatDetalj(text, sprak).map((f) => f.id)

describe('guider: avskaffade regler', () => {
  const fynd = alla()

  it('ingen guide beskriver en avskaffad regel som gällande, på något språk', () => {
    expect(fynd.filter((f) => !KANDA_FEL.includes(f))).toEqual([])
  })

  it('listan över kända fel har inga rader som redan är rättade', () => {
    expect(KANDA_FEL.filter((f) => !fynd.includes(f))).toEqual([])
  })

  it('den engelska ögonblicksbilden finns och är inte tom', () => {
    const en = las('articles-en.snapshot.json') as { articles: { content_en?: string }[] }
    expect(en.articles.filter((a) => a.content_en).length).toBeGreaterThan(150)
  })

  // Grinden måste kunna falla. Texterna har stått i prod eller i en leverans.
  it('fäller på svenska formuleringar som stod i prod', () => {
    expect(
      idn('Det finns en grundersättning som hanteras av Alfa-kassan, öppen för alla som uppfyller arbetsvillkoret.')
    ).toEqual(['arbetsvillkor', 'grundbelopp'])
    expect(idn('Då kan du behöva uppfylla ett helt nytt arbetsvillkor innan ersättningen betalas ut.')).toEqual(['arbetsvillkor'])
    expect(idn('Fyll i tidrapporten eller kassakortet för de dagarna.')).toEqual(['kassakort'])
    expect(idn('**Den första sjukdagen får du ingen lön.**\nDet kallas karensdag.')).toEqual(['karensdag-sjuklon'])
    expect(idn('**Allmän visstid**\nEn tidsbegränsad anställning utan särskilt skäl.')).toEqual(['allman-visstid'])
    expect(idn('- Att nekas anställning utan saklig grund')).toEqual(['saklig-grund'])
    expect(idn('**Sjuklön**\nLön du får från arbetsgivaren vid sjukdom (dag 2-14).')).toEqual(['karensdag-sjuklon'])
    expect(idn('Du kan få en extratjänst genom Arbetsförmedlingen.')).toEqual(['avvecklat-stod'])
  })

  it('fäller på engelska motsvarigheter', () => {
    const en = (t: string) => idn(t, 'en')
    expect(en('The basic insurance is open to anyone who meets the work condition for benefit.')).toEqual([
      'arbetsvillkor',
      'grundbelopp',
    ])
    expect(en('How to fill in the time report, and how to keep your benefit.')).toEqual(['kassakort'])
    expect(en('**Allmän visstid (general fixed-term employment)**\nA job with no reason required.')).toEqual(['allman-visstid'])
    expect(en('**On the first sick day, you get no pay.**\nThis is called a karensdag.')).toEqual(['karensdag-sjuklon'])
    expect(en('The county administrative board pays the wage guarantee.')).toEqual(['lonegaranti'])
    expect(en('A dismissal needs just cause.')).toEqual(['saklig-grund'])
  })

  it('läser checklistan, där kassakortet stod kvar oupptäckt', () => {
    const rad = { slug: 'x', checklist: [{ id: '1', text: 'Fyll i kassakortet' }] }
    expect(idn(String(falten(rad, 'sv').checklist))).toEqual(['kassakort'])
  })

  it('släpper igenom text som säger att regeln är gammal, och gällande termer', () => {
    expect(idn('Det äldre begreppet arbetsvillkor finns inte längre.')).toEqual([])
    expect(idn('Någon fast grundersättning som är lika för alla finns inte längre.')).toEqual([])
    expect(idn('Facket kan företräda dig i en tvist om uppsägning eller arbetsvillkor.')).toEqual([])
    expect(idn('Särskild visstid är den form som ersatte allmän visstid i lagen.')).toEqual([])
    expect(idn('Den första sjukdagen är oftast en karensdag i programmet.')).toEqual([])
    expect(idn('The fixed basic benefit (grundersättning) is no longer available.', 'en')).toEqual([])
    expect(idn('**Activity support with basic amount**, for people who are older.', 'en')).toEqual([])
    expect(idn('Fill in your time report at work before Friday.', 'en')).toEqual([])
    expect(idn('See Sick pay, waiting days and VAB.', 'en')).toEqual([])
    expect(idn('### Är allmän visstid och särskild visstid samma sak?')).toEqual([])
    expect(idn('Arbetsförmedlingen gör inga nya anvisningar till extratjänst.')).toEqual([])
  })

  it('varje regel finns på båda språken', () => {
    const sv = REGLER.sv.map((r) => r.id).sort()
    expect(REGLER.en.map((r) => r.id).sort()).toEqual(sv)
  })
})
