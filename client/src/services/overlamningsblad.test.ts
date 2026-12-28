/**
 * AIX15: överlämningsbladet. Rader med källa och datum, "Inget registrerat",
 * läsfel som läsfel, aldrig hälsa eller journaltext.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const anrop: { tabell: string; select: string; filter: string[] }[] = []
const svar: Record<string, { data: unknown; error: unknown }> = {}

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (tabell: string) => {
      const rad = { tabell, select: '', filter: [] as string[] }
      anrop.push(rad)
      const kedja: Record<string, unknown> = {
        select: (s: string) => { rad.select = s; return kedja },
        eq: (k: string) => { rad.filter.push(k); return kedja },
        gte: () => kedja,
        lte: () => kedja,
        not: () => kedja,
        then: (ok: (v: unknown) => unknown) => Promise.resolve(svar[tabell] ?? { data: [], error: null }).then(ok),
      }
      return kedja
    },
  },
}))

import { byggBlad, hamtaBlad, INGET, KUNDE_INTE_LASAS, type BladKallor } from './overlamningsblad'
import { genereraOverlamningsbladPDF } from './overlamningsbladPdf'

const NU = new Date(2026, 11, 28, 12, 0)
const tomt: BladKallor = { planer: [], pass: [], moten: [], kontakter: [], mal: [], praktik: [], anstallningar: [] }
const pass = (o: Record<string, unknown>) => ({
  id: 's', participant_id: 'p1', date: '2026-12-21', start_time: '09:00:00', end_time: '12:00:00', title: 'Hälsa i grupp',
  activity_type: 'motivation', attendance: null, attendance_note: null, sick_certificate_received: false, marked_at: null,
  self_checkin_at: null, absence_reported_at: null, participant_explanation: null, participant_explanation_at: null, ...o,
}) as never
const av = (b: ReturnType<typeof byggBlad>, n: string) => b.avsnitt.find((a) => a.nyckel === n)!

beforeEach(() => { anrop.length = 0; for (const k of Object.keys(svar)) delete svar[k] })

describe('byggBlad', () => {
  it('varje rad har källa och datum, i lokal tid', () => {
    const b = byggBlad('Amina A', {
      ...tomt,
      planer: [{ status: 'active', start_date: '2026-11-02', end_date: null, weekly_hours_target: 20, jobsearch_hours_per_week: 5, template_name: 'Jobbspåret', updated_at: '2026-12-01T10:00:00+00:00' }],
      moten: [
        { scheduled_at: '2026-12-10T09:00:00+01:00', status: 'completed', meeting_type: 'physical' },
        { scheduled_at: '2027-01-07T13:30:00+01:00', status: 'scheduled', meeting_type: 'video' },
      ],
      kontakter: [{ contact_form: 'telefon', occurred_at: '2026-12-15T10:00:00+01:00', created_at: '2026-12-16T10:00:00+01:00', category: 'GENERAL' }],
      mal: [
        { title: 'Skicka tre ansökningar', status: 'IN_PROGRESS', deadline: '2027-01-15', updated_at: '2026-12-11T10:00:00+01:00' },
        { title: 'Klart sedan länge', status: 'COMPLETED', deadline: null, updated_at: '2026-10-01T10:00:00+01:00' },
      ],
      praktik: [{ company_name: 'Nordfrakt', occupation: 'Lagerarbetare', status: 'pagaende', start_date: '2026-12-01', end_date: '2027-02-28', updated_at: null }],
    }, NU)
    expect(av(b, 'plan').rader[0]).toMatchObject({ text: expect.stringContaining('veckomål 20 timmar'), datum: '2026-12-01' })
    expect(av(b, 'kontakt').rader).toEqual([{ text: 'Telefon', kalla: 'Journalens kontaktuppgift', datum: '2026-12-15' }])
    expect(av(b, 'mote').rader[0]).toMatchObject({ kalla: 'Bokat möte', datum: '2027-01-07' })
    expect(av(b, 'mal').rader).toHaveLength(1)
    expect(av(b, 'placering').rader[0].text).toContain('Nordfrakt')
    for (const a of b.avsnitt) for (const r of a.rader) { expect(r.kalla).toBeTruthy(); expect(r.datum).toMatch(/^\d{4}-\d{2}-\d{2}$/) }
  })

  it('en CONCERN-anteckning räknas inte som kontakt', () => {
    const b = byggBlad('A', { ...tomt, kontakter: [{ contact_form: 'besok', occurred_at: null, created_at: '2026-12-20T10:00:00+01:00', category: 'CONCERN' }] }, NU)
    expect(av(b, 'kontakt').rader).toEqual([])
  })

  it('sjukfrånvaro, orsaker, förklaringar och passrubriker följer inte med', () => {
    const b = byggBlad('A', {
      ...tomt,
      pass: [
        pass({ id: '1', attendance: 'sick_certified' }),
        pass({ id: '2', attendance: null, date: '2026-12-29', absence_reported_at: '2026-12-27T08:00:00Z', absence_reason: 'sick', absence_note: 'migrän' }),
        pass({ id: '3', attendance: 'absent_invalid', participant_explanation: 'ångest på morgonen', participant_explanation_at: '2026-12-22T08:00:00Z' }),
      ],
    }, NU)
    expect(av(b, 'oppet').rader.map((r) => r.text)).toEqual(['Frånvaroförklaring väntar på ställningstagande', 'Anmäld frånvaro att bedöma'])
    expect(JSON.stringify(b)).not.toMatch(/migrän|ångest|Hälsa i grupp|sjuk |intyget/i)
  })

  it('tomma källor är tomma avsnitt; en oläst källa är ett fel, inte tomt', () => {
    expect(byggBlad('A', tomt, NU).avsnitt.every((a) => a.status === 'ok' && a.rader.length === 0)).toBe(true)
    const b = byggBlad('A', { ...tomt, moten: null }, NU)
    expect(['kontakt', 'mote', 'oppet'].map((n) => av(b, n).status)).toEqual(['fel', 'fel', 'fel'])
    expect(av(b, 'mal').status).toBe('ok')
  })
})

describe('hamtaBlad', () => {
  it('hämtar aldrig journaltext, planens fritext eller anteckningar', async () => {
    await hamtaBlad('p1', 'k1', 'A', NU)
    const sel = Object.fromEntries(anrop.map((a) => [a.tabell, a.select]))
    expect(sel.consultant_journal).not.toMatch(/content|\*/)
    expect(sel.activity_plans).not.toMatch(/plan_text|forsorjningshinder|target_reason|\*/)
    expect(sel.consultant_meetings).not.toMatch(/notes|\*/)
    expect(sel.consultant_work_placements).not.toMatch(/notes|\*/)
    expect(anrop.find((a) => a.tabell === 'consultant_placements')!.filter).toContain('consultant_id')
  })

  it('ett databasfel blir "kunde inte läsas" i just det avsnittet', async () => {
    svar.consultant_goals = { data: null, error: { code: '42501', message: 'nej' } }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const b = await hamtaBlad('p1', 'k1', 'A', NU)
    spy.mockRestore()
    expect(av(b, 'mal').status).toBe('fel')
    expect(av(b, 'plan').status).toBe('ok')
  })
})

describe('PDF', () => {
  it('skriver "Inget registrerat" och läsfelet, inte tomma celler', async () => {
    const doc = await genereraOverlamningsbladPDF(byggBlad('Amina A', { ...tomt, mal: null }, NU))
    const ut = doc.output()
    expect(ut).toContain(INGET)
    expect(ut).toContain('Kunde inte l')
    expect(KUNDE_INTE_LASAS).toMatch(/^Kunde inte läsas/)
    expect(ut).toContain('Amina A')
  })
})
