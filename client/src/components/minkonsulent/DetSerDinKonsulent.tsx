/**
 * DetSerDinKonsulent — deltagarens egen vy av samma aktivitetslista som
 * konsulenten ser (KC12, 2026-10-21).
 *
 * Redovisning, inte kontroll: deltagaren ser exakt det konsulenten ser. Vyn
 * ger bara typ och dag, aldrig innehåll. Visas bara när deltagaren har en
 * kopplad konsulent (MyConsultant avgör det, inte den här komponenten).
 *
 * Tre lägen: laddar / fel / klart. Tomt är en invit, aldrig "0". Ett fel
 * visas som fel, aldrig som tom lista.
 *
 * Deltagarvyn ÄR översatt: alla strängar går via t() under myConsultant.aktivitet.*.
 */

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  hamtaAktivitetTidslinje,
  aktivitetDatum,
  type AktivitetDag,
  type AktivitetTyp,
} from '@/services/aktivitetTidslinjeApi'
import { kortDatum } from '@/lib/datumsprak'

/** Hela nycklar som literaler, så att nyckelvakten ser dem. */
const TYP_NYCKEL: Record<AktivitetTyp, string> = {
  cv_updated: 'myConsultant.aktivitet.typ.cv_updated',
  job_saved: 'myConsultant.aktivitet.typ.job_saved',
  job_applied: 'myConsultant.aktivitet.typ.job_applied',
  article_read: 'myConsultant.aktivitet.typ.article_read',
  interview_completed: 'myConsultant.aktivitet.typ.interview_completed',
  plan_confirmed: 'myConsultant.aktivitet.typ.plan_confirmed',
}

type Lage =
  | { status: 'laddar' }
  | { status: 'fel' }
  | { status: 'klart'; dagar: AktivitetDag[] }

interface Props {
  /** Den inloggade deltagarens id. Samma nyckel som konsulentens vy använder. */
  participantId: string
}

export function DetSerDinKonsulent({ participantId }: Props) {
  const { t, i18n } = useTranslation()
  const [lage, setLage] = useState<Lage>({ status: 'laddar' })

  // Byts deltagaren nollas läget under render, inte i effekten (samma mönster som Tidslinje).
  const [foregaendeId, setForegaendeId] = useState(participantId)
  if (participantId !== foregaendeId) {
    setForegaendeId(participantId)
    setLage({ status: 'laddar' })
  }

  useEffect(() => {
    let aktiv = true
    hamtaAktivitetTidslinje(participantId)
      .then((dagar) => { if (aktiv) setLage({ status: 'klart', dagar }) })
      .catch(() => { if (aktiv) setLage({ status: 'fel' }) })
    return () => { aktiv = false }
  }, [participantId])

  return (
    <section
      aria-labelledby="det-ser-konsulent-rubrik"
      className="overflow-hidden rounded-j-m border border-j-linje bg-j-kort p-5 text-j-blak shadow-j sm:p-6"
      data-testid="det-ser-konsulent"
    >
      <h2 id="det-ser-konsulent-rubrik" className="m-0 font-rubrik text-[1.25rem] font-bold leading-tight">
        {t('myConsultant.aktivitet.rubrik')}
      </h2>
      <p className="m-0 mt-1 text-[0.9375rem] text-j-blak-2">
        {t('myConsultant.aktivitet.ingress')}
      </p>

      {lage.status === 'laddar' && (
        <p aria-live="polite" className="m-0 mt-4 text-[0.9375rem] text-j-blak-2">
          {t('myConsultant.aktivitet.laddar')}
        </p>
      )}

      {lage.status === 'fel' && (
        <p className="m-0 mt-4 text-[0.9375rem] text-j-blak">
          {t('myConsultant.aktivitet.fel')}
        </p>
      )}

      {lage.status === 'klart' && lage.dagar.length === 0 && (
        <p className="m-0 mt-4 text-[0.9375rem] text-j-blak-2">
          {t('myConsultant.aktivitet.tom')}
        </p>
      )}

      {lage.status === 'klart' && lage.dagar.length > 0 && (
        <ul className="m-0 mt-4 list-none space-y-2 p-0">
          {lage.dagar.map((r) => (
            <li key={`${r.dag}-${r.typ}`} className="flex flex-wrap gap-x-3 text-[0.9375rem]">
              <time dateTime={r.dag} className="tabular-nums text-j-blak-2">
                {kortDatum(aktivitetDatum(r.dag), i18n.language)}
              </time>
              <span>
                {t(TYP_NYCKEL[r.typ])}
                {r.antal > 1 ? ` (${t('myConsultant.aktivitet.flerGanger', { count: r.antal })})` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
