import { describe, it, expect } from 'vitest'
import {
  beraknaNetto,
  grundavdragPerAr,
  jobbskatteavdragPerAr,
  KOMMUNALSKATT_RIKSGENOMSNITT,
  SKATTEAR,
  SKATTEVARDEN,
  skattearFor,
  type Skattear,
} from '../skatt'

/**
 * Testerna vaktar det som gick sönder: kalkylatorn räknade nettolön som
 * `brutto * 0.78` oavsett inkomst. Assertionerna nedan ska falla om någon
 * återinför en platt schablon, tar bort den statliga skatten eller glömmer
 * jobbskatteavdraget.
 */
describe('skatt — grundavdrag', () => {
  it('följer trappan: högst i mitten, lägst för höga inkomster', () => {
    const lag = grundavdragPerAr(120_000)
    const mitten = grundavdragPerAr(180_000)
    const hog = grundavdragPerAr(600_000)

    expect(mitten).toBeGreaterThan(lag)
    expect(mitten).toBeGreaterThan(hog)
    // Golvet i trappan (0,293 prisbasbelopp) ligger strax över 17 000 kr.
    expect(hog).toBeGreaterThan(17_000)
    expect(hog).toBeLessThan(17_500)
  })

  it('överstiger aldrig inkomsten', () => {
    expect(grundavdragPerAr(5_000)).toBeLessThanOrEqual(5_000)
  })
})

describe('skatt — jobbskatteavdrag', () => {
  it('växer med inkomsten upp till taket och planar sedan ut', () => {
    const vid20k = jobbskatteavdragPerAr(20_000 * 12, KOMMUNALSKATT_RIKSGENOMSNITT)
    const vid40k = jobbskatteavdragPerAr(40_000 * 12, KOMMUNALSKATT_RIKSGENOMSNITT)
    const vid90k = jobbskatteavdragPerAr(90_000 * 12, KOMMUNALSKATT_RIKSGENOMSNITT)

    expect(vid40k).toBeGreaterThan(vid20k)
    expect(vid90k).toBeCloseTo(vid40k, -2) // taket är nått, avdraget slutar växa
  })

  it('är större i en kommun med högre skattesats', () => {
    const lagSats = jobbskatteavdragPerAr(400_000, 29)
    const hogSats = jobbskatteavdragPerAr(400_000, 35)
    expect(hogSats).toBeGreaterThan(lagSats)
  })
})

describe('skatt — beraknaNetto', () => {
  it('returnerar null för indata som inte går att räkna på', () => {
    expect(beraknaNetto(0)).toBeNull()
    expect(beraknaNetto(-1000)).toBeNull()
    expect(beraknaNetto(Number.NaN)).toBeNull()
  })

  it('är INTE en platt procentsats — effektiv skatt stiger med inkomsten', () => {
    const lag = beraknaNetto(25_000)!
    const mellan = beraknaNetto(45_000)!
    const hog = beraknaNetto(85_000)!

    expect(lag.effektivSkattProcent).toBeLessThan(mellan.effektivSkattProcent)
    expect(mellan.effektivSkattProcent).toBeLessThan(hog.effektivSkattProcent)
    // Den gamla schablonen gav 22,0 % överallt. Ingen av de tre får ligga där.
    expect(lag.effektivSkattProcent).toBeLessThan(21)
    expect(hog.effektivSkattProcent).toBeGreaterThan(30)
  })

  it('tar ut statlig skatt först över brytpunkten', () => {
    expect(beraknaNetto(40_000)!.poster.statligSkatt).toBe(0)
    expect(beraknaNetto(70_000)!.poster.statligSkatt).toBeGreaterThan(0)
  })

  it('ger lägre netto i en kommun med högre skatt', () => {
    const billig = beraknaNetto(35_000, 29)!
    const dyr = beraknaNetto(35_000, 35)!
    expect(dyr.nettoManad).toBeLessThan(billig.nettoManad)
  })

  it('redovisar sina antaganden så gränssnittet kan skriva ut dem', () => {
    const r = beraknaNetto(35_000, 33.5)!
    expect(r.antaganden.ar).toBe(SKATTEAR)
    expect(r.antaganden.kommunalskattProcent).toBe(33.5)
  })

  it('summerar: brutto minus skatt är netto', () => {
    const r = beraknaNetto(52_000)!
    expect(r.nettoManad + r.skattManad).toBe(r.bruttoManad)
  })
})

