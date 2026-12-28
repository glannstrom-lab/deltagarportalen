/**
 * Vakter för Intresseguiden efter genomgången 2026-08-21.
 *
 * Poängmodellen testas mot riktiga anrop — den producerar de tal användaren
 * får se, och den var helt otestad. Resten är källkodsvakter, eftersom felen
 * sitter i ETIKETTER, i en skala och i frånvaron av ett tredje tillstånd; ett
 * renderingstest mot tomma mockar hade gått grönt genom hela historien.
 *
 * Vakterna läser KOMMENTARSFRI källkod. Varje rättelse är dokumenterad i en
 * docstring som nämner felet den tog bort, så en naiv `not.toContain` matchar
 * sin egen förklaring — det fällde tio av tolv vakter i Karriär-sviten samma
 * dag.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  allQuestions,
  calculateUserProfile,
  calculateJobMatches,
  arProfilenKomplett,
  obesvaradeFragor,
  occupations,
} from '@/services/interestGuideData'

const ROT = join(__dirname, '..', '..', '..')
const kod = (rel: string) =>
  readFileSync(join(ROT, rel), 'utf-8')
    // Radkommentarer FÖRST: en rad som "// … /dashboard/*, som App.tsx"
    // innehåller ett `/*` som aldrig stängs, och blockregexen nedan skulle
    // då sluka allt fram till nästa `*/` längre ner i filen. I Help.tsx
    // försvann 1 286 tecken inklusive hela fokusgrenen, och vakten läste en
    // fil som såg ren ut.
    .replace(/(?<!:)\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')

const alla = (v: number) => Object.fromEntries(allQuestions.map(q => [q.id, v]))

describe('Poängmodellen — skalorna', () => {
  it('ger ett mittensvar värdet 3 på ICF, inte 2,5', () => {
    /*
      `normalizedValue * 5` gav 2,5 för ett mittensvar, och ICFSection
      klassade < 3 som "Utmanande – anpassningar rekommenderas" i rött.
      Tre verkliga användare har 2.5 lagrat i prod.
    */
    const p = calculateUserProfile(alla(3))
    for (const v of Object.values(p.icf)) expect(v).toBe(3)
  })

  it('håller RIASEC inom 1–5, samma skala som yrkena är kodade i', () => {
    for (const svar of [1, 3, 5]) {
      const p = calculateUserProfile(alla(svar))
      for (const v of Object.values(p.riasec)) {
        expect(v).toBeGreaterThanOrEqual(1)
        expect(v).toBeLessThanOrEqual(5)
      }
    }
    // Lägsta svar gav tidigare 0, medan inget yrke har lägre än 1 — och
    // calculateRiasecMatch antar maxDiff = 6 × 4. Delpoängen kunde bli negativ.
    expect(calculateUserProfile(alla(1)).riasec.R).toBe(1)
  })

  it('räknar BÅDA energifrågorna, inte bara den sista', () => {
    /*
      `icf[category] = ...` var en tilldelning. icf_en_fys ("ork att vara
      fysiskt aktiv") och icf_en_men delar kategori, så orkfrågan påverkade
      ingenting — och det är just icf.energi som styr varningarna för fysiskt
      krävande yrken.
    */
    const svar = { ...alla(3), icf_en_fys: 1, icf_en_men: 5 }
    expect(calculateUserProfile(svar).icf.energi).toBe(3)

    const bara = { ...alla(3), icf_en_fys: 1, icf_en_men: 1 }
    expect(calculateUserProfile(bara).icf.energi).toBe(1)
  })
})

describe('Poängmodellen — täckning', () => {
  it('redovisar hur många svar varje dimension vilar på', () => {
    const p = calculateUserProfile({})
    expect(p.coverage.answered).toBe(0)
    expect(p.coverage.total).toBe(allQuestions.length)
    for (const v of Object.values(p.coverage.icf)) expect(v).toBe(0)

    const full = calculateUserProfile(alla(4))
    expect(full.coverage.answered).toBe(allQuestions.length)
    expect(full.coverage.bigFive.openness).toBeGreaterThan(0)
  })

  it('vet när profilen är komplett och vilka frågor som saknas', () => {
    expect(arProfilenKomplett(alla(3))).toBe(true)
    expect(arProfilenKomplett({})).toBe(false)
    const utan = { ...alla(3) }
    delete (utan as Record<string, number>)[allQuestions[0].id]
    expect(arProfilenKomplett(utan)).toBe(false)
    expect(obesvaradeFragor(utan).map(q => q.id)).toEqual([allQuestions[0].id])
  })
})

describe('Matchningen', () => {
  it('sorterar inte in lågsvararen i fysiskt arbete', () => {
    /*
      Med ICF i poängen fick den som svarade 1 på allt topplistan
      lastbilschaufför, skogsarbetare, trädgårdsmästare, lagerarbetare,
      städare — låga ICF-svar straffade allt kognitivt hårdast, så kvar blev
      just det personen angett att hen inte orkar. ICF ger nu anpassningar,
      inte poängavdrag.
    */
    const lag = calculateJobMatches(calculateUserProfile(alla(1)))
    const hog = calculateJobMatches(calculateUserProfile(alla(5)))
    const topp5 = (m: typeof lag) => m.slice(0, 5).map(x => x.occupation.id)
    expect(topp5(lag)).not.toEqual(topp5(hog))

    // Två profiler som svarar olika ska inte få identisk rangordning …
    expect(lag[0].occupation.id).not.toBe(hog[0].occupation.id)
  })

  it('ger inte samma poäng oavsett svar', () => {
    const neutral = calculateJobMatches(calculateUserProfile(alla(3)))
    const lag = calculateJobMatches(calculateUserProfile(alla(1)))
    const median = (m: typeof lag) =>
      [...m].map(x => x.matchPercentage).sort((a, b) => a - b)[Math.floor(m.length / 2)]
    // Golven gjorde att allt landade 68–80 oavsett. Skillnaden ska vara stor.
    expect(median(neutral) - median(lag)).toBeGreaterThan(25)
  })

  it('låter ingen delpoäng ha ett golv som inte kan nås underifrån', () => {
    /*
      Beteendebaserad, inte strängbaserad. En första version letade efter den
      gamla raden `matchScore = 0.5 + (userInterest * 0.5)` — och överlevde
      mutationsprovet där golvet återinfördes med ett annat tal. Golv syns i
      FÖRDELNINGEN: de lyfter botten. Mätt 2026-08-21 med
      scripts/mat-matchningsfordelning.mjs ligger en helt ointresserad profil
      på min 21 / median 29; ett 0,2-golv i intressetrappan lyfter medianen
      till ~36.
    */
    const tal = calculateJobMatches(calculateUserProfile(alla(1)))
      .map(m => m.matchPercentage)
      .sort((a, b) => a - b)
    expect(tal[0]).toBeLessThan(28)
    expect(tal[Math.floor(tal.length / 2)]).toBeLessThan(33)
    // Ingen enda träff får nå "lämplig" när användaren inte vill något alls.
    expect(tal.filter(x => x >= 65)).toHaveLength(0)
  })

  it('räknar inte in ICF i poängen', () => {
    const kalla = kod('services/interestGuideData.ts')
    expect(kalla).not.toMatch(/totalScore \+= icfResult\.score/)
  })
})

describe('Testet — sparning och dataförlust', () => {
  const t = kod('pages/interest-guide/TestTab.tsx')

  it('visar "Sparat" bara när det faktiskt sparats', () => {
    // handleStorageError är void-typad och kastar aldrig, så catch var
    // oåtkomlig för databasfel och bocken visades alltid.
    expect(t).toContain('const ok = await interestGuideApi.saveProgress')
    expect(t).toContain('showSaveIndicator && !saveFailed')
  })

  it('blockerar autospar efter ett läsfel', () => {
    expect(t).toContain('setLoadError(true)')
    expect(t).toMatch(/isLoading \|\| loadError\) return/)
  })

  it('kräver alla svar innan testet får markeras klart', () => {
    expect(t).toContain('obesvaradeFragor(answers)')
  })

  it('skickar inte ett defaultvärde till reglaget', () => {
    expect(t).not.toContain('|| 50')
  })

  it('grindar hälsodatan på SKRIVNINGEN, inte bara på renderingen', () => {
    // Skrivningen bor sedan TT3 i sparaResultat.ts, delad med gästsvaren.
    expect(t).toContain('profile?.health_consent_at')
    expect(t).toContain('sparaIntresseResultat(')
    const skrivning = kod('pages/interest-guide/sparaResultat.ts')
    expect(skrivning).toContain('harHalsosamtycke')
    expect(skrivning).toContain('ICF_FRAGE_IDN')
  })
})

describe('Påståenden om användaren', () => {
  it('lovar ingen ICF-bedömning eller Big Five-analys på introskärmen', () => {
    // Texten flyttade till locale-filerna 2026-09-22 (engelskt läge var svenskt).
    // Reservationen ska stå på båda språken och skärmen ska använda den.
    const i = kod('components/interest-guide/IntroScreen.tsx')
    expect(i).not.toMatch(/ICF-bedömning|Big Five-analys/)
    expect(i).toContain("t('interestGuide.intro.whatItIsStrong')")
    const sv = kod('i18n/locales/sv.json')
    const en = kod('i18n/locales/en.json')
    expect(sv).toContain('ingen psykologisk testning')
    expect(en).toContain('not a psychological test')
    expect(sv).not.toMatch(/ICF-bedömning av dina|Big Five-analys av din/)
  })

  it('anger yrkesantalet ur datan, inte som "80+"', () => {
    const i = kod('components/interest-guide/IntroScreen.tsx')
    expect(i).not.toContain('80+')
    expect(occupations.length).toBeGreaterThan(100)
  })

  it('stämplar inte ett mittensvar som "Utmanande"', () => {
    const s = kod('components/interest-guide/ICFSection.tsx')
    expect(s).not.toMatch(/Utmanande|Stark förutsättning/)
    expect(s).not.toMatch(/bg-red-500|text-red-700/)
  })

  it('påstår inte vem användaren är utifrån två svar per drag', () => {
    const r = kod('components/interest-guide/ResultsView.tsx')
    expect(r).not.toContain('Din personlighet är mer återhållsam')
    expect(r).not.toContain('Dina främsta personlighetsdrag är att du är')
  })

  it('visar plats i listan, inte en matchningsprocent', () => {
    const o = kod('pages/interest-guide/OccupationsTab.tsx')
    expect(o).toContain('matchningsplats(')
    expect(o).not.toMatch(/\{match\.matchPercentage\}%/)
    expect(o).not.toContain('matchPercentage / 10')
  })
})

describe('Yrkeslistan', () => {
  it('har inga dubbletter, varken på id eller namn', () => {
    // Rådatan hade sju id-dubbletter och fem namndubbletter, tre av dem samma
    // ord med och utan svenska tecken (cnc_operatör / cnc_operator).
    const idn = occupations.map(o => o.id)
    const namn = occupations.map(o => o.name.toLowerCase())
    expect(new Set(idn).size).toBe(idn.length)
    expect(new Set(namn).size).toBe(namn.length)
  })

  it('täcker Arbetsförmedlingens största yrkesgrupper', () => {
    /*
      Listan saknade sju av AF:s trettio största grupper 2026-08-21, och alla
      sju var yrken utan högskolekrav — alltså den del av arbetsmarknaden
      portalens målgrupp söker sig till.
    */
    for (const namn of [
      'Köks- och restaurangbiträde', 'Kundtjänstmedarbetare', 'Boendestödjare',
      'Behandlingsassistent', 'Maskinoperatör inom industri', 'Montör inom industri',
      'Underhållsmekaniker', 'Truckförare',
    ]) {
      expect(occupations.some(o => o.name === namn)).toBe(true)
    }
  })

  it('lämnar inget av AF:s yrkesområden utan yrken', () => {
    /*
      Täckningen mättes per område mot AF:s egen indelning (stats=
      occupation-field, 2026-08-21). "Sanering och renhållning" hade
      **1 414 annonser och noll yrken** i listan; "Bygg och anläggning"
      2 161 annonser och i praktiken bara snickare.
    */
    const omraden: Record<string, string[]> = {
      'Sanering och renhållning': ['saner', 'återvinning', 'renhållning', 'fönsterputs'],
      'Bygg och anläggning': ['murare', 'betong', 'anläggnings', 'maskinförare', 'golvläggare', 'ställning', 'plåtslagare'],
      'Kropps- och skönhetsvård': ['hudterapeut', 'fotterapeut', 'barberare'],
      'Vårdadministration': ['medicinsk sekreterare', 'tandsköterska', 'apotekstekniker'],
    }
    for (const [omrade, ord] of Object.entries(omraden)) {
      const traffar = occupations.filter(o => ord.some(k => o.name.toLowerCase().includes(k)))
      expect(traffar.length, `${omrade} saknar yrken`).toBeGreaterThanOrEqual(3)
    }
  })

  it('har fler yrken utan högskolekrav än med', () => {
    const utan = occupations.filter(o => !o.requiresUniversity).length
    expect(utan).toBeGreaterThan(occupations.length - utan)
  })
})

describe('Förklaringen av matchningen', () => {
  const profil = calculateUserProfile(alla(4))
  const traffar = calculateJobMatches(profil)

  it('finns på varje träff och namnger de fyra delpoängen med sin vikt', () => {
    for (const t of traffar.slice(0, 5)) {
      expect(t.forklaring.delar).toHaveLength(4)
      expect(t.forklaring.delar.reduce((s, d) => s + d.andel, 0)).toBe(100)
      expect(t.forklaring.sammanfattning.length).toBeGreaterThan(20)
    }
  })

  it('nämner bara sådant som faktiskt påverkade ordningen', () => {
    /*
      En profil som svarar högt på ALLT ska inte få "du svarade lågt om…" —
      förklaringen får inte hitta på ett skäl som låter bra.
    */
    for (const t of traffar.slice(0, 10)) {
      expect(t.forklaring.drogNer).toHaveLength(0)
    }
  })

  it('säger inte att ett yrke sist i listan varken sticker ut eller sorteras bort', () => {
    // Den neutrala texten skrevs tidigare ut även på sista yrket.
    const sist = traffar[traffar.length - 1]
    if (sist.forklaring.drogUpp.length === 0 && sist.forklaring.drogNer.length === 0) {
      expect(sist.forklaring.sammanfattning).not.toMatch(/varken sticker ut/)
    }
  })

  it('upprepar inte samma sak med två olika ord', () => {
    /*
      Första versionen skrev "du svarade positivt om att arbeta med människor
      och att hjälpa och arbeta med människor" — RIASEC-etiketten och
      intresseetiketten beskrev samma sak med olika formulering.

      En exakt dubblettkontroll räcker INTE: `sortera()` dedupar redan på
      exakt sträng, så identiska fraser når aldrig utdatan. Det var
      NÄRA-dubbletter som var felet. Vakten prövar därför att ingen fras är en
      delsträng av en annan — det fångar precis den formen. (En första version
      letade bara efter ordet "människor" och överlevde mutationsprovet.)
    */
    for (const t of traffar.slice(0, 20)) {
      const fraser = [...t.forklaring.drogUpp, ...t.forklaring.drogNer]
      expect(new Set(fraser).size).toBe(fraser.length)
      for (const a of fraser) {
        for (const b of fraser) {
          if (a === b) continue
          expect(a.includes(b)).toBe(false)
        }
      }
    }
  })

  it('renderas för användaren, inte bara i datalagret', () => {
    const o = kod('pages/interest-guide/OccupationsTab.tsx')
    expect(o).toContain('match.forklaring.sammanfattning')
    expect(o).toContain('match.forklaring.delar.map')
    // Och den ska säga vad kodningen bygger på.
    expect(o).toMatch(/redaktionella bedömning|SSYK|O\*NET/)
  })
})

describe('Karriärpanelen', () => {
  const k = kod('components/interest-guide/CareerRecommendationsPanel.tsx')

  it('visar inga påhittade löner (scbSalaryApi är tjugo handskrivna rader, inte SCB-data)', () => {
    // Panelen visade "Löneläge 2026" med median och percentiler ur
    // SALARY_DATA_2026 — utan märkning, och SCB nämndes bara när data saknades.
    expect(k).not.toContain('scbSalaryService')
    expect(k).not.toMatch(/salaryData|\.median|\.p10|\.p90/)
    expect(k).not.toContain('Löneläge')
  })

  it('pekar i stället på SCB:s riktiga lönesök', () => {
    expect(k).toContain('EXTERNA_LONEKALLOR')
  })

  it('visar plats, inte matchningsprocent', () => {
    expect(k).not.toMatch(/matchPercentage/)
  })
})

describe('Historiken', () => {
  const h = kod('pages/interest-guide/HistoryTab.tsx')

  it('läser historiktabellen, inte den aktuella raden', () => {
    expect(h).toContain('interestGuideApi.getHistory(')
  })

  it('hittar inte på dagens datum som testdatum', () => {
    expect(h).not.toContain("date: new Date().toISOString()")
  })

  it('visar felet i stället för att kalla det tomhet', () => {
    expect(h).toMatch(/if \(error\) \{[\s\S]*?role="alert"/)
  })
})

describe('Skalet', () => {
  it('avmonterar inte flikarna när fokusläget slås på', () => {
    const s = kod('pages/InterestGuide.tsx')
    expect(s).not.toMatch(/if \(isFocusMode\) \{\s*return/)
    expect(s).toContain("isFocusMode ? { display: 'none' } : undefined")
  })

  it('har bara en flikdefinition', () => {
    expect(kod('data/interestGuideTabs.ts')).not.toMatch(/export const interestGuideTabs\b/)
  })

  it('lovar ingen "hoppa över"-knapp som inte finns', () => {
    expect(kod('data/coaches.ts')).not.toContain('hoppa över och kom tillbaka')
  })

  it('kastar inte bort fritexten i fokuslägets guide', () => {
    const w = kod('components/focus/pages/FocusInterestGuideWizard.tsx')
    expect(w).toContain('userApi.updatePreferences')
  })
})
