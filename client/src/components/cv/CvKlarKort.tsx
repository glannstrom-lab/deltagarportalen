/**
 * Kortet efter en lyckad CV-export (RT1 + RT2, 2026-12-27): se jobb som
 * yrket, skriva ett brev, eller få nya annonser på mejl. Går att stänga.
 *
 * Komponenten ska vara monterad även när kortet inte syns: statusregionen
 * måste finnas innan texten kommer för att en skärmläsare ska läsa den.
 * Fokus flyttas aldrig. Ingen bevakning skapas utan ett uttryckligt klick.
 */
import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { X } from '@/components/ui/icons'
import { supabase } from '@/lib/supabase'
import { anvandareFranSession } from '@/lib/anvandareFranSession'
import { jobAlertsApi, type JobAlert } from '@/services/jobsApi'
import { JOB_ALERTS_KEY } from '@/hooks/useJobAlerts'
import { AF_REGIONS } from '@/data/afRegions'
import { cn } from '@/lib/utils'

interface Props {
  visa: boolean
  /** Yrkestiteln i CV:t. Tom = ingen titel, och då hittas ingen på. */
  titel?: string | null
  typ?: 'nedladdat' | 'sparat'
  onStang: () => void
  className?: string
}

type Lage = 'stangd' | 'formular' | 'sparar' | 'sparad' | 'finns' | 'pausad' | 'fel'

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

/** Samma sökning = samma yrke och län, utan andra avgränsningar. */
function sammaBevakning(a: JobAlert, yrke: string, lan: string): boolean {
  return norm(a.query) === norm(yrke) && (a.region ?? '') === lan &&
    !a.municipality && !a.employment_type && !a.remote
}

export function CvKlarKort({ visa, titel, typ = 'nedladdat', onStang, className }: Props) {
  const { t } = useTranslation()
  const rubrik = typ === 'sparat'
    ? t('cvKlar.rubrikSparat', 'Ditt CV är sparat')
    : t('cvKlar.rubrikNedladdat', 'Ditt CV är nedladdat')

  return (
    <>
      <p role="status" className="sr-only">
        {visa ? `${rubrik}. ${t('cvKlar.annons', 'Förslag på vad du kan göra sedan finns nedanför.')}` : ''}
      </p>
      {visa && <Kort rubrik={rubrik} titel={titel?.trim() ?? ''} onStang={onStang} className={className} />}
    </>
  )
}

