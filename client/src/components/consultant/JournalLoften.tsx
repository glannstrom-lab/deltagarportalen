/**
 * Förslag ur journalen (AIX19): löften med datum, som konsulenten kan lägga i
 * sin kalender med ett klick. Visas bara för anteckningar som redan är hämtade
 * (de 20 senaste), aldrig för "Oro". Konsulentvyn översätts inte (DESIGN.md §2).
 */
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { formatLocalDate } from '@/services/aktivitetSchema'
import { forslagUrJournalen, type Forslag } from './journalForslag'
import { hamtaSparadeLoften, sparaLofte, LOFTE_KLOCKSLAG } from './journalLoftenApi'
import type { JournalEntry } from './ParticipantJournal'

const dagText = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d).toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function JournalLoften({ entries, participantName }: { entries: readonly JournalEntry[]; participantName: string }) {
  const forslag = useMemo(() => forslagUrJournalen(entries, participantName, new Date()), [entries, participantName])
  const datum = forslag.map((f) => f.datum).join(',')
  const [sparade, setSparade] = useState<{ lage: 'laddar' | 'klart' | 'fel'; nycklar: Set<string> }>({ lage: 'laddar', nycklar: new Set() })
  const [sparar, setSparar] = useState<string | null>(null)
  const [sparfel, setSparfel] = useState<string | null>(null)

  useEffect(() => {
    if (!datum) return
    let aktiv = true
    hamtaSparadeLoften(datum.split(','))
      .then((nycklar) => { if (aktiv) setSparade((s) => ({ lage: 'klart', nycklar: new Set([...s.nycklar, ...nycklar]) })) })
      .catch(() => { if (aktiv) setSparade((s) => ({ ...s, lage: 'fel' })) })
    return () => { aktiv = false }
  }, [datum])

  if (forslag.length === 0) return null

  const laggTill = async (f: Forslag) => {
    setSparar(f.id)
    setSparfel(null)
    try {
      await sparaLofte(f, participantName, f.antecknad)
      setSparade((s) => ({ ...s, nycklar: new Set([...s.nycklar, f.nyckel]) }))
    } catch (err) {
      console.error('Löftet kunde inte läggas i kalendern:', err)
      setSparfel(f.id)
    } finally {
      setSparar(null)
    }
  }

  const idag = formatLocalDate(new Date())

  return (
    <section aria-labelledby="journal-loften-rubrik" className="p-4 sm:p-6 border-b border-[var(--j-linje)]">
      <h4 id="journal-loften-rubrik" className="m-0 text-sm font-bold text-[var(--j-blak)]">Löften i journalen</h4>
      <p className="m-0 mt-1 text-xs text-[var(--j-blak-3)]">
        Hittade i de senaste anteckningarna. Kontrollera datumet. Inget sparas förrän du klickar. Uppgiften hamnar
        kl. {LOFTE_KLOCKSLAG} i <a href="#/calendar" className="underline">din kalender</a>, som bara du ser.
        Där står vem det gäller och vilken anteckning, inte vad som står i den.
      </p>
      {sparade.lage === 'fel' && (
        <p role="alert" className="m-0 mt-2 text-xs text-[var(--s-ogiltig-text)]">
          Det gick inte att kontrollera vad som redan finns i kalendern.
        </p>
      )}
      <ul className="m-0 mt-3 p-0 list-none grid gap-3">
        {forslag.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[var(--j-r-m)] border border-[var(--j-linje-2)]">
            <div className="min-w-0 flex-1 basis-60">
              <p className="m-0 text-sm font-medium text-[var(--j-blak)]">
                {dagText(f.datum)}
                {f.datum < idag && ' — datumet har passerat'}
              </p>
              <p className="m-0 text-sm text-[var(--j-blak-2)] break-words">{f.mening}</p>
              <p className="m-0 text-xs text-[var(--j-blak-3)]">
                Räknat från ”{f.uttryck}” i anteckningen {f.antecknad}.
              </p>
              {sparfel === f.id && (
                <p role="alert" className="m-0 text-xs text-[var(--s-ogiltig-text)]">Kunde inte sparas. Försök igen.</p>
              )}
            </div>
            {sparade.nycklar.has(f.nyckel) ? (
              <p role="status" className="m-0 text-sm text-[var(--j-blak-2)]">Finns i din kalender</p>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => void laggTill(f)}
                isLoading={sparar === f.id}
                disabled={sparade.lage === 'laddar' || sparar !== null}
                aria-label={`Lägg i min kalender: ${f.mening} (${dagText(f.datum)})`}
              >
                Lägg i min kalender
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
