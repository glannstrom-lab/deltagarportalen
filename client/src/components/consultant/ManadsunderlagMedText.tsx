/**
 * ManadsunderlagMedText — AIX12: konsulenten ser faktaredogörelsen för en
 * stödmånad, väljer om den ska med och laddar ner månadsunderlaget.
 * Konsulentvyn: svenska literaler.
 */
import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Input'
import { notifications } from '@/lib/toast'
import type { ActivityPlan } from '@/services/aktivitetApi'
import { manadEtikett, manaderMellan } from '@/services/manadsunderlagText'
import { laddaNerManadsunderlag, type ManadsunderlagInput } from '@/services/manadsunderlagPdf'
import { FaktaredogorelseVal } from './FaktaredogorelseVal'
import { useFaktaredogorelse } from './useFaktaredogorelse'

interface Props {
  plan: ManadsunderlagInput['plan'] & Pick<ActivityPlan, 'org_id' | 'status'>
  /** Perioden vars månader går att välja, `YYYY-MM-DD`. */
  from: string
  to: string
  participantName?: string | null
}

export function ManadsunderlagMedText({ plan, from, to, participantName }: Props) {
  const rubrikId = useId()
  const manadId = useId()
  const manader = manaderMellan(from, to)
  const [ym, setYm] = useState(manader[0])
  const [med, setMed] = useState(true)
  const [laddar, setLaddar] = useState(false)

  const redogorelse = useFaktaredogorelse(plan, ym)

  const laddaNer = async () => {
    setLaddar(true)
    try {
      await laddaNerManadsunderlag({ plan, ym, participantName, medRedogorelse: med })
    } catch (err) {
      notifications.error(err instanceof Error ? `Månadsunderlaget kunde inte tas fram: ${err.message}` : 'Månadsunderlaget kunde inte tas fram.')
    } finally {
      setLaddar(false)
    }
  }

  return (
    <section aria-labelledby={rubrikId} className="space-y-3 border-t border-stone-200 dark:border-stone-700 pt-4">
      <h3 id={rubrikId} className="font-semibold text-stone-900 dark:text-stone-100">Månadsunderlag</h3>
      {manader.length > 1 && (
        <Select
          id={manadId}
          label="Stödmånad"
          value={ym}
          onChange={(e) => setYm(e.target.value)}
          options={manader.map((v) => ({ value: v, label: manadEtikett(v) }))}
        />
      )}
      <FaktaredogorelseVal ym={ym} redogorelse={redogorelse} med={med} onMed={setMed} />

      {/* Texten ska ha visats innan den kan följa med ut. */}
      <Button variant="outline" onClick={() => void laddaNer()} disabled={laddar || (med && !redogorelse.meningar)}>
        {laddar ? 'Skapar PDF…' : `Ladda ner månadsunderlag för ${manadEtikett(ym)} (PDF)`}
      </Button>
    </section>
  )
}
