/** Vilka löften i de visade anteckningarna som ska föreslås (AIX19). */
import { formatLocalDate, addDays } from '@/services/aktivitetSchema'
import { kontaktTid, journalTid } from '@/services/journalSol'
import { hittaLoften, type Loft } from './journalLoftesRegler'
import { loftesTitel, loftesNyckel } from './journalLoftenApi'
import type { JournalEntry } from './ParticipantJournal'

/** Så länge efter datumet ett löfte fortfarande visas. */
export const PASSERADE_DAGAR = 7

export interface Forslag extends Loft {
  /** Skiljer förslagen åt i listan. */
  id: string
  /** Uppgiften i kalendern. Två löften i samma anteckning och dag delar den. */
  nyckel: string
  antecknad: string
}

export function forslagUrJournalen(entries: readonly JournalEntry[], deltagare: string, idag: Date): Forslag[] {
  const fran = addDays(formatLocalDate(idag), -PASSERADE_DAGAR)
  const ut = new Map<string, Forslag>()
  for (const e of entries) {
    if (e.category === 'CONCERN') continue
    const dag = new Date(kontaktTid(e))
    // Skrivet en annan dag än kontakten, eller ändrat senare: "i morgon" kan då
    // räknas från fel dag.
    const skriven = formatLocalDate(dag)
    const relativa =
      formatLocalDate(new Date(e.createdAt)) === skriven &&
      (!e.updatedAt || formatLocalDate(new Date(e.updatedAt)) === skriven)
    for (const loft of hittaLoften(e.content, dag, relativa)) {
      if (loft.datum < fran) continue
      const antecknad = journalTid(kontaktTid(e))
      const nyckel = loftesNyckel(loftesTitel(deltagare, antecknad), loft.datum)
      const id = `${nyckel}|${loft.mening}`
      ut.set(id, { ...loft, id, nyckel, antecknad })
    }
  }
  return [...ut.values()].sort((a, b) => a.datum.localeCompare(b.datum))
}
