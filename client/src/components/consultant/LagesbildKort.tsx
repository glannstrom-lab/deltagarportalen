/**
 * KF6 (2026-10-18): "Läget just nu" — en AI-sammanfattning av deltagaren för
 * konsulenten inför möte eller överlämning. Workbusters motsvarighet heter
 * deltagarprofil; Jobins version säger var varje påstående kommer ifrån.
 *
 * Inget sparas. Lägesbilden är ett arbetsstöd i stunden, inte en journalrad —
 * vill konsulenten behålla något skriver hon det själv i journalen.
 *
 * Plan, närvaro och nästa möte räknas av portalen och visas som vanliga rader,
 * utan AI. AI:n får bara journal, mål och nästa möte: b2b-sidan lovar "ingen AI
 * i kedjan schema, närvaro och underlag". Underlaget minimeras i
 * `lagesbildUnderlag.ts` (inga CONCERN-anteckningar, inget namn). Servern grindar
 * på personalroll och organisationens AI-brytare (`konsulent-lagesbild` i
 * AI_ENABLED_EXEMPT_FUNCTIONS, client/api/ai.js).
 *
 * Konsulentvyn är inte översatt (DESIGN.md §2), därav svensk text direkt.
 */
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { SpaltYta } from '@/components/consultant/SpaltYta'
import { supabase } from '@/lib/supabase'
import { anvandareFranSession } from '@/lib/anvandareFranSession'
import { callAI, AiConsentRequiredError } from '@/services/aiApi'
import { formatLocalDate } from '@/services/aktivitetSchema'
import { byggLagesbildAiUnderlag, byggLagesbildFakta, harUnderlag, type LagesbildFakta } from './lagesbildUnderlag'
import { VisaVadSomSkickas } from './VisaVadSomSkickas'

type Lage =
  | { status: 'vila' }
  | { status: 'laddar' }
  | { status: 'tomt' }
  | { status: 'fel'; text: string }
  | { status: 'klart'; text: string; tid: string }

const dygnSedan = (n: number) => new Date(Date.now() - n * 86_400_000)

const motenFranIdag = (participantId: string, idag: string) =>
  supabase.from('consultant_meetings').select('scheduled_at, status')
    .eq('participant_id', participantId).gte('scheduled_at', `${idag}T00:00:00`).order('scheduled_at').limit(5)

/** Plan, närvaro och nästa möte. Stannar i portalen. */
async function hamtaFakta(participantId: string): Promise<LagesbildFakta> {
  const idag = formatLocalDate(new Date())
  const [plan, moten] = await Promise.all([
    supabase.from('activity_plans').select('id, status, start_date, end_date, weekly_hours_target, template_name')
      .eq('participant_id', participantId).eq('status', 'active').order('start_date', { ascending: false }).limit(1),
    motenFranIdag(participantId, idag),
  ])
  // Ett läsfel är inte tom data.
  if (plan.error) throw plan.error
  if (moten.error) throw moten.error

  const aktivPlan = plan.data?.[0] ?? null
  const pass = aktivPlan
    ? await supabase.from('activity_sessions').select('date, attendance')
        .eq('plan_id', aktivPlan.id).gte('date', formatLocalDate(dygnSedan(28))).order('date')
    : { data: [], error: null }
  if (pass.error) throw pass.error

  return byggLagesbildFakta({ idag, plan: aktivPlan, pass: pass.data ?? [], moten: moten.data ?? [] })
}

/** Läser och minimerar underlaget till AI:n. null = det finns inget att sammanfatta. */
async function byggAnrop(participantId: string): Promise<Record<string, unknown> | null> {
  const { data: { user } } = await anvandareFranSession()
  if (!user) throw new Error('Inte inloggad')
  const idag = formatLocalDate(new Date())

  const [journal, mal, moten] = await Promise.all([
    supabase.from('consultant_journal').select('content, category, created_at')
      .eq('participant_id', participantId).gte('created_at', dygnSedan(30).toISOString()).order('created_at', { ascending: false }).limit(40),
    supabase.from('consultant_goals').select('title, status, deadline').eq('participant_id', participantId),
    motenFranIdag(participantId, idag),
  ])
  // Ett läsfel är inte tom data: hellre ett fel än en lägesbild som påstår att inget hänt.
  const forstaFel = [journal, mal, moten].find((r) => r.error)?.error
  if (forstaFel) throw forstaFel

  const underlag = byggLagesbildAiUnderlag({ idag, journal: journal.data ?? [], mal: mal.data ?? [], moten: moten.data ?? [] })
  return harUnderlag(underlag) ? { underlag } : null
}

type FaktaLage = { status: 'laddar' } | { status: 'fel' } | { status: 'klart'; fakta: LagesbildFakta }

function faktaRader({ plan, narvaro: n, nastaMote }: LagesbildFakta): Array<[string, string]> {
  const planText = plan
    ? [
        plan.start ? `från ${plan.start}` : 'startdatum saknas',
        plan.slut ? `till ${plan.slut}` : null,
        typeof plan.timmarPerVecka === 'number' ? `mål ${plan.timmarPerVecka} h/vecka` : null,
        plan.mall,
      ].filter(Boolean).join(', ')
    : 'Ingen aktiv plan'
  const passerade = n.narvarande + n.franvaro + n.ejMarkerat
  return [
    ['Aktivitetsplan', planText],
    [`Närvaro, ${n.dagar} dagar`, passerade > 0
      ? `${n.narvarande} närvarande, ${n.franvaro} frånvaro, ${n.ejMarkerat} ej markerade`
      : 'Inga pass att räkna'],
    ['Kommande pass', n.kommande > 0 ? String(n.kommande) : 'Inga inlagda'],
    ['Nästa möte', nastaMote ?? 'Inget bokat'],
  ]
}

