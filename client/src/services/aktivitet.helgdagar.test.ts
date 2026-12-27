/**
 * BX2 — mallar och veckoserier lägger inte pass på röda dagar.
 * Motprov: ta bort arRodDag-villkoret → första och tredje testet faller.
 */
import { describe, it, expect } from 'vitest'
import { generateSessions, veckovisaDatum, type TemplateItem } from './aktivitetSchema'

const mall: TemplateItem[] = [1, 2, 3, 4, 5].map((weekday) => ({
  weekday, start_time: '09:00', end_time: '12:00', title: 'Verkstad', activity_type: 'jobsearch',
}))
const datum = (p: Array<{ date: string }>) => p.map((x) => x.date)

describe('helgdagar i scheman (BX2)', () => {
  it('mallen hoppar över nyårsdagen och trettondagen', () => {
    const d = datum(generateSessions(mall, '2026-12-28', '2027-01-08'))
    expect(d).not.toContain('2027-01-01')
    expect(d).not.toContain('2027-01-06')
    expect(d).toHaveLength(8)
    // Aftnar är vardagar (svenskaHelgdagar).
    expect(d).toContain('2026-12-31')
    expect(d).toContain('2027-01-05')
  })

  it('konsulenten kan ta med dem', () => {
    const d = datum(generateSessions(mall, '2026-12-28', '2027-01-08', { medHelgdagar: true }))
    expect(d).toHaveLength(10)
    expect(d).toContain('2027-01-01')
  })

  it('veckoserien hoppar över röda dagar men behåller det valda startdatumet', () => {
    expect(veckovisaDatum('2026-12-18', '2027-01-08')).toEqual(['2026-12-18', '2027-01-08'])
    expect(veckovisaDatum('2027-01-01', '2027-01-15')).toEqual(['2027-01-01', '2027-01-08', '2027-01-15'])
    expect(veckovisaDatum('2026-12-18', '2027-01-08', { medHelgdagar: true })).toHaveLength(4)
  })
})
