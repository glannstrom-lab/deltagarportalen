/**
 * KA2: vägen tillbaka till deltagarlistan med sökning, filter och sortering.
 *
 * Listan skickar med sin querysträng i navigeringens state (finns kvar i
 * history.state vid omladdning, och namnsökningen hamnar varken i deltagarens
 * adress eller i lagring). Vid direktlänk saknas state → listan utan filter.
 * Sökvägen är konstant och bara listans egna parametrar släpps igenom, så
 * state kan aldrig peka någon annanstans.
 */

const LISTA = '/consultant/participants'
const PARAMETRAR = ['q', 'filter', 'status', 'sort'] as const

export interface ListState {
  listfraga: string
}

export function listState(params: URLSearchParams): ListState {
  return { listfraga: params.toString() }
}

export function tillbakaTillListan(state: unknown): string {
  const fraga = (state as Partial<ListState> | null | undefined)?.listfraga
  if (typeof fraga !== 'string') return LISTA
  const in_ = new URLSearchParams(fraga)
  const ut = new URLSearchParams()
  for (const namn of PARAMETRAR) {
    const varde = in_.get(namn)
    if (varde) ut.set(namn, varde)
  }
  const sok = ut.toString()
  return sok ? `${LISTA}?${sok}` : LISTA
}
