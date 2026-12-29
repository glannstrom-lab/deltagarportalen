/**
 * Sök i journalen (AIX22). Träffar bland de visade anteckningarna leder dit;
 * äldre träffar visas i sin helhet här. Konsulentvyn översätts inte.
 */
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { journalTid, kontaktTid } from '@/services/journalSol'
import { hamtaHelaJournalen, markera, sokIAnteckningar, sokord, type SokResultat } from './journalSokRegler'
import type { JournalEntry } from './ParticipantJournal'

const KATEGORI = { GENERAL: 'Anteckning', PROGRESS: 'Framsteg', CONCERN: 'Oro', GOAL: 'Mål' } as const

export function Markerad({ text, ord }: { text: string; ord: readonly string[] }) {
  return (
    <>
      {markera(text, ord).map((d, i) =>
        d.traff
          ? <mark key={i} className="bg-[var(--s-vantar-bg)] text-[var(--s-vantar-text)] font-semibold rounded-sm">{d.text}</mark>
          : <span key={i}>{d.text}</span>,
      )}
    </>
  )
}

type Lage =
  | { status: 'vilar' }
  | { status: 'laddar' }
  | { status: 'fel' }
  | { status: 'klart'; fraga: string; resultat: SokResultat; underlag: readonly JournalEntry[] }

interface Props {
  entries: readonly JournalEntry[]
  onVisa: (id: string, ord: string[]) => void
  onRensa: () => void
}

export function JournalSok({ entries, onVisa, onRensa }: Props) {
  const [fraga, setFraga] = useState('')
  const [sparat, setLage] = useState<Lage>({ status: 'vilar' })
  // Har journalen ändrats sedan sökningen är träfflistan inte längre sann.
  const lage: Lage = sparat.status === 'klart' && sparat.underlag !== entries ? { status: 'vilar' } : sparat

  const sok = async (e?: FormEvent) => {
    e?.preventDefault()
    const sokt = fraga.trim()
    if (sokord(sokt).length === 0 || entries.length === 0) return
    setLage({ status: 'laddar' })
    onRensa()
    try {
      const alla = await hamtaHelaJournalen(entries[0].id)
      setLage({ status: 'klart', fraga: sokt, resultat: sokIAnteckningar(alla, sokt, new Set(entries.map((x) => x.id))), underlag: entries })
    } catch (err) {
      console.error('Journalen kunde inte sökas:', err)
      setLage({ status: 'fel' })
    }
  }

  const rensa = () => {
    setFraga('')
    setLage({ status: 'vilar' })
    onRensa()
  }

  return (
    <div className="p-4 sm:p-6 border-b border-[var(--j-linje)]">
      <form role="search" onSubmit={sok} className="flex flex-wrap items-end gap-2">
        <label className="flex-1 basis-48 text-sm text-[var(--j-blak-2)]">
          <span className="block mb-1">Sök i journalen</span>
          <input
            type="search"
            value={fraga}
            onChange={(e) => setFraga(e.target.value)}
            placeholder="Till exempel körkort"
            className="w-full min-h-11 px-3 border border-[var(--j-linje-2)] rounded-[var(--j-r-m)] bg-[var(--j-kort)] text-[var(--j-blak)] focus:outline-none focus:ring-2 focus:ring-[var(--c-solid)]"
          />
        </label>
        <Button type="submit" variant="outline" className="min-h-11" isLoading={lage.status === 'laddar'} disabled={sokord(fraga).length === 0}>
          Sök
        </Button>
        {lage.status !== 'vilar' && (
          <Button type="button" variant="ghost" className="min-h-11" onClick={rensa}>Rensa sökningen</Button>
        )}
      </form>

      <p role="status" className="m-0 mt-2 text-sm text-[var(--j-blak-2)]">
        {lage.status === 'laddar' && 'Söker …'}
        {lage.status === 'klart' && (
          <>
            {lage.resultat.traffar.length === 0
              ? `Inga träffar på ”${lage.fraga}” i ${lage.resultat.sokta} ${lage.resultat.sokta === 1 ? 'sökt anteckning' : 'sökta anteckningar'}.`
              : `${lage.resultat.traffar.length} ${lage.resultat.traffar.length === 1 ? 'träff' : 'träffar'} på ”${lage.fraga}”, av ${lage.resultat.sokta} ${lage.resultat.sokta === 1 ? 'sökt anteckning' : 'sökta anteckningar'}.`}
            {lage.resultat.utelamnadeOro > 0 &&
              ` Äldre anteckningar märkta Oro söks inte (${lage.resultat.utelamnadeOro} st).`}
          </>
        )}
      </p>
      {lage.status === 'fel' && (
        <p role="alert" className="m-0 mt-2 text-sm text-[var(--s-ogiltig-text)]">
          Sökningen gick inte att göra. <button type="button" className="underline min-h-11" onClick={() => void sok()}>Försök igen</button>
        </p>
      )}

      {lage.status === 'klart' && lage.resultat.traffar.length > 0 && (
        <ul aria-label="Sökträffar" className="m-0 mt-2 p-0 list-none grid gap-2 max-h-80 overflow-y-auto">
          {lage.resultat.traffar.map((t) => {
            const synlig = entries.some((x) => x.id === t.id)
            const ord = sokord(lage.fraga)
            return (
              <li key={t.id} className="p-3 rounded-[var(--j-r-m)] border border-[var(--j-linje-2)]">
                <p className="m-0 text-xs text-[var(--j-blak-3)]">
                  {journalTid(kontaktTid(t))} · {KATEGORI[t.category] ?? t.category}
                  {!synlig && ' · äldre än listan nedan'}
                </p>
                <p className="m-0 mt-1 text-sm text-[var(--j-blak)] whitespace-pre-wrap break-words">
                  <Markerad text={t.content} ord={ord} />
                </p>
                {synlig && (
                  <button
                    type="button"
                    className="min-h-11 text-sm underline text-[var(--c-text)] dark:text-[var(--c-solid)]"
                    aria-label={`Visa i journalen: anteckningen ${journalTid(kontaktTid(t))}`}
                    onClick={() => onVisa(t.id, ord)}
                  >
                    Visa i journalen
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
