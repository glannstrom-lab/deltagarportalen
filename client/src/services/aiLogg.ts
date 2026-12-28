/**
 * AI-loggen för organisationen (AIX14) och måttet på utkastens kvalitet (AIX23).
 *
 * Allt här är tal. Ingen text, inget namn och inget konsulent-id lämnar
 * webbläsaren härifrån: `raknaUtkast` skickar en funktion och ett utfall ur
 * två fasta listor, och databasen har samma listor som CHECK.
 *
 * Båda kräver migrationen PENDING_20261228_ai_logg_och_utkastutfall.sql.
 * Tills den körts är `AI_LOGG_FINNS` false: inget anrop görs och vyn monteras
 * inte.
 */
import { supabase } from '@/lib/supabase'
import { apiLogger } from '@/lib/logger'

/** Sätts till true när migrationen körts och schema:refresh/grants:refresh gjorts. */
export const AI_LOGG_FINNS = false

// Konstanter, inte literaler i .rpc(): lint:schema ska inte fälla på funktioner
// som ännu inte finns. Byt till literaler när flaggan slås på.
const RPC_LOGG = 'org_ai_logg'
const RPC_RAKNA = 'rakna_ai_utkast'

export type UtkastFunktion = 'konsulent-rapportutkast'
export type UtkastUtfall = 'oforandrat' | 'latt_andrat' | 'kraftigt_andrat' | 'kastat'

/** Upp till så stor andel ändrade ord räknas som lätt ändrat. */
export const LATT_ANDRAT_MAX = 0.2

const ordlista = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean)

/** Andel ändrade ord (redigeringsavstånd delat med den längsta texten), 0–1. */
export function andradAndel(utkast: string, sparad: string): number {
  const a = ordlista(utkast)
  const b = ordlista(sparad)
  const langst = Math.max(a.length, b.length)
  if (langst === 0) return 0
  let forra = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const rad = [i]
    for (let j = 1; j <= b.length; j++) {
      rad[j] = Math.min(forra[j] + 1, rad[j - 1] + 1, forra[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    forra = rad
  }
  return forra[b.length] / langst
}

export function klassaUtkast(utkast: string, sparad: string): Exclude<UtkastUtfall, 'kastat'> {
  const andel = andradAndel(utkast, sparad)
  if (andel === 0) return 'oforandrat'
  return andel <= LATT_ANDRAT_MAX ? 'latt_andrat' : 'kraftigt_andrat'
}

/**
 * Räknar upp ett utfall för organisationen. Kastar aldrig: räknaren får inte
 * störa kopieringen av en rapport.
 */
export async function raknaUtkast(funktion: UtkastFunktion, utfall: UtkastUtfall): Promise<void> {
  try {
    const { error } = await supabase.rpc(RPC_RAKNA, { p_funktion: funktion, p_utfall: utfall })
    if (error) apiLogger.debug('[aiLogg] utfallet räknades inte', { fel: error.message })
  } catch (err) {
    apiLogger.debug('[aiLogg] utfallet räknades inte', { fel: String(err) })
  }
}

/** `antal: null` = färre än 5. Databasen skickar aldrig det lilla talet. */
export interface AnropRad { manad: string; funktion: string; antal: number | null }
export interface UtkastRad { manad: string; funktion: string; utfall: UtkastUtfall; antal: number | null }
export interface OrgAiLogg {
  anrop: AnropRad[]
  /** null = för få i personalen för att visa utan att peka ut någon. */
  utkast: UtkastRad[] | null
}

export async function hamtaOrgAiLogg(orgId: string): Promise<OrgAiLogg> {
  const { data, error } = await supabase.rpc(RPC_LOGG, { p_org: orgId })
  if (error) throw new Error(error.message)
  const svar = data as OrgAiLogg | null
  if (!svar || !Array.isArray(svar.anrop)) throw new Error('Oväntat svar från AI-loggen')
  return { anrop: svar.anrop, utkast: svar.utkast ?? null }
}