describe('skatt — årets värden', () => {
  /**
   * Faller den 1 januari det år värdena saknas. Åtgärd: lägg in det nya året
   * i SKATTEVARDEN ur Skatteverkets tekniska beskrivning (SKV 433) och SCB:s
   * kommunalskatt, och stäm av mot månadstabellen nedan.
   */
  it('har värden för innevarande år', () => {
    const iAr = new Date().getFullYear()
    expect(Object.keys(SKATTEVARDEN).map(Number)).toContain(iAr)
    expect(SKATTEAR).toBe(iAr)
  })

  it('väljer år efter datumet — 2027 visas inte i förväg', () => {
    expect(skattearFor(new Date(2026, 11, 31))).toBe(2026)
    expect(skattearFor(new Date(2027, 0, 1))).toBe(2027)
    expect(skattearFor(new Date(2025, 5, 1))).toBe(2026)
    expect(skattearFor(new Date(2031, 5, 1))).toBe(2027)
  })

  it('använder 2027 års skiktgräns och grundavdrag när året är 2027', () => {
    // Skatteverkets räkneexempel 2027 (SKV 433 utgåva 37, avsnitt 6.1).
    expect(grundavdragPerAr(120_000, 2027)).toBe(37_500)
    expect(grundavdragPerAr(324_000, 2027)).toBe(32_100)
    // Och jobbskatteavdraget (avsnitt 7.5.2), tabell 34 → KI 32,84.
    expect(Math.floor(jobbskatteavdragPerAr(90_000, 32.84, 2027))).toBe(12_016)
    expect(Math.floor(jobbskatteavdragPerAr(240_000, 32.84, 2027))).toBe(26_050)
    expect(Math.floor(jobbskatteavdragPerAr(90_000, 32.84, 2026))).toBe(11_976)
    expect(Math.floor(jobbskatteavdragPerAr(240_000, 32.84, 2026))).toBe(26_083)
  })
})

/**
 * Avstämning mot Skatteverkets allmänna månadstabell 34, kolumn 1
 * (2026: allmanna-tabeller-manad.txt, 2027: "Allmänna tabeller - månad.txt").
 * Tabellen räknar med 34 % (32,84 % kommunalskatt + 1,16 % begravnings- och
 * trossamfundsavgift) och tar med public service-avgiften och
 * skattereduktionen för förvärvsinkomst, som modellen inte räknar. Testet
 * lägger till de tre posterna och kräver sedan krontalet inom 2 kr.
 */
const TABELL_34: Record<Skattear, { inkomstbasbelopp: number; rader: Array<[number, number]> }> = {
  2026: {
    inkomstbasbelopp: 83_400,
    rader: [[20_000, 3491], [25_000, 4760], [30_000, 6054], [35_000, 7347], [45_000, 10352], [55_000, 13752], [80_000, 27246]],
  },
  2027: {
    inkomstbasbelopp: 86_600,
    rader: [[20_000, 3484], [25_000, 4752], [30_000, 6046], [35_000, 7340], [45_000, 10323], [55_000, 13723], [80_000, 26926]],
  },
}

describe('skatt — mot Skatteverkets månadstabell 34', () => {
  for (const ar of [2026, 2027] as const) {
    it(`stämmer för sju löner ${ar}`, () => {
      const { inkomstbasbelopp, rader } = TABELL_34[ar]
      for (const [brutto, tabellskatt] of rader) {
        const r = beraknaNetto(brutto, 32.84, ar)!
        const bfi = brutto * 12 - grundavdragPerAr(brutto * 12, ar)
        const begravning = bfi * 0.0116
        const publicService = Math.floor(Math.min(bfi, 1.42 * inkomstbasbelopp) * 0.01)
        const forvarv = Math.floor(Math.min(1500, Math.max(0, bfi - 40_000) * 0.0075))
        const jamforbar = r.skattManad + (begravning + publicService - forvarv) / 12
        expect(Math.abs(jamforbar - tabellskatt), `${brutto} kr ${ar}: ${jamforbar} mot ${tabellskatt}`).toBeLessThanOrEqual(2)
      }
    })
  }
})
