/**
 * AIX15 — "Överlämningsblad" under Din organisation: en sida per egen
 * deltagare, förhandsvisning och PDF. Både den som lämnar (semester, byte) och
 * den som tar emot kan ta ut det — se services/overlamningsblad.ts om varför
 * chefen inte kan. Inget hämtas förrän sektionen öppnas.
 *
 * Konsulentvyn översätts inte (DESIGN.md §2).
 */
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Input'
import { LoadingState, ErrorState } from '@/components/ui/LoadingState'
import { useConsultantParticipants } from '@/pages/consultant/consultantParticipantsQuery'
import { hamtaBlad, INGET, KUNDE_INTE_LASAS, type Blad } from '@/services/overlamningsblad'
import { laddaNerOverlamningsblad } from '@/services/overlamningsbladPdf'

function namnAv(r: Record<string, unknown>): string {
  return [r.first_name, r.last_name].filter(Boolean).join(' ').trim() || String(r.email ?? '') || 'Namn saknas'
}

function Forhandsvisning({ blad }: { blad: Blad }) {
  const [sparar, setSparar] = useState(false)
  const [fel, setFel] = useState(false)
  const laddaNer = async () => {
    setSparar(true)
    setFel(false)
    try {
      await laddaNerOverlamningsblad(blad)
    } catch (e) {
      console.error('[overlamningsblad] pdf', e)
      setFel(true)
    } finally {
      setSparar(false)
    }
  }

  return (
    <article aria-label={`Överlämningsblad för ${blad.deltagare}`} className="space-y-3 rounded-xl border border-stone-200 dark:border-stone-700 p-4">
      <h5 className="font-semibold text-stone-900 dark:text-stone-100">{blad.deltagare}</h5>
      {blad.avsnitt.map((a) => (
        <section key={a.nyckel} data-testid={`blad-${a.nyckel}`} className="text-sm">
          <h6 className="font-medium text-stone-900 dark:text-stone-100">{a.rubrik}</h6>
          {a.status === 'fel' ? (
            <p role="alert" className="text-red-700 dark:text-red-300">{KUNDE_INTE_LASAS}</p>
          ) : a.rader.length === 0 ? (
            <p className="text-stone-600 dark:text-stone-300">{INGET}</p>
          ) : (
            <ul className="space-y-1">
              {a.rader.map((r, i) => (
                <li key={i} className="text-stone-800 dark:text-stone-200">
                  {r.text}
                  <span className="block text-xs text-stone-600 dark:text-stone-300">{r.kalla} {r.datum ?? '(datum saknas)'}</span>
                </li>
              ))}
            </ul>
          )}
          {a.not && <p className="text-xs text-stone-600 dark:text-stone-300">{a.not}</p>}
        </section>
      ))}
      <Button size="sm" onClick={() => void laddaNer()} disabled={sparar}>
        {sparar ? 'Skapar PDF…' : 'Ladda ner PDF'}
      </Button>
      {fel && <p role="alert" className="text-sm text-red-700 dark:text-red-300">PDF:en kunde inte skapas. Försök igen.</p>}
    </article>
  )
}

function Valjare() {
  const deltagare = useConsultantParticipants()
  const [vald, setVald] = useState('')
  const blad = useMutation({
    mutationFn: (id: string) => {
      const r = deltagare.data!.find((d) => d.participant_id === id)!
      return hamtaBlad(id, String(r.consultant_id), namnAv(r))
    },
  })

  if (deltagare.isError) {
    return <ErrorState title="Deltagarna kunde inte hämtas" message="Försök igen om en stund." onRetry={() => void deltagare.refetch()} />
  }
  if (!deltagare.data) return <LoadingState message="Hämtar dina deltagare…" />
  if (deltagare.data.length === 0) {
    return <p className="text-sm text-stone-600 dark:text-stone-300">Du har inga deltagare kopplade till dig. Bladet tas ut av den konsulent som har deltagaren.</p>
  }

  return (
    <div className="space-y-3">
      <Select
        id="overlamningsblad-deltagare"
        label="Deltagare"
        value={vald}
        fullWidth={false}
        onChange={(e) => {
          setVald(e.target.value)
          blad.reset()
          if (e.target.value) blad.mutate(e.target.value)
        }}
        options={[
          { value: '', label: 'Välj deltagare' },
          ...deltagare.data.map((d) => ({ value: d.participant_id, label: namnAv(d) })).sort((a, b) => a.label.localeCompare(b.label, 'sv')),
        ]}
      />
      {blad.isPending && <p role="status" className="text-sm text-stone-600 dark:text-stone-300">Hämtar underlaget…</p>}
      {blad.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{KUNDE_INTE_LASAS}</p>}
      {blad.data && vald && <Forhandsvisning key={vald} blad={blad.data} />}
    </div>
  )
}

export function OverlamningsbladSektion() {
  const [oppen, setOppen] = useState(false)
  return (
    <div className="pt-4 border-t border-stone-200 dark:border-stone-700 space-y-3">
      <div>
        <h4 className="font-semibold text-stone-900 dark:text-stone-100">Överlämningsblad</h4>
        <p className="text-sm text-stone-600 dark:text-stone-300">
          En sida per deltagare inför semester eller byte av konsulent: plan, kontakter, möten, mål och placering. Ingen hälsa och ingen journaltext.
        </p>
      </div>
      <Button size="sm" variant="ghost" aria-expanded={oppen} onClick={() => setOppen((o) => !o)}>
        {oppen ? 'Dölj' : 'Ta ut ett blad'}
      </Button>
      {oppen && <Valjare />}
    </div>
  )
}
