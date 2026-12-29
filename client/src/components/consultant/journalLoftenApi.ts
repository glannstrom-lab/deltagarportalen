/**
 * Löften ur journalen sparas som en uppgift i konsulentens EGEN kalender
 * (calendar_events, user_id = konsulenten). Bara konsulenten läser raden;
 * deltagaren ser den inte. Inget skapas utan klick.
 *
 * Meningen ur journalen kopieras aldrig ut. Kalendern omfattas varken av
 * journalens gallring eller av deltagarens registerutdrag, så raden pekar bara
 * på anteckningen (dag och tid) där texten står.
 *
 * Dubblettskydd: samma titel och datum räknas som redan tillagd. Två löften med
 * samma datum i samma anteckning blir därför en uppgift. Ändrar konsulenten
 * titeln i kalendern går förslaget att lägga till igen.
 */
import { supabase } from '@/lib/supabase'
import { anvandareFranSession } from '@/lib/anvandareFranSession'
import type { Loft } from './journalLoftesRegler'

/** Kalendern kräver ett klockslag (veckovyn läser det). */
export const LOFTE_KLOCKSLAG = '09:00'

/** Titeln i kalendern: vem och vilken anteckning, aldrig vad som står i den. */
export function loftesTitel(deltagare: string, antecknad: string): string {
  return `Uppföljning ur journalen ${antecknad} — ${deltagare}`
}

export const loftesNyckel = (titel: string, datum: string) => `${datum}|${titel}`

async function mittId(): Promise<string> {
  const { data: { user } } = await anvandareFranSession()
  if (!user) throw new Error('Inte inloggad')
  return user.id
}

/** Nycklarna för de förslag som redan finns i kalendern. Kastar vid fel. */
export async function hamtaSparadeLoften(datum: string[]): Promise<Set<string>> {
  if (datum.length === 0) return new Set()
  const { data, error } = await supabase
    .from('calendar_events')
    .select('title, date')
    .eq('user_id', await mittId())
    .in('date', [...new Set(datum)])
  if (error) throw error
  return new Set((data ?? []).map((r) => loftesNyckel(r.title, r.date)))
}

export async function sparaLofte(loft: Loft, deltagare: string, antecknad: string): Promise<void> {
  const titel = loftesTitel(deltagare, antecknad)
  const sparade = await hamtaSparadeLoften([loft.datum])
  if (sparade.has(loftesNyckel(titel, loft.datum))) return
  const { error } = await supabase.from('calendar_events').insert({
    user_id: await mittId(),
    title: titel,
    date: loft.datum,
    time: LOFTE_KLOCKSLAG,
    type: 'task',
    description: `Ur journalanteckningen ${antecknad}. Hela texten står i deltagarens journal.`,
  })
  if (error) throw error
}
