/** Presentationstexten i ForeslaDialog med utkast-knappen och dess besked (AIX20). */

import { Button } from '@/components/ui/Button'
import { DELNINGSFALT_ETIKETT } from './delningsfaltEtiketter'
import type { FaltNyckel } from './presentationsutkast'
import type { usePresentationstext } from './usePresentationstext'

const TOMT_BESKED: Record<FaltNyckel, string> = {
  show_contact: 'ingen ort finns i profilen.',
  show_summary: 'ingen egen sammanfattning finns i CV:t.',
  show_skills: 'inga kompetenser kunde läsas här. Det kan bero på att konsulentvyn saknar behörighet till dem.',
  show_experience: 'ingen arbetslivserfarenhet kunde läsas ur CV:t.',
  show_education: 'ingen utbildning kunde läsas ur CV:t.',
}

interface Props {
  deltagarNamn: string
  harKryss: boolean
  p: ReturnType<typeof usePresentationstext>
}

export function PresentationsFalt({ deltagarNamn, harKryss, p }: Props) {
  const inaktuell = p.inaktuella.length > 0
  return (
    <div className="space-y-2">
      <label className="block">
        <span className="block text-xs font-medium text-stone-600 mb-1">Din presentation av {deltagarNamn}</span>
        <textarea
          rows={6}
          value={p.text}
          onChange={(e) => p.skriv(e.target.value)}
          placeholder="Varför passar den här personen för just den här platsen?"
          aria-describedby="presentation-hjalp"
          aria-invalid={inaktuell && !p.bekraftad}
          className="w-full px-3 py-2 rounded-lg border border-stone-200 text-sm"
        />
      </label>
      <p id="presentation-hjalp" className="text-[11px] text-stone-500">
        AI används inte här. Du kan skriva själv eller få ett utkast ur de ikryssade uppgifterna. Deltagaren läser texten
        först, och företaget ser den precis som den står.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" className="min-h-[44px]" onClick={p.begarUtkast} disabled={!harKryss} isLoading={p.hamtar}>
          Skriv ett utkast
        </Button>
        {!harKryss && <span className="text-[11px] text-stone-500">Kryssa i minst en uppgift först.</span>}
      </div>

      {p.vantarPaJa && (
        <div role="alert" className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-sm text-amber-900 space-y-2">
          <p>Du har skrivit i texten. Ett nytt utkast ersätter den.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" className="min-h-[44px]" onClick={p.ersatt}>Ersätt min text</Button>
            <Button type="button" size="sm" variant="ghost" className="min-h-[44px]" onClick={p.behall}>Behåll den</Button>
          </div>
        </div>
      )}

      {inaktuell && (
        <div role="status" className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-sm text-amber-900 space-y-2">
          <p>
            <strong>Texten är inaktuell.</strong> Den byggde på {p.inaktuella.map((k) => DELNINGSFALT_ETIKETT[k].rubrik).join(', ')},
            som inte längre är ikryssat. Ta bort de uppgifterna ur texten, eller skriv ett nytt utkast.
          </p>
          <label className="flex items-center gap-2 min-h-[44px] cursor-pointer">
            <input type="checkbox" checked={p.bekraftad} onChange={(e) => p.bekrafta(e.target.checked)} className="w-4 h-4 accent-stone-700" />
            <span>Jag har gått igenom texten och tagit bort dem</span>
          </label>
        </div>
      )}

      {p.nyaKryss && (
        <p role="status" className="text-sm text-stone-700">
          Du har kryssat i mer sedan utkastet skrevs. Välj ”Skriv ett utkast” för att få med det.
        </p>
      )}

      {p.tomma.length > 0 && (
        <ul role="status" className="text-sm text-stone-700 space-y-1">
          {p.tomma.map((k) => (
            <li key={k}>— {DELNINGSFALT_ETIKETT[k].rubrik}: {TOMT_BESKED[k]}</li>
          ))}
        </ul>
      )}

      {p.hamtfel && (
        <p role="alert" className="text-sm text-rose-800">Uppgifterna kunde inte hämtas. Texten är oförändrad.</p>
      )}
    </div>
  )
}
