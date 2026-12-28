/** AIX17: talen bakom "Chefens vecka". */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const sidor: unknown[][] = []
const filter: [string, unknown][] = []
const intervall: [number, number][] = []
let fel: { message: string } | null = null

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => {
      const k: Record<string, unknown> = {
        select: () => k,
        eq: (a: string, b: unknown) => { filter.push([a, b]); return k },
        gte: () => k, lte: () => k, order: () => k,
        range: (a: number, b: number) => { intervall.push([a, b]); return Promise.resolve({ data: fel ? null : sidor.shift() ?? [], error: fel }) },
      }
      return k
    },
  },
}))
const assurans = vi.fn()
vi.mock('./mfaApi', () => ({ mfaApi: { assurans: () => assurans() } }))

import { chefensVeckaApi, passUtanNarvaro, vantandeAvvikelser, summa } from './chefensVecka'

const IDAG = '2026-12-28'
const pass = (o: Record<string, unknown>) => ({
  id: 's', participant_id: 'p1', date: '2026-12-21', start_time: '09:00:00', end_time: '12:00:00', title: 't',
  activity_type: 'motivation', attendance: null, attendance_note: null, marked_at: null, self_checkin_at: null,
  absence_reported_at: null, participant_explanation: null, participant_explanation_at: null,
  is_provider_led: true, af_notified_at: null, ...o,
}) as never

beforeEach(() => { sidor.length = 0; filter.length = 0; intervall.length = 0; fel = null; assurans.mockReset() })

describe('reglerna', () => {
  it('pass utan närvaro: 14 dagar bakåt, äldre än två dagar', () => {
    const l = passUtanNarvaro([
      pass({ date: '2026-12-26' }), pass({ date: '2026-12-27' }), pass({ date: '2026-12-15' }), pass({ date: '2026-12-14' }),
      pass({ date: '2026-12-21', attendance: 'present' }),
    ], IDAG)
    expect(l).toEqual([{ datum: '2026-12-15', antal: 1 }, { datum: '2026-12-26', antal: 1 }])
  })

  it('leverantör: avvikelser som inte antecknats som rapporterade', () => {
    const l = vantandeAvvikelser([
      pass({ attendance: 'absent_invalid' }),
      pass({ attendance: 'absent_valid', af_notified_at: '2026-12-22T10:00:00Z' }),
      pass({ attendance: 'present' }),
    ], 'leverantor', IDAG)
    expect(summa(l)).toBe(1)
  })

  it('kommun: frånvaro utan anteckning eller med ny förklaring; anmäld med anteckning väntar inte', () => {
    const l = vantandeAvvikelser([
      pass({ attendance: 'absent_invalid' }),
      pass({ attendance: 'absent_invalid', attendance_note: 'kollad' }),
      pass({ attendance: 'absent_valid', attendance_note: 'ok', participant_explanation: 'bussen', participant_explanation_at: '2026-12-22T08:00:00Z', marked_at: '2026-12-21T12:00:00Z' }),
    ], 'kommun', IDAG)
    expect(summa(l)).toBe(2)
  })
})

describe('hämtningen', () => {
  it('utan tvåstegsinloggning läses inget (RLS hade gett 0 rader)', async () => {
    assurans.mockResolvedValue({ nuvarande: 'aal1', nasta: 'aal2' })
    expect(await chefensVeckaApi.hamta('o1', 'kommun', false, IDAG)).toEqual({ status: 'kraver_aal2' })
    expect(intervall).toEqual([])
  })

  it('bläddrar förbi 1000 rader och filtrerar på organisationen', async () => {
    sidor.push(Array.from({ length: 1000 }, () => pass({})), [pass({})])
    const r = await chefensVeckaApi.hamta('o1', 'kommun', true, IDAG)
    expect(r.status === 'klart' && summa(r.utanNarvaro)).toBe(1001)
    expect(intervall).toEqual([[0, 999], [1000, 1999]])
    expect(filter).toContainEqual(['activity_plans.org_id', 'o1'])
    expect(assurans).not.toHaveBeenCalled()
  })

  it('läsfel kastar', async () => {
    fel = { message: 'nej' }
    await expect(chefensVeckaApi.hamta('o1', 'kommun', true, IDAG)).rejects.toThrow('nej')
  })
})
