/**
 * IvoUnderlagSektion — kvartalsunderlag till IVO + AF-checklista (KM7).
 *
 * Kommunen ska från januari 2027 rapportera kvartalsvis till IVO hur många
 * som anvisats aktivitet och hur många som nekats eller fått nedsatt stöd,
 * per försörjningshinder. Det här kortet räknar ur portalens planer och pass
 * (`ivoKvartal.ts`). Det är ett UNDERLAG: beslut om nekande/nedsättning
 * fattas av socialnämnden och registreras i kommunens verksamhetssystem;
 * IVO:s e-tjänst matas för hand. Inget API finns mot IVO eller
 * Arbetsförmedlingen — därför en checklista i stället för en synk.
 *
 * RK39 (rollspelet 2026-09-27): månadsunderlag per stödmånad. Kravet
 * tillämpas på stödet för en kalendermånad, så underlaget tas ut per deltagare
 * och kalendermånad, med veckonummer (services/manadsunderlagPdf.ts).
 *
 * Svenska literaler: konsulentvyn översätts inte (DESIGN.md §2).
 */

import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Download, FileText, CheckCircle2 } from '@/components/ui/icons'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Input'
import { LoadingState, ErrorState } from '@/components/ui/LoadingState'
import { aktivitetsplanApi, underlagApi, type ActivityPlan, type ActivitySession, type PlanHandover } from '@/services/aktivitetApi'
import { ivoKvartalsunderlag, kvartalGranser, tillTsv, type Kvartal } from '@/services/ivoKvartal'
import { formatLocalDate } from '@/services/aktivitetSchema'
import { kvartalsval } from '@/services/namndrapportPdf'
import { fetchCachedConsultantParticipants } from '@/pages/consultant/consultantParticipantsQuery'
import { langtDatum } from './aktivitetEtiketter'
import { laddaNerManadsunderlag, stodmanadAlternativ } from '@/services/manadsunderlagPdf'
import { manadGranser } from '@/services/aktivitetslogg'
import { deltagarEtikett } from './rapportOmfang'
import { useRapportOmfang } from './useRapportOmfang'
import { OmfangRad } from './OmfangRad'
import { FaktaredogorelseVal } from './FaktaredogorelseVal'
import { useFaktaredogorelse } from './useFaktaredogorelse'

type Lage =
  | { status: 'laddar' }
  | { status: 'fel'; fel: string }
  | { status: 'klart'; plans: ActivityPlan[]; sessions: ActivitySession[]; namn: Map<string, string>; underlag: PlanHandover[] }

/**
 * AF-checklistan följer planen: `activity_plans.af_registered_at` (migration
 * 20260911220000) bär datumet då anvisningen registrerades i AF:s Mina sidor
 * för kommuner. Tidigare en localStorage-bock per webbläsare — den följde
 * datorn, inte planen.
 */
