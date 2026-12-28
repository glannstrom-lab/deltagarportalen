/**
 * AIX18: frågorna väljs med regler ur platsen. Aldrig AI, aldrig hälsa.
 */
import { describe, it, expect } from 'vitest'
import { periodForVecka, uppfoljningsAnteckning, uppfoljningsfragor, type FrageUnderlag } from './uppfoljningsfragor'
import type { PlaceringTyp } from '@/services/placeringarApi'

const bas: FrageUnderlag = {
  typ: 'praktik', timmarPerVecka: 20, kanTrappasUpp: true, vecka: 1, tidigare: [], kundtyp: null,
}
const gjord = { week_number: 5, is_completed: true, next_step: 'Prova kassan' }
const planerad = { week_number: 12, is_completed: false, next_step: null }
const ids = (u: Partial<FrageUnderlag>) => uppfoljningsfragor({ ...bas, ...u }).map((f) => f.id)
const text = (u: Partial<FrageUnderlag>, id: string) => uppfoljningsfragor({ ...bas, ...u }).find((f) => f.id === id)?.text

describe('uppfoljningsfragor', () => {
  const typer: PlaceringTyp[] = ['praktik', 'arbetstraning', 'arbetsprovning', 'subventionerad_anstallning']
  const alla = typer.flatMap((typ) =>
    [1, 12, 24].flatMap((vecka) =>
      (['kommun', 'leverantor', null] as const).flatMap((kundtyp) =>
        [[], [gjord], null].flatMap((tidigare) =>
          [null, 20].map((timmarPerVecka) =>
            uppfoljningsfragor({ ...bas, typ, vecka, kundtyp, tidigare, timmarPerVecka }))))))

  it('ger alltid sex till åtta frågor, utan dubbletter', () => {
    for (const fragor of alla) {
      expect(fragor.length).toBeGreaterThanOrEqual(6)
      expect(fragor.length).toBeLessThanOrEqual(8)
      expect(new Set(fragor.map((f) => f.id)).size).toBe(fragor.length)
    }
  })

  it('frågar aldrig om hälsa, diagnos eller mående', () => {
    for (const f of alla.flat()) expect(f.text).not.toMatch(/hälsa|diagnos|mår|mående|sjuk|medicin|funktions|ork|stress|smärt/i)
  })

  it('väljer typfråga efter insatstyp och kundtypsfråga bara när kundtypen är känd', () => {
    expect(text({ typ: 'praktik' }, 'typ')).toMatch(/yrket/)
    expect(text({ typ: 'subventionerad_anstallning' }, 'typ')).toMatch(/anställningsstöd/)
    expect(text({ kundtyp: 'kommun' }, 'kundtyp')).toMatch(/planerade aktiviteter/)
    expect(text({ kundtyp: 'leverantor' }, 'kundtyp')).toMatch(/gemensamma planeringen/)
    expect(ids({ kundtyp: null })).not.toContain('kundtyp')
  })

  it('omfattningen styr frågan, och okända timmar påstås inte', () => {
    expect(text({ kanTrappasUpp: true }, 'omfattning')).toMatch(/20 timmar i veckan, och är det dags att öka/)
    expect(text({ kanTrappasUpp: false }, 'omfattning')).toMatch(/arbetstiderna/)
    expect(text({ timmarPerVecka: null }, 'omfattning')).toMatch(/^Hur många timmar/)
  })

  it('3 eller 6 månader efter veckonumret', () => {
    expect([1, 5, 12, 18, 24].map(periodForVecka)).toEqual(['tidig', 'tidig', '3man', '3man', '6man'])
    expect(text({ vecka: 12 }, 'period')).toMatch(/sexmånadersuppföljningen/)
    expect(text({ vecka: 24 }, 'period')).toMatch(/fortsättningen/)
  })

  it('frågar om förra gången bara när en uppföljning är GENOMFÖRD', () => {
    expect(ids({ tidigare: [planerad] })).not.toContain('sedan-sist')
    expect(ids({ tidigare: null })).not.toContain('sedan-sist')
    expect(text({ tidigare: [gjord, planerad] }, 'sedan-sist')).toContain('Prova kassan')
  })
})

describe('uppfoljningsAnteckning', () => {
  const fragor = [{ id: 'a', text: 'Fråga A?' }, { id: 'b', text: 'Fråga B?' }]
  const opts = { foretag: 'ICA Maxi', datum: '2026-12-28', vecka: 12, fragor }

  it('tar bara med besvarade frågor', () => {
    const t = uppfoljningsAnteckning({ ...opts, svar: { a: '  Ja  ', b: '   ' } })
    expect(t).toBe('Uppföljning på ICA Maxi 2026-12-28, vecka 12.\n\nFråga A?\nJa')
  })

  it('ger ingen post alls utan svar, eller för svar på en fråga som inte längre visas', () => {
    expect(uppfoljningsAnteckning({ ...opts, svar: {} })).toBeNull()
    expect(uppfoljningsAnteckning({ ...opts, svar: { c: 'x' } })).toBeNull()
  })
})