function Kort({ rubrik, titel, onStang, className }: {
  rubrik: string
  titel: string
  onStang: () => void
  className?: string
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const id = useId()
  const [lage, setLage] = useState<Lage>('stangd')
  const [yrke, setYrke] = useState(titel)
  const [lan, setLan] = useState('')
  const [mejlAv, setMejlAv] = useState(false)

  const jobbTill = titel ? `/job-search?q=${encodeURIComponent(titel)}` : '/job-search'

  const oppna = async () => {
    setLage('formular')
    // Samma brytare som mejljobbet läser (api/job-alerts.js): bara ett
    // uttryckligt nej stoppar mejlen.
    try {
      const { data: { user } } = await anvandareFranSession()
      if (!user) return
      const { data } = await supabase
        .from('user_preferences')
        .select('email_notifications')
        .eq('user_id', user.id)
        .maybeSingle()
      setMejlAv(data?.email_notifications === false)
    } catch {
      setMejlAv(false)
    }
  }

  const spara = async (e: React.FormEvent) => {
    e.preventDefault()
    const sokord = yrke.trim()
    if (!sokord || lage === 'sparar') return
    setLage('sparar')
    try {
      const befintlig = (await jobAlertsApi.getAll()).filter((a) => sammaBevakning(a, sokord, lan))
      if (befintlig.length > 0) {
        setLage(befintlig.some((a) => a.is_active) ? 'finns' : 'pausad')
        return
      }
      // Länet sparas som i jobbsöket och Bevakningar; mejljobbet översätter det.
      const lanNamn = AF_REGIONS.find((r) => r.code === lan)?.name
      await jobAlertsApi.create({
        name: [sokord, lanNamn].filter(Boolean).join(' · ').slice(0, 100),
        query: sokord,
        region: lan || undefined,
      })
      void queryClient.invalidateQueries({ queryKey: JOB_ALERTS_KEY })
      setLage('sparad')
    } catch (err) {
      console.error('Kunde inte skapa bevakningen:', err)
      setLage('fel')
    }
  }

  const visaFormular = lage === 'formular' || lage === 'sparar' || lage === 'fel'
  const klartSvar = lage === 'sparad' || lage === 'finns' || lage === 'pausad'
  const sekundar = 'inline-flex items-center min-h-11 rounded-xl px-4 text-sm font-semibold text-[var(--c-text)] ring-1 ring-[var(--c-accent)] bg-white dark:bg-stone-900 hover:bg-[var(--c-bg)]'
  const primar = 'inline-flex items-center min-h-11 rounded-xl px-4 text-sm font-semibold bg-[var(--c-solid)] text-[var(--c-on-solid)] hover:brightness-110 disabled:opacity-60'
  const falt = 'w-full min-h-11 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-600 text-sm bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100'

  return (
    <section
      aria-labelledby={`${id}-rubrik`}
      data-testid="cv-klar-kort"
      className={cn('rounded-xl border border-[var(--c-accent)] bg-[var(--c-bg)] dark:bg-stone-900 p-5', className)}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 id={`${id}-rubrik`} className="font-semibold text-stone-900 dark:text-stone-100">{rubrik}</h3>
        <button
          type="button"
          onClick={onStang}
          aria-label={t('cvKlar.stang', 'Stäng förslaget')}
          className="-mt-2 -mr-2 grid place-items-center w-11 h-11 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-white dark:hover:bg-stone-800"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 text-sm text-stone-700 dark:text-stone-300">
        {t('cvKlar.fraga', 'Vill du gå vidare? Välj det som passar, eller stäng.')}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <Link to={jobbTill} className={primar}>
          {titel
            ? t('cvKlar.seJobbSom', 'Se jobb som {{titel}}', { titel })
            : t('cvKlar.seJobb', 'Se lediga jobb')}
        </Link>
        <Link to="/cover-letter" className={sekundar}>
          {t('cvKlar.brev', 'Skriv ett personligt brev')}
        </Link>
        {lage === 'stangd' && (
          <button type="button" onClick={oppna} className={sekundar}>
            {titel
              ? t('cvKlar.mejlaSom', 'Mejla mig nya jobb som {{titel}}', { titel })
              : t('cvKlar.mejla', 'Mejla mig nya jobb')}
          </button>
        )}
      </div>

      {mejlAv && lage !== 'stangd' && (
        <p className="mt-3 text-sm text-stone-900 dark:text-stone-100">
          {t('cvKlar.mejlAv', 'Du har stängt av mejl i inställningarna. Bevakningen sparas, men inga mejl kommer förrän du slår på dem.')}{' '}
          <Link to="/settings" className="font-medium underline underline-offset-2">
            {t('cvKlar.installningar', 'Öppna inställningar')}
          </Link>
        </p>
      )}

      {visaFormular && (
        <form onSubmit={spara} className="mt-4 space-y-3">
          <div>
            <label htmlFor={`${id}-yrke`} className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1">
              {t('cvKlar.yrke', 'Yrke eller sökord')}
            </label>
            <input id={`${id}-yrke`} value={yrke} onChange={(e) => setYrke(e.target.value)} required className={falt} />
          </div>
          <div>
            <label htmlFor={`${id}-lan`} className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1">
              {t('cvKlar.ort', 'Var vill du jobba?')}
            </label>
            <select id={`${id}-lan`} value={lan} onChange={(e) => setLan(e.target.value)} className={falt}>
              <option value="">{t('cvKlar.helaSverige', 'Hela Sverige')}</option>
              {AF_REGIONS.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
            </select>
          </div>
          {!mejlAv && (
            <p className="text-sm text-stone-700 dark:text-stone-300">
              {t('cvKlar.hurOfta', 'Du får ett mejl på morgonen de dagar det finns nya annonser. Du kan stänga av det när du vill.')}
            </p>
          )}
          {lage === 'fel' && (
            <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
              {t('cvKlar.fel', 'Bevakningen kunde inte sparas. Försök igen om en stund.')}
            </p>
          )}
          <button type="submit" disabled={lage === 'sparar' || !yrke.trim()} className={primar}>
            {lage === 'sparar' ? t('cvKlar.sparar', 'Sparar…') : t('cvKlar.skapa', 'Skapa bevakning')}
          </button>
        </form>
      )}

      <p role="status" className={klartSvar ? 'mt-3 text-sm text-stone-900 dark:text-stone-100' : 'sr-only'}>
        {lage === 'sparad' && t('cvKlar.sparad', 'Bevakningen är sparad.')}
        {lage === 'finns' && t('cvKlar.finns', 'Du bevakar redan den här sökningen.')}
        {lage === 'pausad' && t('cvKlar.pausad', 'Du har redan den här bevakningen, men den är pausad.')}
        {klartSvar && (
          <>
            {' '}
            <Link to="/job-search/alerts" className="font-medium underline underline-offset-2">
              {t('cvKlar.visaBevakningar', 'Se dina bevakningar')}
            </Link>
          </>
        )}
      </p>
    </section>
  )
}