function Fakta({ participantId }: { participantId: string }) {
  const [lage, setLage] = useState<FaktaLage>({ status: 'laddar' })

  const [forsok, setForsok] = useState(0)

  useEffect(() => {
    let aktiv = true
    hamtaFakta(participantId)
      .then((fakta) => { if (aktiv) setLage({ status: 'klart', fakta }) })
      .catch((err) => {
        console.error('Plan och närvaro kunde inte läsas:', err)
        if (aktiv) setLage({ status: 'fel' })
      })
    return () => { aktiv = false }
  }, [participantId, forsok])

  return (
    <div className="grid gap-1 text-sm" data-testid="lagesbild-fakta">
      <h4 className="m-0 font-medium">Plan och närvaro, räknat av portalen utan AI</h4>
      {lage.status === 'laddar' && <p className="m-0" role="status">Hämtar …</p>}
      {lage.status === 'fel' && (
        <div role="alert" className="grid gap-1 justify-items-start">
          <p className="m-0">Plan och närvaro kunde inte hämtas.</p>
          <Button ton="kvarter" variant="tertiary" onClick={() => { setLage({ status: 'laddar' }); setForsok((n) => n + 1) }}>Hämta igen</Button>
        </div>
      )}
      {lage.status === 'klart' && (
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3">
          {faktaRader(lage.fakta).map(([etikett, varde]) => (
            <div key={etikett} className="contents">
              <dt className="text-[var(--j-blak-3)]">{etikett}</dt>
              <dd className="m-0">{varde}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

export function LagesbildKort({ participantId }: { participantId: string }) {
  const [lage, setLage] = useState<Lage>({ status: 'vila' })
  // AIX14: medan "Visa vad som skickas" är öppet skickas just det underlaget.
  const visat = useRef<{ id: string; lofte: Promise<Record<string, unknown> | null> } | null>(null)

  const visaUnderlag = () => {
    const lofte = byggAnrop(participantId)
    visat.current = { id: participantId, lofte }
    return lofte
  }

  const hamta = async () => {
    setLage({ status: 'laddar' })
    try {
      const data = await (visat.current?.id === participantId ? visat.current.lofte : byggAnrop(participantId))
      if (!data) { setLage({ status: 'tomt' }); return }

      const svar = await callAI<string>('konsulent-lagesbild', data)
      const text = (svar as Record<string, unknown>)?.lagesbild
      if (typeof text !== 'string' || !text.trim()) throw new Error('Tomt svar från AI')
      setLage({ status: 'klart', text: text.trim(), tid: new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) })
    } catch (err) {
      console.error('Lägesbilden kunde inte skapas:', err)
      setLage({
        status: 'fel',
        text: err instanceof AiConsentRequiredError
          ? 'AI-funktionerna är avstängda för din organisation, eller så gick det inte att kontrollera inställningen just nu.'
          : 'Lägesbilden kunde inte skapas. Försök igen om en stund.',
      })
    }
  }

  return (
    <SpaltYta ikon="uppfoljning" rubrik="Läget just nu" testId="lagesbild">
      <Fakta key={participantId} participantId={participantId} />
      <h4 className="m-0 text-sm font-medium">AI-sammanfattning av journal och mål</h4>
      <VisaVadSomSkickas
        key={participantId}
        funktion="konsulent-lagesbild"
        hamtaData={visaUnderlag}
        onStang={() => { visat.current = null }}
      />
      {lage.status === 'vila' && (
        <div className="grid gap-2 text-sm">
          <p className="m-0 text-[var(--j-blak-3)]">
            En kort sammanfattning ur journal och mål inför ett möte eller en överlämning.
          </p>
          <Button ton="kvarter" variant="secondary" onClick={hamta}>Sammanfatta läget</Button>
        </div>
      )}
      {lage.status === 'laddar' && (
        <p className="m-0 flex items-center gap-2 text-sm" role="status">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Läser underlaget och sammanfattar …
        </p>
      )}
      {lage.status === 'tomt' && (
        <p className="m-0 text-sm">Det finns ingen journal från de senaste 30 dagarna och inga mål att sammanfatta.</p>
      )}
      {lage.status === 'fel' && (
        <div className="grid gap-2 text-sm" role="alert">
          <p className="m-0">{lage.text}</p>
          <Button ton="kvarter" variant="tertiary" onClick={hamta}>Försök igen</Button>
        </div>
      )}
      {lage.status === 'klart' && (
        <div className="grid gap-2 text-sm">
          <div className="whitespace-pre-wrap">{lage.text}</div>
          <p className="m-0 text-xs text-[var(--j-blak-3)]">
            AI-utkast kl. {lage.tid}, ur journalen de senaste 30 dagarna och målen. Kontrollera mot källorna innan du använder det. Sparas inte.
          </p>
          <Button ton="kvarter" variant="tertiary" onClick={hamta}>Sammanfatta igen</Button>
        </div>
      )}
    </SpaltYta>
  )
}
