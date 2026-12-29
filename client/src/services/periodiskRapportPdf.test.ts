/**
 * RM6: vad PDF:en för den periodiska rapporten faktiskt lägger på pappret.
 * Byteströmmen läses med parenteserna av-eskaperade (samma fälla som i
 * aktivitetsplanPdf.test.ts).
 */
import { describe, it, expect } from 'vitest'
import { PDF_FORBEHALL, pdfSakerText, skapaPeriodiskRapportPdf } from './periodiskRapportPdf'
import { sammanstallPeriodiskRapport, type PeriodiskRapport, type UnderlagPass } from './periodiskRapport'

const pass = (date: string, attendance: string | null) => ({
  id: date, plan_id: 'plan1', date, start_time: '09:00', end_time: '12:00', title: 'Verkstad', attendance, location: 'Kontoret',
  sick_certificate_received: false, activity_type: 'jobsearch',
}) as unknown as UnderlagPass

const rapport = (antal = 2): PeriodiskRapport => sammanstallPeriodiskRapport(
  { id: 'plan1', participant_id: 'p1', start_date: '2026-10-01', end_date: null },
  Array.from({ length: antal }, (_, i) => pass(`2026-10-${String((i % 28) + 1).padStart(2, '0')}`, i === 1 ? 'absent_invalid' : 'present')),
  [],
  { from: '2026-10-01', to: '2026-10-31' },
)

const text = async (r: PeriodiskRapport, namn = 'Anna Exempel') => {
  const doc = await skapaPeriodiskRapportPdf(namn, r)
  return { doc, ut: doc.output().replace(/\\([()\\])/g, '$1') }
}

describe('skapaPeriodiskRapportPdf', () => {
  it('rubrik, period, förbehåll, varje fält och dess text', async () => {
    const r = rapport()
    const { ut } = await text(r)
    expect(ut).toContain('Underlag för periodisk rapport - Anna Exempel')
    expect(ut).toContain('Period 2026-10-01 till 2026-10-31')
    // Förbehållet radbryts, så båda ändarna kontrolleras
    expect(ut).toContain(PDF_FORBEHALL.slice(0, 40))
    expect(ut).toContain('formulär.')
    for (const f of r.falt) expect(ut).toContain(f.etikett)
    expect(ut).toContain('1 pass, 3 h')
    expect(ut).toContain('100 % (1 av 1 pass)')
    expect(ut).toContain('frånvarande, inte anmäld i förväg')
    expect(ut).toContain('Inga genomförda möten registrerade i perioden.')
  }, 30000)

  it('tankstreck skrivs som bindestreck, inte som en tom ruta', async () => {
    expect(pdfSakerText('09:00–12:00 — x\u00a0y')).toBe('09:00-12:00 - x y')
    const { ut } = await text(rapport())
    expect(ut).toContain('09:00-12:00 Verkstad')
  }, 30000)

  it('en lång rapport bryter sida i stället för att skriva utanför papperet', async () => {
    const { doc, ut } = await text(rapport(80))
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
    // Varje textrad placeras med "x y Td"; y räknas nerifrån och får inte bli negativ
    const y = [...ut.matchAll(/([\d.]+) (-?[\d.]+) Td/g)].map((m) => Number(m[2]))
    expect(y.length).toBeGreaterThan(60)
    expect(Math.min(...y)).toBeGreaterThan(0)
  }, 30000)
})
