/**
 * AIX17 — "Chefens vecka": högst tre meningar överst i chefsvyn.
 *
 * Fasta regler, ingen AI (services/chefensVecka.ts). Inga namn och inga
 * jämförelser mellan konsulenter. Varje mening leder till det den räknar:
 * planerna till caseload-tabellen, passen och avvikelserna till en datumlista
 * här i kortet — chefen kan inte läsa andras deltagarsidor.
 *
 * Konsulentvyn översätts inte (DESIGN.md §2).
 */
import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { CaseloadRow, OrgKind } from '@/services/orgApi'
import { formatLocalDate } from '@/services/aktivitetSchema'
import { chefensVeckaApi, summa, type DagAntal } from '@/services/chefensVecka'
import { statuskort } from './statuskort'

const datum = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' })
}

function DagLista({ mening, dagar, id }: { mening: string; dagar: DagAntal[]; id: string }) {
  const [oppen, setOppen] = useState(false)
  return (
    <p className="text-[0.9375rem]">
      {mening}{' '}
      <button type="button" className="underline" aria-expanded={oppen} aria-controls={id} onClick={() => setOppen((o) => !o)}>
        {oppen ? 'Dölj datum' : 'Visa datum'}
      </button>
      <span id={id} hidden={!oppen} className="mt-1 block text-xs text-j-blak-2">
        {dagar.map((r) => (
          <span key={r.datum} className="block tabular-nums">{datum(r.datum)}: {r.antal} pass</span>
        ))}
        <span className="block">Konsulenten markerar passen på deltagarens sida.</span>
      </span>
    </p>
  )
}

export function ChefensVecka({ orgId, kind, arDemo, rader }: {
  orgId: string
  kind: OrgKind
  arDemo: boolean
  rader: readonly CaseloadRow[]
}) {
  const idag = formatLocalDate(new Date())
  const q = useQuery({
    queryKey: ['chefens-vecka', orgId, kind, idag],
    queryFn: () => chefensVeckaApi.hamta(orgId, kind, arDemo, idag),
    staleTime: 60_000,
  })

  const plan = statuskort(rader).plan
  const utanPlan = plan.visas ? plan.nämnare - plan.varde : 0
  const rubrikId = `chefens-vecka-${orgId}`

  const ram = (inne: ReactNode) => (
    <div role="group" aria-labelledby={rubrikId} data-testid="chefens-vecka" className="grid gap-2 rounded-j-s border border-j-linje p-3">
      <h3 id={rubrikId} className="font-semibold">Chefens vecka</h3>
      {inne}
    </div>
  )

  const planMening = utanPlan > 0 ? (
    <p className="text-[0.9375rem]">
      {utanPlan === 1 ? '1 deltagare saknar' : `${utanPlan} deltagare saknar`} en aktiv plan.{' '}
      <Link className="underline" to="/consultant/settings">Se planer per konsulent</Link>
    </p>
  ) : null

  if (q.isError) {
    return ram(<>{planMening}<p role="alert" className="text-[0.9375rem] text-red-700 dark:text-red-300">Passen kunde inte hämtas, så närvaro och avvikelser är inte räknade.</p></>)
  }
  if (!q.data) return ram(<p role="status" className="text-[0.9375rem] text-j-blak-2">Räknar enhetens vecka …</p>)
  if (q.data.status === 'kraver_aal2') {
    return ram(<>{planMening}<p className="text-[0.9375rem] text-j-blak-2">Pass och avvikelser går inte att räkna utan tvåstegsinloggning. <Link className="underline" to="/settings">Slå på den</Link></p></>)
  }

  const { utanNarvaro, avvikelser } = q.data
  const nNarvaro = summa(utanNarvaro)
  const nAvvik = summa(avvikelser)

  if (utanPlan === 0 && nNarvaro === 0 && nAvvik === 0) {
    return ram(
      <p className="text-[0.9375rem]">
        {plan.visas
          ? 'Alla deltagare har en aktiv plan, inga passerade pass saknar närvaro och inga avvikelser väntar.'
          : 'Inga passerade pass saknar närvaro och inga avvikelser väntar.'}
      </p>,
    )
  }

  const avvikMening = kind === 'leverantor'
    ? `${nAvvik === 1 ? '1 avvikelse är inte antecknad' : `${nAvvik} avvikelser är inte antecknade`} som rapporterad${nAvvik === 1 ? '' : 'e'} till Arbetsförmedlingen.`
    : `${nAvvik === 1 ? '1 frånvarotillfälle väntar' : `${nAvvik} frånvarotillfällen väntar`} på ställningstagande eller anteckning.`

  return ram(
    <>
      {planMening}
      {nNarvaro > 0 && (
        <DagLista
          id={`${rubrikId}-narvaro`}
          mening={`${nNarvaro === 1 ? '1 passerat pass saknar' : `${nNarvaro} passerade pass saknar`} närvaro, räknat 14 dagar bakåt.`}
          dagar={utanNarvaro}
        />
      )}
      {nAvvik > 0 && <DagLista id={`${rubrikId}-avvikelser`} mening={avvikMening} dagar={avvikelser} />}
    </>,
  )
}
