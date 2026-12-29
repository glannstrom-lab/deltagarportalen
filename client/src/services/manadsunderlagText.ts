/**
 * manadsunderlagText — AIX12: en kort faktaredogörelse till månadsunderlaget.
 *
 * Fasta regler, ingen AI. Varje mening räknas ur samma pass och med samma
 * funktioner som tabellerna (sammanfattaNarvaro, narvaroTimmar) och bär en
 * källa. Inga värderingar, inga rekommendationer, ingen bedömning av om
 * frånvaro är giltig (KSL21) och ingen orsak till frånvaron.
 *
 * Texten är ett tillägg. Den ersätter aldrig tabellerna.
 */

import { sammanfattaNarvaro, type ActivityPlan, type ActivitySession } from './aktivitetApi'
import { arAnvisad, arNarvaro, formatLocalDate, timmar, type PassTyp } from './aktivitetSchema'
import { manadGranser } from './aktivitetslogg'

const MANAD_NAMN = ['', 'januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december']

/** "oktober 2026" för `2026-10`. */
export function manadEtikett(ym: string): string {
  const [ar, manad] = ym.split('-').map(Number)
  return `${MANAD_NAMN[manad]} ${ar}`
}

/** Kalendermånaderna från `from` till `to`, `YYYY-MM`. */
export function manaderMellan(from: string, to: string): string[] {
  const ut: string[] = []
  let [ar, m] = from.split('-').map(Number)
  const sist = to.slice(0, 7)
  for (;;) {
    const ym = `${ar}-${String(m).padStart(2, '0')}`
    if (ym > sist) return ut
    ut.push(ym)
    if (m === 12) { ar += 1; m = 1 } else m += 1
  }
}

