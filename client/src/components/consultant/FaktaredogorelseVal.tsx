/**
 * FaktaredogorelseVal — AIX12: kryssrutan och texten för en stödmånad.
 *
 * Delas av rapportvyn (IvoUnderlagSektion) och dialogen där underlaget lämnas
 * (ManadsunderlagMedText). Texten ska ha visats innan den kan följa med ut, så
 * anroparen spärrar nedladdningen medan `redogorelse.meningar` är null.
 * Konsulentvyn: svenska literaler.
 */
import { useId } from 'react'
import { Button } from '@/components/ui/Button'
import { manadEtikett } from '@/services/manadsunderlagText'
import type { Faktaredogorelse } from './useFaktaredogorelse'

interface Props {
  ym: string
  redogorelse: Faktaredogorelse
  med: boolean
  onMed: (med: boolean) => void
}

export function FaktaredogorelseVal({ ym, redogorelse, med, onMed }: Props) {
  const kryssId = useId()
  return (
    <>
      <label htmlFor={kryssId} className="flex items-center gap-2 min-h-11 text-sm text-stone-800 dark:text-stone-200">
        <input id={kryssId} type="checkbox" className="h-5 w-5" checked={med} onChange={(e) => onMed(e.target.checked)} />
        Ta med faktaredogörelsen efter tabellerna
      </label>

      {med && (
        <div className="rounded-lg bg-stone-50 dark:bg-stone-800/60 p-3 text-sm max-h-60 overflow-y-auto" tabIndex={0} role="region" aria-label={`Faktaredogörelse för ${manadEtikett(ym)}`}>
          {redogorelse.fel ? (
            <div role="alert" className="space-y-2">
              <p className="text-stone-700 dark:text-stone-300">Passen kunde inte hämtas, så texten kan inte visas.</p>
              <Button variant="outline" onClick={redogorelse.forsokIgen}>Försök igen</Button>
            </div>
          ) : !redogorelse.meningar ? (
            <p role="status" className="text-stone-600 dark:text-stone-400">Hämtar passen…</p>
          ) : (
            <ul className="space-y-2">
              {redogorelse.meningar.map((m) => (
                <li key={m.text}>
                  <p className="text-stone-800 dark:text-stone-200">{m.text}</p>
                  <p className="text-xs text-stone-600 dark:text-stone-400">Källa: {m.kalla}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  )
}
