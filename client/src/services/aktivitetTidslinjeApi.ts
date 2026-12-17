/**
 * aktivitetTidslinjeApi — deltagarens aktivitet i portalen, per dag och typ
 * (KC12, 2026-10-21). Läser vyn `deltagare_tidslinje`, som redan är körd i prod.
 *
 * Vyn ger bara TYP och DAG (plus antal och senaste tid). Den har en vitlista av
 * typer; mood_logged och diary_entry finns aldrig där. Den här servicen lägger
 * ett eget filter ovanpå, så att en okänd typ aldrig visas även om vyn skulle
 * ändras.
 *
 * Ett fel KASTAS. Det får aldrig bli `[]`: då ser en konsulent ut att
 * deltagaren inte gjort något, när det egentligen är ett nätfel. Se CLAUDE.md,
 * "Ett tomt fält är inte en nolla, och laddning är inte tomhet".
 */

import { supabase } from '@/lib/supabase'

export const AKTIVITET_TYPER = [
  'cv_updated',
  'job_saved',
  'job_applied',
  'article_read',
  'interview_completed',
  'plan_confirmed',
] as const

export type AktivitetTyp = (typeof AKTIVITET_TYPER)[number]

export interface AktivitetDag {
  /** Datum i Stockholmstid, `YYYY-MM-DD`. */
  dag: string
  typ: AktivitetTyp
  antal: number
  /** Senaste tidpunkten i gruppen (ISO). Visas inte, men ingår i vyn. */
  senast: string
}

const TILLATNA = new Set<string>(AKTIVITET_TYPER)

/**
 * Hämtar deltagarens aktivitet, nyast först.
 * @throws vid anropsfel — tomt är `[]`, fel är ett kast.
 */
export async function hamtaAktivitetTidslinje(participantId: string): Promise<AktivitetDag[]> {
  const { data, error } = await supabase
    .from('deltagare_tidslinje')
    .select('dag, typ, antal, senast')
    .eq('participant_id', participantId)
    .order('dag', { ascending: false })

  if (error) throw new Error(error.message)

  return (data ?? [])
    .filter((r) => TILLATNA.has(r.typ as string))
    .map((r) => ({
      dag: r.dag as string,
      typ: r.typ as AktivitetTyp,
      antal: Number(r.antal),
      senast: r.senast as string,
    }))
}

/**
 * `YYYY-MM-DD` → lokal datumtid. `new Date('2026-12-12')` tolkas som UTC
 * midnatt och kan visa dagen innan i västliga tidszoner.
 */
export function aktivitetDatum(dag: string): Date {
  const [y, m, d] = dag.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const aktivitetTidslinjeApi = { hamtaAktivitetTidslinje }
