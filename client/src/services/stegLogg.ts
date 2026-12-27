/**
 * De fem stegen där folk försvinner (RT6, projektgenomgången 2026-12-27):
 * nedladdat CV, jobbsökning, skapad bevakning, klick på nästa steg och besök.
 *
 * Skrivs till `user_activity_log` via `log_user_activity` med 0 poäng.
 * Ingen fritext: inga söksträngar, titlar, orter eller namn — bara händelsen,
 * och för två av dem ett fast värde (filformat, stegets id). Konsulentens
 * tidslinje (vyn `deltagare_tidslinje`) har en vitlista och visar inga av dem.
 * Loggningen får aldrig störa användaren: allt fel sväljs här.
 */

import { supabase } from '@/lib/supabase'
import { anvandareFranSession } from '@/lib/anvandareFranSession'

export type LoggatSteg = 'cv_downloaded' | 'job_search' | 'job_alert_created' | 'next_step_clicked' | 'visit'

export interface StegMeta {
  format?: 'pdf' | 'word'
  steg?: string
}

const TITEL: Record<LoggatSteg, string> = {
  cv_downloaded: 'Laddade ner CV',
  job_search: 'Sökte jobb',
  job_alert_created: 'Skapade en jobbevakning',
  next_step_clicked: 'Öppnade nästa steg',
  visit: 'Besökte portalen',
}

/** Sökningen körs vid varje filterändring — en rad per halvtimme räcker. */
export const SOKNING_GLES_MS = 30 * 60_000
const senasteSokning = new Map<string, number>()

async function skriv(userId: string, typ: LoggatSteg, meta: StegMeta): Promise<boolean> {
  const { error } = await supabase.rpc('log_user_activity', {
    p_user_id: userId,
    p_activity_type: typ,
    p_title: TITEL[typ],
    p_description: null,
    p_points: 0,
    p_metadata: meta,
  })
  return !error
}

export async function loggaSteg(typ: Exclude<LoggatSteg, 'visit'>, meta: StegMeta = {}): Promise<void> {
  try {
    const { data: { user } } = await anvandareFranSession()
    if (!user) return
    if (typ === 'job_search') {
      const nu = Date.now()
      if (nu - (senasteSokning.get(user.id) ?? -SOKNING_GLES_MS) < SOKNING_GLES_MS) return
      senasteSokning.set(user.id, nu)
    }
    await skriv(user.id, typ, meta)
  } catch {
    // Loggen är aldrig viktigare än det användaren gör.
  }
}

/** Kalenderdagen i Sverige (YYYY-MM-DD), oavsett webbläsarens tidszon. */
export function svenskDag(d: Date): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(d)
}

let besokPagar = false

/** Ett besök högst en gång per svensk dag — spärr i webbläsaren och i loggen. */
export async function loggaBesok(nu: Date = new Date()): Promise<void> {
  if (besokPagar) return
  besokPagar = true
  try {
    const { data: { user } } = await anvandareFranSession()
    if (!user) return
    const idag = svenskDag(nu)
    const nyckel = `besok-loggat:${user.id}`
    try {
      if (localStorage.getItem(nyckel) === idag) return
    } catch { /* utan lagring avgör loggen */ }

    const { data, error } = await supabase
      .from('user_activity_log')
      .select('created_at')
      .eq('user_id', user.id)
      .eq('activity_type', 'visit')
      .order('created_at', { ascending: false })
      .limit(1)
    // Vet vi inte om dagen redan är loggad skriver vi inget.
    if (error) return
    const senast = data?.[0]?.created_at
    if (!senast || svenskDag(new Date(senast)) !== idag) {
      if (!(await skriv(user.id, 'visit', {}))) return
    }
    try {
      localStorage.setItem(nyckel, idag)
    } catch { /* ignore */ }
  } catch {
    // tyst, se ovan
  } finally {
    besokPagar = false
  }
}
