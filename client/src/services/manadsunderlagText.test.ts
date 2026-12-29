/** AIX12: faktaredogörelsen säger samma sak som tabellerna, och inget mer. */
import { describe, it, expect } from 'vitest'
import { faktaredogorelse, type RedogorelseInput, type RedogorelsePass } from './manadsunderlagText'
import { generateManadsunderlagPDF, passRader, veckoRader, type ManadsunderlagInput } from './manadsunderlagPdf'

const pass = (date: string, attendance: string | null, o: Record<string, unknown> = {}) => ({
  id: date, plan_id: 'plan1', participant_id: 'p1', date, start_time: '09:00', end_time: '12:00', title: 'Verkstad', activity_type: 'jobsearch',
  attendance, attendance_note: null, sick_certificate_received: false, marked_by: null, marked_at: null, self_checkin_at: null, ...o,
}) as unknown as RedogorelsePass

const plan = { start_date: '2026-09-01', end_date: null, status: 'active' as const }
const nu = new Date(2026, 9, 15, 12)

const SESSIONS = [
  // 50 min = 0,8 h per pass efter avrundning; tre sådana ska bli 2,4 både här och i tabellen
  pass('2026-10-01', 'present', { start_time: '09:00', end_time: '09:50' }),
  pass('2026-10-05', 'present', { start_time: '09:00', end_time: '09:50' }),
  pass('2026-10-06', 'external', { start_time: '09:00', end_time: '09:50' }),
  pass('2026-10-07', 'present', { activity_type: 'jobsearch_own', start_time: '08:00', end_time: '09:00' }),
  pass('2026-10-08', 'absent_valid', { absence_reported_at: '2026-10-07T10:00:00Z' }),
  pass('2026-10-09', 'absent_invalid'),
  pass('2026-10-12', 'sick_certified'),
  pass('2026-10-13', null),
  pass('2026-10-20', null),
  pass('2026-10-21', null, { absence_reported_at: '2026-10-14T10:00:00Z' }),
  pass('2026-11-02', 'present'),
]

const texter = (o: Partial<RedogorelseInput> = {}) =>
  faktaredogorelse({ ym: '2026-10', plan, sessions: SESSIONS, regelverk: 'kommun', nu, ...o }).map((m) => m.text)

describe('faktaredogorelse', () => {
  it('timmar, frånvaro och omarkerade pass, ur månadens pass', () => {
    expect(texter()).toEqual([
      'I planen för oktober 2026 finns 10 pass, sammanlagt 21,4 timmar: 20,4 timmar anvisad aktivitet och 1 timme eget jobbsökande.',
      'Närvaro är registrerad på 4 pass, sammanlagt 3,4 timmar: 2,4 timmar anvisad aktivitet och 1 timme eget jobbsökande.',
      'Frånvaro är markerad på 2 pass: 1 med och 1 utan frånvaroanmälan från deltagaren i Jobin.',
      'Deltagaren har lämnat frånvaroanmälan i Jobin för 2 pass.',
      '1 pass har en annan markering än närvaro eller frånvaro, se tabellen.',
      '1 pass före 15 oktober 2026 saknar registrerad närvaro. Ingen bedömning har gjorts av det.',
      '2 pass från och med 15 oktober 2026 är ännu inte markerade.',
    ])
  })

  it('närvarotimmarna är summan av veckotabellens rader', () => {
    const rader = veckoRader(SESSIONS as never, '2026-10')
    const summa = (i: number) => Math.round(rader.reduce((s, r) => s + (r[i] === '-' ? 0 : Number(r[i].replace(',', '.'))), 0) * 10) / 10
    expect([summa(3), summa(4)]).toEqual([2.4, 1])
  })

  it('ingen bedömning av frånvaron och ingen orsak (KSL21), oavsett regelverk', () => {
    for (const regelverk of ['kommun', 'leverantor', null] as const) {
      expect(texter({ regelverk }).join(' ')).not.toMatch(/giltig|sjuk|intyg|bör|rekommend/i)
    }
    expect(texter({ regelverk: 'leverantor' })).toContain('Frånvaro är markerad på 2 pass: 1 anmäld i förväg och 1 inte anmäld.')
  })

  it('tom månad: en rad om att underlag saknas, aldrig 0 timmar', () => {
    expect(texter({ ym: '2026-12' })).toEqual(['Inga pass är registrerade i december 2026. Det finns därför inga timmar att redovisa.'])
  })

  it('avslutad plan sägs, och periodens slut mitt i månaden', () => {
    const t = texter({ plan: { start_date: '2026-10-02', end_date: '2026-10-23', status: 'ended' } })
    expect(t.slice(0, 3)).toEqual([
      'Planen börjar 2 oktober 2026.',
      'Planens period slutar 23 oktober 2026.',
      'Planen är markerad som avslutad. Pass som finns kvar i planen räknas med nedan, precis som i tabellerna.',
    ])
  })

  it('ingen markering alls: säger det, utan nollor i timmar', () => {
    const t = texter({ sessions: [pass('2026-10-01', null)] })
    expect(t).toContain('Närvaro är inte registrerad på något pass.')
    expect(t).toContain('Inget pass är markerat som frånvaro.')
  })

  it('varje mening har en källa', () => {
    for (const m of faktaredogorelse({ ym: '2026-10', plan, sessions: SESSIONS, nu })) expect(m.kalla.length).toBeGreaterThan(3)
  })
})

describe('i månadsunderlaget', () => {
  const input: ManadsunderlagInput = {
    ym: '2026-10',
    plan: { id: 'plan1', participant_id: 'p1', start_date: '2026-09-01', end_date: null, weekly_hours_target: 11, jobsearch_hours_per_week: 3 },
    participantName: 'Anna Exempel', framtagetAv: 'Karin Konsulent', sessions: SESSIONS as never, namn: {}, regelverk: 'kommun', nu,
  }
  const text = async (o: Partial<ManadsunderlagInput>) => (await generateManadsunderlagPDF({ ...input, ...o })).output().replace(/\\([()\\])/g, '$1')

  it('läggs efter tabellerna bara när den är vald, och tabellerna är kvar', async () => {
    const med = await text({ medRedogorelse: true })
    expect(med).toContain('(tillägg till tabellerna)')
    expect(med).toContain('I planen för oktober 2026 finns 10 pass')
    expect(med.indexOf('Pass dag för dag')).toBeLessThan(med.indexOf('(tillägg till tabellerna)'))
    const utan = await text({})
    expect(utan).not.toContain('tillägg till tabellerna')
    expect(utan).toContain('Vecka för vecka')
  }, 30000)

  it('leverantörens underlag säger aldrig giltig eller ogiltig (KSL21)', async () => {
    const pdf = await text({ regelverk: 'leverantor', medRedogorelse: true })
    expect(pdf).not.toMatch(/giltig/i)
    expect(passRader(SESSIONS as never, '2026-10', 'p1', {}, 'leverantor').map((r) => r[4])).toContain('Frånvaro, inte anmäld')
  }, 30000)
})
