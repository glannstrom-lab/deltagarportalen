/**
 * BX2: säger vilka pass som föll på en röd dag och låter konsulenten ta med
 * dem. Delas av mall, veckoserie och praktikdagar. Svenska literaler:
 * konsulentvyn översätts inte (DESIGN.md §2).
 */
import { Checkbox } from '@/components/ui/Input'
import { kortDatum } from '../aktivitetEtiketter'

export function HelgdagsRuta({ id, datum, med, onChange }: {
  id: string
  /** Datumet för varje berört pass; flera pass kan ha samma datum. */
  datum: readonly string[]
  med: boolean
  onChange: (med: boolean) => void
}) {
  if (datum.length === 0) return null
  const dagar = [...new Set(datum)]
  const lista = dagar.slice(0, 6).map(kortDatum).join(', ') + (dagar.length > 6 ? ` och ${dagar.length - 6} dagar till` : '')
  return (
    <div className="rounded-xl border border-stone-200 dark:border-stone-700 p-4 space-y-2">
      <p role="status" className="text-sm text-stone-700 dark:text-stone-200">
        {datum.length} pass föll på helgdag ({lista}) och {med ? 'läggs in' : 'läggs inte in'}. Aftnar räknas som vardagar.
      </p>
      <Checkbox id={id} label="Lägg in passen på helgdagarna också" checked={med} onChange={(e) => onChange(e.target.checked)} />
    </div>
  )
}
