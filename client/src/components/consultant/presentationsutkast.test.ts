/**
 * AIX20-grinden: ett okryssat fält får aldrig synas i utkastet, eftersom
 * företaget läser texten ofiltrerad. Itererar över ALLA kombinationer.
 *
 * Mutationsvakt: ta bort `!falt[nyckel] ||` i byggPresentationsutkast.
 */
import { describe, it, expect } from 'vitest'
import { DELNINGSFALT, type DelningsFalt } from '@/services/delningsforslagApi'
import { byggPresentationsutkast, type Presentationsunderlag } from './presentationsutkast'

// Prod-form: cvs.work_experience / cvs.education / profile_skills.
const underlag: Presentationsunderlag = {
  show_contact: { location: 'ORTMARKOR' },
  show_summary: { summary: 'EGETMARKOR jobbar gärna i lag.' },
  show_skills: { skills: [{ name: 'KOMPMARKOR' }] },
  show_experience: {
    experience: [{ id: '1', title: 'JOBBMARKOR', company: 'Lagret AB', location: 'Orten', startDate: '2019-01', endDate: '', current: true, description: 'BESKRIVNINGSMARKOR' }],
  },
  show_education: { education: [{ id: '2', degree: 'UTBMARKOR', school: 'Komvux', field: 'Vård', startDate: '2016', endDate: '2018' }] },
}
const MARKOR: Record<keyof DelningsFalt, string> = {
  show_contact: 'ORTMARKOR',
  show_summary: 'EGETMARKOR',
  show_skills: 'KOMPMARKOR',
  show_experience: 'JOBBMARKOR',
  show_education: 'UTBMARKOR',
}

const kombinationer = Array.from({ length: 2 ** DELNINGSFALT.length }, (_, mask) =>
  Object.fromEntries(DELNINGSFALT.map((k, i) => [k, Boolean(mask & (1 << i))])) as unknown as DelningsFalt,
)

describe('byggPresentationsutkast — bara ikryssade fält', () => {
  it('täcker alla 32 kombinationer', () => {
    expect(new Set(kombinationer.map((k) => JSON.stringify(k))).size).toBe(32)
  })

  it.each(kombinationer)('%o', (falt) => {
    const u = byggPresentationsutkast(underlag, falt)
    for (const k of DELNINGSFALT) {
      if (falt[k]) expect(u.text).toContain(MARKOR[k])
      else expect(u.text).not.toContain(MARKOR[k])
    }
    expect(u.anvanda).toEqual(DELNINGSFALT.filter((k) => falt[k]))
    if (DELNINGSFALT.every((k) => !falt[k])) expect(u.text).toBe('')
  })

  const alla = kombinationer[31]

  it('skriver rubrik, ställe och period men aldrig beskrivningen', () => {
    const { text } = byggPresentationsutkast(underlag, alla)
    expect(text).toContain('Arbetslivserfarenhet: JOBBMARKOR på Lagret AB (2019-01–pågår).')
    expect(text).toContain('Utbildning: UTBMARKOR vid Komvux (2016–2018).')
    expect(text).not.toContain('BESKRIVNINGSMARKOR')
  })

  it('påstår ingenting om tomma fält utan redovisar dem', () => {
    const u = byggPresentationsutkast(
      { show_contact: { location: ' ' }, show_summary: { summary: null }, show_skills: { skills: [] }, show_experience: { experience: [] }, show_education: { education: null } },
      alla,
    )
    expect(u.text).toBe('')
    expect(u.tomma).toEqual([...DELNINGSFALT])
  })

  it('hoppar över fält som inte hämtats', () => {
    expect(byggPresentationsutkast({}, alla)).toEqual({ text: '', anvanda: [], tomma: [] })
  })

  it('kortar ett långt citat', () => {
    const { text } = byggPresentationsutkast({ show_summary: { summary: 'Jag är noggrann. '.repeat(60) } }, alla)
    expect(text.length).toBeLessThan(340)
  })
})
