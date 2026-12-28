/**
 * AIX17 — chefens vecka: tre tal i klartext, utan AI.
 *
 * Talen kommer ur samma regler som redan gäller:
 *  - utan aktiv plan: statuskortet (organization_caseload), räknas i ChefsVy
 *  - pass utan närvaro: samma fönster som "Att göra i dag" (oversiktRegler:
 *    14 dagar bakåt, äldre än två dagar)
 *  - avvikelser: leverantör = avvikelserader som inte antecknats som
 *    rapporterade till AF (KSL14); kommun = frånvaro som väntar på
 *    ställningstagande eller saknar anteckning (attGoraForPass)
 *
 * Bara antal och datum lämnar den här filen. Inga namn, ingen konsulent.
 *
 * Utan tvåstegsinloggning svarar RLS chefen med 0 rader, inte ett fel. Därför
 * kontrolleras aal2 först (demoorganisationer undantas, som i policyn) — annars
 * skulle "inga pass saknar närvaro" påstås om pass som aldrig lästes.
 */
import { supabase } from '@/lib/supabase'
import { mfaApi } from './mfaApi'
import type { OrgKind } from './orgApi'
import { addDays } from './aktivitetSchema'
import { avvikelserader } from './avvikelserapport'
import {
  ATT_GORA_BAKAT_DAGAR,
  OMARKERAT_EFTER_DAGAR,
  attGoraForPass,
  fornaManadensStart,
  type AttGoraPass,
  type AvvikelsePass,
} from '@/pages/consultant/oversiktRegler'

export type VeckoPass = AttGoraPass & AvvikelsePass

/** Antal per dag — det chefen får se av listan bakom ett tal. */
export interface DagAntal {
  datum: string
  antal: number
}

export type VeckaLage =
  | { status: 'kraver_aal2' }
  | { status: 'klart'; utanNarvaro: DagAntal[]; avvikelser: DagAntal[] }

function perDag(datum: readonly string[]): DagAntal[] {
  const m = new Map<string, number>()
  for (const d of datum) m.set(d, (m.get(d) ?? 0) + 1)
  return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([d, antal]) => ({ datum: d, antal }))
}

export const summa = (l: readonly DagAntal[]) => l.reduce((a, r) => a + r.antal, 0)

export function passUtanNarvaro(pass: readonly VeckoPass[], idag: string): DagAntal[] {
  const fran = addDays(idag, -(ATT_GORA_BAKAT_DAGAR - 1))
  const till = addDays(idag, -OMARKERAT_EFTER_DAGAR)
  return perDag(pass.filter((p) => p.attendance === null && p.date >= fran && p.date <= till).map((p) => p.date))
}

export function vantandeAvvikelser(pass: readonly VeckoPass[], kind: OrgKind, idag: string): DagAntal[] {
  if (kind === 'leverantor') {
    return perDag(avvikelserader(pass, fornaManadensStart(idag), idag)
      .filter((r) => r.underrattad === null)
      .map((r) => r.datum))
  }
  return perDag(pass
    .filter((p) => {
      const typ = attGoraForPass(p, idag)?.typ
      return typ === 'forklaring' || typ === 'franvaro_utan_anteckning'
    })
    .map((p) => p.date))
}

const SIDA = 1000
const PASS_KOLUMNER = 'id, plan_id, participant_id, date, start_time, end_time, title, activity_type, attendance, attendance_note, sick_certificate_received, marked_at, self_checkin_at, absence_reported_at, participant_explanation, participant_explanation_at, is_provider_led, af_notified_at'

/** PostgREST ger högst 1000 rader per svar: utan bläddring blir ett stort tal för litet. */
async function allaSidor<T>(sida: (fran: number, till: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const ut: T[] = []
  for (let fran = 0; ; fran += SIDA) {
    const { data, error } = await sida(fran, fran + SIDA - 1)
    if (error) throw new Error(error.message)
    const rader = (data ?? []) as T[]
    ut.push(...rader)
    if (rader.length < SIDA) return ut
  }
}

export const chefensVeckaApi = {
  /** Kastar vid läsfel. */
  async hamta(orgId: string, kind: OrgKind, arDemo: boolean, idag: string): Promise<VeckaLage> {
    if (!arDemo) {
      const a = await mfaApi.assurans()
      if (a.nuvarande !== 'aal2') return { status: 'kraver_aal2' }
    }
    // Tidigaste datum någon av reglerna tittar på.
    const fran = [fornaManadensStart(idag), addDays(idag, -(ATT_GORA_BAKAT_DAGAR - 1))].sort()[0]
    // Inner join på planen: bara organisationens pass, även för en chef som
    // också har egna deltagare i en annan organisation.
    const pass = await allaSidor<VeckoPass>((a, b) => supabase
      .from('activity_sessions')
      .select(`${PASS_KOLUMNER}, activity_plans!inner(org_id)`)
      .eq('activity_plans.org_id', orgId)
      .gte('date', fran)
      .lte('date', idag)
      .order('id')
      .range(a, b))
    return {
      status: 'klart',
      utanNarvaro: passUtanNarvaro(pass, idag),
      avvikelser: vantandeAvvikelser(pass, kind, idag),
    }
  },
}