function lokaltIdag(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * BX1: det som ska rapporteras under kvartalets första månad är kvartalet som
 * just gått (oktober–december 2026 lämnas i januari 2027).
 */
function forvaltKvartal(idag: string) {
  const { innevarande, foregaende } = kvartalsval(idag)
  const forstaManaden = (Number(idag.slice(5, 7)) - 1) % 3 === 0
  return forstaManaden ? foregaende : innevarande
}

/** BX1: till och med den här dagen i månaden förväljs föregående stödmånad. */
const SENASTE_DAG_FOR_FOREGAENDE_MANAD = 15

export function IvoUnderlagSektion() {
  const queryClient = useQueryClient()
  const { omfang, orgNamn, kollegor } = useRapportOmfang()
  const [lage, setLage] = useState<Lage>({ status: 'laddar' })
  const [omgang, setOmgang] = useState(0)
  const [val, setVal] = useState(() => forvaltKvartal(formatLocalDate(new Date())))
  const [afSparar, setAfSparar] = useState<string | null>(null)
  const [afFel, setAfFel] = useState<string | null>(null)

  const { from, to } = kvartalGranser(val.ar, val.kvartal)

  useEffect(() => {
    let aktiv = true
    ;(async () => {
      try {
        // GG1: underlagen hämtas som egna rader. Utan dem faller räkningen
        // tillbaka på planens synkade kolumn, som triggern skriver om bakåt i
        // tiden — se underlagApi.listIPeriod.
        const [plans, sessions, deltagare, underlag] = await Promise.all([
          aktivitetsplanApi.listAll(),
          aktivitetsplanApi.listSessionsBetween(from, to),
          fetchCachedConsultantParticipants(queryClient).catch(() => []),
          underlagApi.listIPeriod(from, to),
        ])
        if (!aktiv) return
        const namn = new Map<string, string>()
        for (const d of deltagare) {
          namn.set(d.participant_id, `${d.first_name ?? ''} ${d.last_name ?? ''}`.trim())
        }
        setLage({ status: 'klart', plans, sessions, namn, underlag })
      } catch (err) {
        if (aktiv) setLage({ status: 'fel', fel: err instanceof Error ? err.message : 'Underlaget kunde inte hämtas.' })
      }
    })()
    return () => { aktiv = false }
  }, [from, to, omgang, queryClient])

  const underlag = useMemo(
    () => (lage.status === 'klart' ? ivoKvartalsunderlag(lage.plans, lage.sessions, val, lage.underlag) : null),
    [lage, val],
  )

  const laddaNer = () => {
    if (!underlag) return
    const blob = new Blob(['﻿' + tillTsv(underlag)], { type: 'text/tab-separated-values;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ivo-underlag-${val.ar}-Q${val.kvartal}.tsv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const arAlternativ = useMemo(() => {
    const iAr = new Date().getFullYear()
    return [iAr - 1, iAr, iAr + 1].map((a) => ({ value: String(a), label: String(a) }))
  }, [])

  const aktivaPlaner = lage.status === 'klart' ? lage.plans.filter((p) => p.status === 'active') : []

  // RK39: månadsunderlag. Planer som var giltiga någon dag i den valda månaden.
  const manader = useMemo(() => stodmanadAlternativ(new Date()), [])
  const [manad, setManad] = useState(() => manader[new Date().getDate() <= SENASTE_DAG_FOR_FOREGAENDE_MANAD ? 1 : 0].value)
  const [manadPlan, setManadPlan] = useState('')
  const [manadLaddar, setManadLaddar] = useState(false)
  const [manadFel, setManadFel] = useState<string | null>(null)
  const manadGrans = manadGranser(manad)
  const planerIManad = lage.status === 'klart'
    ? lage.plans
      .filter((p) => p.start_date <= manadGrans.to && (p.end_date === null || p.end_date >= manadGrans.from))
      .map((p) => ({ plan: p, namn: deltagarEtikett(p, lage.namn, kollegor) }))
      .sort((a, b) => a.namn.localeCompare(b.namn, 'sv') || a.plan.start_date.localeCompare(b.plan.start_date))
    : []
  const valdManadPlan = planerIManad.find((x) => x.plan.id === manadPlan) ?? null

  // AIX12: texten visas här innan den kan följa med i PDF:en.
  const [medRedogorelse, setMedRedogorelse] = useState(true)
  const redogorelse = useFaktaredogorelse(valdManadPlan?.plan ?? null, manad)

  const laddaNerManad = async (format: 'pdf' | 'csv' = 'pdf') => {
    if (!valdManadPlan) return
    setManadLaddar(true)
    setManadFel(null)
    try {
      await laddaNerManadsunderlag({ plan: valdManadPlan.plan, ym: manad, participantName: valdManadPlan.namn, format, medRedogorelse: format === 'pdf' && medRedogorelse })
    } catch (err) {
      setManadFel(err instanceof Error ? `Månadsunderlaget kunde inte tas fram: ${err.message}` : 'Månadsunderlaget kunde inte tas fram.')
    } finally {
      setManadLaddar(false)
    }
  }

  return (
    <Card className="p-5 space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h3 className="font-semibold text-stone-900 dark:text-stone-100">Aktivitetskravet — kvartalsunderlag till IVO</h3>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Anvisade planer, ogiltig frånvaro och lämnat underlag, per försörjningshinder.
          </p>
          <OmfangRad omfang={omfang} orgNamn={orgNamn} />
        </div>
        <FileText className="w-5 h-5 text-stone-500 dark:text-stone-400" aria-hidden="true" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
        <Select
          id="ivo-ar"
          label="År"
          options={arAlternativ}
          value={String(val.ar)}
          onChange={(e) => setVal((v) => ({ ...v, ar: Number(e.target.value) }))}
        />
        <Select
          id="ivo-kvartal"
          label="Kvartal"
          options={[1, 2, 3, 4].map((k) => ({ value: String(k), label: `Q${k}` }))}
          value={String(val.kvartal)}
          onChange={(e) => setVal((v) => ({ ...v, kvartal: Number(e.target.value) as Kvartal }))}
        />
        <p className="text-sm text-stone-500 dark:text-stone-400 sm:col-span-2">
          {langtDatum(from)} – {langtDatum(to)}
        </p>
      </div>

      {lage.status === 'laddar' && <LoadingState message="Räknar underlaget…" size="sm" />}
      {lage.status === 'fel' && (
        <ErrorState title="Underlaget kunde inte hämtas" message={lage.fel} onRetry={() => { setLage({ status: 'laddar' }); setOmgang((n) => n + 1) }} />
      )}

      {lage.status === 'klart' && underlag && (
        <>
          {underlag.summa.antal_anvisade === 0 ? (
            <p className="text-sm text-stone-600 dark:text-stone-300" role="status">
              Inga anvisade planer i kvartalet — underlaget visar <span aria-hidden="true">—</span><span className="sr-only">inget värde</span>.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-stone-500 dark:text-stone-400 border-b border-stone-200 dark:border-stone-700">
                    <th className="py-2 pr-3 font-medium">Försörjningshinder</th>
                    <th className="py-2 px-3 font-medium text-right">Anvisade</th>
                    <th className="py-2 px-3 font-medium text-right">Med ogiltig frånvaro</th>
                    <th className="py-2 pl-3 font-medium text-right">Underlag lämnat</th>
                  </tr>
                </thead>
                <tbody>
                  {underlag.rader.filter((r) => r.antal_anvisade > 0).map((r) => (
                    <tr key={r.nyckel} className="border-b border-stone-100 dark:border-stone-800">
                      <td className="py-2 pr-3 text-stone-800 dark:text-stone-100">{r.etikett}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{r.antal_anvisade}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{r.antal_med_ogiltig_franvaro}</td>
                      <td className="py-2 pl-3 text-right tabular-nums">{r.antal_underlag_lamnat}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="py-2 pr-3">Summa</td>
                    <td className="py-2 px-3 text-right tabular-nums">{underlag.summa.antal_anvisade}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{underlag.summa.antal_med_ogiltig_franvaro}</td>
                    <td className="py-2 pl-3 text-right tabular-nums">{underlag.summa.antal_underlag_lamnat}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-prose">
              Underlaget är en räkning ur portalen. Beslut om nekande/nedsättning registreras i kommunens
              verksamhetssystem och rapporteras till IVO via deras e-tjänst (öppnar januari 2027). Det finns inget API
              mot IVO eller Arbetsförmedlingen.
            </p>
            <Button size="sm" variant="outline" onClick={laddaNer} disabled={underlag.summa.antal_anvisade === 0}>
              <Download className="w-4 h-4 mr-1.5" aria-hidden="true" />
              Ladda ner som TSV
            </Button>
          </div>

          <section aria-labelledby="manadsunderlag-rubrik" className="border-t border-stone-200 dark:border-stone-700 pt-4 space-y-3">
            <h4 id="manadsunderlag-rubrik" className="font-semibold text-stone-900 dark:text-stone-100">
              Månadsunderlag per stödmånad
            </h4>
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-prose">
              Stödet prövas per kalendermånad. Underlaget visar den valda månaden för en deltagare: vecka för vecka med
              veckonummer, och varje pass med utfall, intyg, anteckning och deltagarens förklaring. En PDF att lämna till
              handläggaren — inget skickas härifrån.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <Select
                id="manadsunderlag-manad"
                label="Stödmånad"
                options={manader}
                value={manad}
                onChange={(e) => { setManad(e.target.value); setManadPlan(''); setManadFel(null) }}
              />
              <Select
                id="manadsunderlag-deltagare"
                label="Deltagare"
                options={[
                  { value: '', label: planerIManad.length === 0 ? 'Ingen plan i månaden' : 'Välj deltagare' },
                  ...planerIManad.map((x) => ({ value: x.plan.id, label: `${x.namn} · plan från ${langtDatum(x.plan.start_date)}` })),
                ]}
                value={manadPlan}
                onChange={(e) => { setManadPlan(e.target.value); setManadFel(null) }}
                disabled={planerIManad.length === 0}
              />
              <Button size="sm" variant="outline" onClick={() => void laddaNerManad()} disabled={!valdManadPlan || manadLaddar || (medRedogorelse && !redogorelse.meningar)}>
                <Download className="w-4 h-4 mr-1.5" aria-hidden="true" />
                {manadLaddar ? 'Tar fram…' : 'Ladda ner månadsunderlag (PDF)'}
              </Button>
              {/* KF3: samma rader som fil, för kommunens eget system eller kalkylark. */}
              <Button size="sm" variant="ghost" onClick={() => void laddaNerManad('csv')} disabled={!valdManadPlan || manadLaddar}>
                Som CSV
              </Button>
            </div>
            {valdManadPlan && (
              <FaktaredogorelseVal ym={manad} redogorelse={redogorelse} med={medRedogorelse} onMed={setMedRedogorelse} />
            )}
            {manadFel && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{manadFel}</p>}
          </section>

          <section aria-labelledby="af-checklista-rubrik" className="border-t border-stone-200 dark:border-stone-700 pt-4 space-y-2">
            <h4 id="af-checklista-rubrik" className="font-semibold text-stone-900 dark:text-stone-100">
              AF-checklista: anvisning registrerad i Mina sidor för kommuner
            </h4>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Kommunen ska registrera varje anvisning hos Arbetsförmedlingen. Bocken sparas på planen med dagens datum — inget API finns, registreringen görs för hand.
            </p>
            {afFel && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{afFel}</p>}
            {aktivaPlaner.length === 0 ? (
              <p className="text-sm text-stone-600 dark:text-stone-300">Inga aktiva planer att registrera.</p>
            ) : (
              <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                {aktivaPlaner.map((p) => {
                  const namn = deltagarEtikett(p, lage.namn, kollegor)
                  const bockad = p.af_registered_at != null
                  return (
                    <li key={p.id} className="py-2 flex items-center gap-3">
                      <input
                        id={`af-${p.id}`}
                        type="checkbox"
                        className="w-5 h-5 rounded border-stone-300 text-[var(--c-solid)] focus:ring-[var(--c-solid)]"
                        checked={bockad}
                        disabled={afSparar === p.id}
                        onChange={async (e) => {
                          const datum = e.target.checked ? lokaltIdag() : null
                          setAfSparar(p.id); setAfFel(null)
                          try {
                            const uppdaterad = await aktivitetsplanApi.update(p.id, { af_registered_at: datum })
                            setLage((prev) => prev.status === 'klart'
                              ? { ...prev, plans: prev.plans.map((x) => (x.id === p.id ? { ...x, af_registered_at: uppdaterad.af_registered_at } : x)) }
                              : prev)
                          } catch (err) {
                            setAfFel(err instanceof Error ? err.message : 'AF-registreringen kunde inte sparas.')
                          } finally {
                            setAfSparar(null)
                          }
                        }}
                      />
                      <label htmlFor={`af-${p.id}`} className="flex-1 text-sm text-stone-800 dark:text-stone-100">
                        {namn}
                        <span className="text-stone-500 dark:text-stone-400"> · plan från {langtDatum(p.start_date)}</span>
                        {bockad && <span className="text-emerald-700 dark:text-emerald-300"> · Registrerad {langtDatum(p.af_registered_at as string)}</span>}
                      </label>
                      {bockad && <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </Card>
  )
}