function datumText(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MANAD_NAMN[m]} ${y}`
}

/** Timmar med högst en decimal och decimalkomma. */
export function timText(h: number): string {
  return String(Math.round(h * 10) / 10).replace('.', ',')
}

type TimPass = Pick<ActivitySession, 'start_time' | 'end_time' | 'attendance'> & { activity_type: PassTyp }

/**
 * Timmar delat på anvisat och eget jobbsökande. Veckotabellen och texten läser
 * härifrån. Varje pass avrundas i `timmar()`, så månadens summa är lika med
 * summan av veckoraderna.
 */
export function passTimmar(sessions: readonly TimPass[]): { anvisat: number; eget: number } {
  const summa = (lista: readonly TimPass[]) => Math.round(lista.reduce((s, p) => s + timmar(p.start_time, p.end_time), 0) * 10) / 10
  return {
    anvisat: summa(sessions.filter((p) => arAnvisad(p))),
    eget: summa(sessions.filter((p) => p.activity_type === 'jobsearch_own')),
  }
}

export function narvaroTimmar(sessions: readonly TimPass[]): { anvisat: number; eget: number } {
  return passTimmar(sessions.filter((p) => arNarvaro(p.attendance)))
}

export interface Redogorelsemening {
  text: string
  /** Var i underlaget siffran står. */
  kalla: string
}

export type RedogorelsePass = TimPass & Pick<ActivitySession, 'date'> & { absence_reported_at?: string | null; sick_certificate_received?: boolean | null }

export interface RedogorelseInput {
  ym: string
  plan: Pick<ActivityPlan, 'start_date' | 'end_date'> & { status?: ActivityPlan['status'] }
  sessions: readonly RedogorelsePass[]
  regelverk?: 'kommun' | 'leverantor' | null
  nu?: Date
}

const pass = (n: number) => `${n} pass`
const timmarOrd = (h: number) => `${timText(h)} ${timText(h) === '1' ? 'timme' : 'timmar'}`

function uppdelning(t: { anvisat: number; eget: number }): string {
  const total = Math.round((t.anvisat + t.eget) * 10) / 10
  return `${timmarOrd(total)}: ${timmarOrd(t.anvisat)} anvisad aktivitet och ${timmarOrd(t.eget)} eget jobbsökande`
}

export function faktaredogorelse(input: RedogorelseInput): Redogorelsemening[] {
  const { ym, plan, regelverk } = input
  const { from, to } = manadGranser(ym)
  const idag = formatLocalDate(input.nu ?? new Date())
  const sessions = input.sessions.filter((p) => p.date >= from && p.date <= to)
  const s = sammanfattaNarvaro(sessions, from, to)
  const manad = manadEtikett(ym)
  const ut: Redogorelsemening[] = []
  const lagg = (text: string, kalla: string) => ut.push({ text, kalla })

  if (plan.start_date > from && plan.start_date <= to) lagg(`Planen börjar ${datumText(plan.start_date)}.`, 'Planens period')
  if (plan.end_date && plan.end_date >= from && plan.end_date < to) lagg(`Planens period slutar ${datumText(plan.end_date)}.`, 'Planens period')
  if (plan.status === 'ended') lagg('Planen är markerad som avslutad. Pass som finns kvar i planen räknas med nedan, precis som i tabellerna.', 'Planens status i Jobin')
  if (plan.status === 'paused') lagg('Planen är markerad som pausad. Pass som finns kvar i planen räknas med nedan, precis som i tabellerna.', 'Planens status i Jobin')

  if (s.pass === 0) {
    lagg(`Inga pass är registrerade i ${manad}. Det finns därför inga timmar att redovisa.`, 'Pass dag för dag')
    return ut
  }

  lagg(`I planen för ${manad} finns ${pass(s.pass)}, sammanlagt ${uppdelning(passTimmar(sessions))}.`, 'Tiderna i tabellen Pass dag för dag')

  const narvarande = s.present + s.external
  lagg(
    narvarande === 0
      ? 'Närvaro är inte registrerad på något pass.'
      : `Närvaro är registrerad på ${pass(narvarande)}, sammanlagt ${uppdelning(narvaroTimmar(sessions))}.`,
    'Vecka för vecka, kolumnerna Närvaro anvisat och Eget jobbsökande kvitterat',
  )

  const franvaro = sessions.filter((p) => p.attendance === 'absent_valid' || p.attendance === 'absent_invalid')
  if (franvaro.length === 0) {
    lagg('Inget pass är markerat som frånvaro.', 'Sammanfattning för månaden')
  } else if (regelverk === 'leverantor') {
    lagg(
      `Frånvaro är markerad på ${pass(franvaro.length)}: ${s.absent_valid} anmäld i förväg och ${s.absent_invalid} inte anmäld.`,
      'Sammanfattning för månaden, raderna om frånvaro',
    )
  } else {
    const anmalda = franvaro.filter((p) => p.absence_reported_at).length
    lagg(
      `Frånvaro är markerad på ${pass(franvaro.length)}: ${anmalda} med och ${franvaro.length - anmalda} utan frånvaroanmälan från deltagaren i Jobin.`,
      'Sammanfattning för månaden och kolumnen Anteckning i Pass dag för dag',
    )
  }
  if (s.anmald_franvaro > 0) {
    lagg(`Deltagaren har lämnat frånvaroanmälan i Jobin för ${pass(s.anmald_franvaro)}.`, 'Sammanfattning för månaden, raden Anmälda i förväg av deltagaren')
  }

  const sjuk = s.sick_certified + s.sjuk_utan_intyg
  if (sjuk > 0) {
    lagg(`${pass(sjuk)} har en annan markering än närvaro eller frånvaro, se tabellen.`, 'Sammanfattning för månaden')
  }

  const omarkerade = sessions.filter((p) => !p.attendance)
  const passerade = omarkerade.filter((p) => p.date < idag).length
  const kommande = omarkerade.length - passerade
  if (omarkerade.length === 0) {
    lagg('Alla pass i månaden har en markering.', 'Sammanfattning för månaden, raden Ej markerade')
  }
  if (passerade > 0) {
    lagg(`${pass(passerade)} före ${datumText(idag)} saknar registrerad närvaro. Ingen bedömning har gjorts av ${passerade === 1 ? 'det' : 'dem'}.`, 'Pass dag för dag, utan markering')
  }
  if (kommande > 0) {
    lagg(`${pass(kommande)} från och med ${datumText(idag)} är ännu inte ${kommande === 1 ? 'markerat' : 'markerade'}.`, 'Pass dag för dag, utan markering')
  }
  return ut
}
