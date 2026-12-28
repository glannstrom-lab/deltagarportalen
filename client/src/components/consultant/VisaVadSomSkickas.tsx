/**
 * AIX14: "Visa vad som skickas". Utfällbar del som, före anropet, visar det
 * som lämnar webbläsaren. Texten byggs av `forhandsvisaAiKropp`, samma väg som
 * `callAI` använder (maskering, grindar, serialisering), så den kan inte glida
 * isär från det som faktiskt skickas.
 *
 * Anroparen äger underlaget: medan rutan är öppen ska samma underlag skickas
 * som visas. `onStang` säger när det får glömmas.
 *
 * Konsulentvyn översätts inte (DESIGN.md §2).
 */
import { useId, useState } from 'react'
import { forhandsvisaAiKropp } from '@/services/aiApi'

export const SERVERNS_DEL =
  'Servern lägger till sina egna instruktioner till AI:n och maskerar personuppgifter en gång till innan texten går vidare.'

type Lage =
  | { status: 'laddar' }
  | { status: 'tomt' }
  | { status: 'fel'; text: string }
  | { status: 'klart'; text: string }

interface Props {
  funktion: string
  /** null = det finns inget underlag att skicka. */
  hamtaData: () => Promise<Record<string, unknown> | null>
  onStang: () => void
}

export function VisaVadSomSkickas({ funktion, hamtaData, onStang }: Props) {
  const [oppen, setOppen] = useState(false)
  const [lage, setLage] = useState<Lage>({ status: 'laddar' })
  const id = useId()

  const visa = async () => {
    setLage({ status: 'laddar' })
    try {
      const data = await hamtaData()
      if (!data) { setLage({ status: 'tomt' }); return }
      const kropp = await forhandsvisaAiKropp(funktion, data)
      // Samma innehåll som skickas, bara indraget så att det går att läsa.
      setLage({ status: 'klart', text: JSON.stringify(JSON.parse(kropp), null, 2) })
    } catch (err) {
      console.error('Förhandsvisningen kunde inte skapas:', err)
      onStang()
      setLage({ status: 'fel', text: 'Det gick inte att visa vad som skickas. Fäll ihop och försök igen.' })
    }
  }

  const vaxla = () => {
    if (oppen) {
      setOppen(false)
      onStang()
    } else {
      setOppen(true)
      void visa()
    }
  }

  return (
    <div className="grid gap-2 text-sm">
      <button
        type="button"
        aria-expanded={oppen}
        aria-controls={id}
        onClick={vaxla}
        className="justify-self-start underline underline-offset-2 font-medium text-stone-700 dark:text-stone-200 py-1"
      >
        {oppen ? 'Dölj vad som skickas' : 'Visa vad som skickas'}
      </button>
      <div id={id} hidden={!oppen} className="grid gap-2">
        {oppen && lage.status === 'laddar' && <p className="m-0" role="status">Hämtar underlaget …</p>}
        {oppen && lage.status === 'tomt' && <p className="m-0" role="status">Det finns inget underlag att skicka.</p>}
        {oppen && lage.status === 'fel' && <p className="m-0" role="alert">{lage.text}</p>}
        {oppen && lage.status === 'klart' && (
          <>
            <pre
              tabIndex={0}
              aria-label="Det som skickas"
              data-testid="skickad-text"
              className="m-0 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 p-3 text-xs text-stone-800 dark:text-stone-200"
            >
              {lage.text}
            </pre>
            <p className="m-0 text-xs text-stone-600 dark:text-stone-300">
              Det här skickas nästa gång du trycker på knappen. {SERVERNS_DEL}
            </p>
          </>
        )}
      </div>
    </div>
  )
}
