/**
 * journalSok — sök på ord i EN deltagares journal (AIX22). Ingen AI.
 *
 * Journalvyn har bara de 20 senaste anteckningarna, så sökningen hämtar alla
 * själv. Annars vore "inga träffar" osant.
 *
 * Kategorin "Oro": bara de som redan visas i vyn söks.
 */
import { supabase } from '@/lib/supabase'
import { journalMetaFranRad, kontaktTid } from '@/services/journalSol'
import type { JournalEntry } from './ParticipantJournal'

const ORD = /[\p{L}\p{N}]+(?::\p{L}+)?/gu
const ANDELSER = ['arna', 'erna', 'orna', 'ens', 'ets', 'na', 'en', 'et', 'ar', 'er', 'or', 'n', 't', 's']
const MINSTA_STAM = 4

/** "körkortet" → "körkort". Korta ord lämnas som de är. */
export function ordstam(ord: string): string {
  const o = ord.toLowerCase()
  const andelse = ANDELSER.find((a) => o.endsWith(a) && o.length - a.length >= MINSTA_STAM)
  return andelse ? o.slice(0, -andelse.length) : o
}

export const sokord = (fraga: string): string[] => fraga.match(ORD)?.map((o) => o.toLowerCase()) ?? []

/** Matchar ett ord i texten ett sökord? Korta sökord ("cv") bara hela ord med böjning. */
export function ordMatchar(ordITexten: string, sok: string): boolean {
  const o = ordITexten.toLowerCase()
  const s = sok.toLowerCase()
  const stam = ordstam(s)
  if (stam.length < MINSTA_STAM) {
    return o === s || o.startsWith(`${s}:`) || (o.startsWith(s) && ['n', 't', 'en', 'et', 's'].includes(o.slice(s.length)))
  }
  return o.startsWith(stam)
}

export interface Del { text: string; traff: boolean }

/** Texten uppdelad för träffmarkering. */
export function markera(text: string, ord: readonly string[]): Del[] {
  const delar: Del[] = []
  let sist = 0
  for (const m of text.matchAll(ORD)) {
    if (!ord.some((s) => ordMatchar(m[0], s))) continue
    const start = m.index ?? 0
    if (start > sist) delar.push({ text: text.slice(sist, start), traff: false })
    delar.push({ text: m[0], traff: true })
    sist = start + m[0].length
  }
  if (sist < text.length) delar.push({ text: text.slice(sist), traff: false })
  return delar
}

export interface SokResultat {
  traffar: JournalEntry[]
  /** Antal anteckningar som faktiskt söktes. */
  sokta: number
  /** Äldre "Oro"-anteckningar som inte söks (de visas inte i vyn). */
  utelamnadeOro: number
}

/** Alla ord måste finnas i samma anteckning. Nyaste kontakten först. */
export function sokIAnteckningar(alla: readonly JournalEntry[], fraga: string, synliga: ReadonlySet<string>): SokResultat {
  const ord = sokord(fraga)
  const sokbara = alla.filter((e) => e.category !== 'CONCERN' || synliga.has(e.id))
  const traffar = sokbara
    .filter((e) => {
      const iTexten = e.content.match(ORD) ?? []
      return ord.length > 0 && ord.every((s) => iTexten.some((o) => ordMatchar(o, s)))
    })
    .sort((a, b) => new Date(kontaktTid(b)).getTime() - new Date(kontaktTid(a)).getTime())
  return { traffar, sokta: sokbara.length, utelamnadeOro: alla.length - sokbara.length }
}

const SIDA = 500

/**
 * Alla anteckningar om deltagaren som en hämtad rad hör till. Kastar vid fel —
 * ett fel får aldrig bli "inga träffar".
 */
export async function hamtaHelaJournalen(radId: string): Promise<JournalEntry[]> {
  const { data: rad, error: radFel } = await supabase
    .from('consultant_journal')
    .select('participant_id')
    .eq('id', radId)
    .maybeSingle()
  if (radFel) throw radFel
  // Raden kan ha raderats eller deltagaren bytt konsulent sedan listan hämtades.
  if (!rad) throw new Error('Anteckningen finns inte längre')

  const ut: JournalEntry[] = []
  for (let fran = 0; ; ) {
    const { data, error } = await supabase
      .from('consultant_journal')
      .select('*')
      .eq('participant_id', rad.participant_id)
      .order('created_at', { ascending: false })
      .order('id')
      .range(fran, fran + SIDA - 1)
    if (error) throw error
    if (!data || data.length === 0) return ut
    ut.push(...data.map((j) => ({
      id: j.id,
      content: j.content,
      category: j.category,
      createdAt: j.created_at,
      consultantId: j.consultant_id,
      ...journalMetaFranRad(j as Record<string, unknown>),
    })))
    // Servern kan ha ett lägre radtak än SIDA: fortsätt tills en sida är tom.
    fran += data.length
  }
}
