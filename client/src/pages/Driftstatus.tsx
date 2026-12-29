/**
 * Publik statussida (KC7 punkt 3).
 *
 * Visar läget just nu, inget annat. Ingen historik, upptid eller svarstid
 * mäts, så sidan lovar ingen. Den frågar en gång när den öppnas och sedan
 * bara när läsaren trycker på knappen. Ingen automatisk pollning.
 *
 * Två kontroller:
 *   webbplatsen  HEAD / mot samma origin. Service workern (public/sw.js) rör
 *                bara GET, så svaret kommer från nätet och inte ur cachen —
 *                att sidan syns bevisar ingenting.
 *   databasen,   edge-funktionen `health`. Anropet får INTE bära egna headers
 *   filerna      (apikey, Authorization): då skickar webbläsaren en preflight,
 *                och funktionen svarar 405 på OPTIONS.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ArrowLeft, CheckCircle, HelpCircle, Loader2, Mail } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { datumSprak } from '@/lib/datumsprak'

/** Minsta tid mellan två kontroller. */
const SPARRTID_MS = 15_000
/** Så länge väntar vi på ett svar. */
const TIDSGRANS_MS = 10_000
const KONTAKT = 'support@jobin.se'

/** `null` = vi fick inget besked om delen. */
type Lage = 'ok' | 'fel' | null

interface Resultat {
  webb: Lage
  databas: Lage
  filer: Lage
  /** Funktionen säger att något är fel. */
  tjanstFel: boolean
  /** Funktionen gav ett svar som går att läsa. */
  tjanstSvarade: boolean
  tid: Date
}

type Tjanst = Pick<Resultat, 'databas' | 'filer' | 'tjanstFel' | 'tjanstSvarade'>

const INGET_BESKED: Tjanst = { databas: null, filer: null, tjanstFel: false, tjanstSvarade: false }

function somLage(varde: unknown): Lage {
  return varde === 'ok' ? 'ok' : varde === 'error' ? 'fel' : null
}

async function fragaTjansten(signal: AbortSignal): Promise<Tjanst> {
  try {
    const svar = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/health`, {
      cache: 'no-store',
      signal,
    })
    const body = await svar.json()
    const status: unknown = body?.status
    if (status !== 'healthy' && status !== 'degraded' && status !== 'unhealthy') return INGET_BESKED
    const databas = somLage(body.checks?.database)
    const filer = somLage(body.checks?.storage)
    return {
      databas,
      filer,
      tjanstFel: status !== 'healthy' || databas === 'fel' || filer === 'fel',
      tjanstSvarade: true,
    }
  } catch {
    return INGET_BESKED
  }
}

/** `null` = anropet kom aldrig fram (eller tog för lång tid). */
async function fragaWebbplatsen(signal: AbortSignal): Promise<Lage> {
  try {
    const svar = await fetch('/', { method: 'HEAD', cache: 'no-store', signal })
    return svar.ok ? 'ok' : 'fel'
  } catch {
    return null
  }
}

async function kontrollera(signal: AbortSignal): Promise<Resultat> {
  const [webb, tjanst] = await Promise.all([fragaWebbplatsen(signal), fragaTjansten(signal)])
  // Når vi tjänsten men inte webbplatsen är det inte läsarens nät som är fel.
  const webbLage = webb === null && tjanst.tjanstSvarade ? 'fel' : webb
  return { ...tjanst, webb: webbLage, tid: new Date() }
}

export default function Driftstatus() {
  const { t, i18n } = useTranslation()
  const [resultat, setResultat] = useState<Resultat | null>(null)
  const [kontrollerar, setKontrollerar] = useState(true)
  const [sparrad, setSparrad] = useState(false)
  const korning = useRef(0)
  const avbryt = useRef<AbortController | null>(null)
  const sparrTimer = useRef<number | undefined>(undefined)
  const upptagen = useRef(false)

  const kor = useCallback(async () => {
    const nummer = ++korning.current
    avbryt.current?.abort()
    const controller = new AbortController()
    avbryt.current = controller
    upptagen.current = true
    setKontrollerar(true)
    setSparrad(true)
    window.clearTimeout(sparrTimer.current)
    sparrTimer.current = window.setTimeout(() => setSparrad(false), SPARRTID_MS)

    const tidsgrans = window.setTimeout(() => controller.abort(), TIDSGRANS_MS)
    const svar = await kontrollera(controller.signal)
    window.clearTimeout(tidsgrans)
    if (nummer !== korning.current) return
    upptagen.current = false
    setResultat(svar)
    setKontrollerar(false)
  }, [])

  /** Sidan lämnas: svar som kommer sent ska inte skrivas någonstans. */
  const stoppa = useCallback(() => {
    korning.current++
    avbryt.current?.abort()
    window.clearTimeout(sparrTimer.current)
  }, [])

  useEffect(() => {
    const start = window.setTimeout(() => void kor(), 0)
    return () => {
      window.clearTimeout(start)
      stoppa()
    }
  }, [kor, stoppa])

  const vantar = kontrollerar || sparrad
  const klar = kontrollerar ? null : resultat

  const delar = [
    { id: 'webb', namn: t('driftstatus.parts.website', 'Webbplatsen'), lage: klar?.webb ?? null },
    { id: 'databas', namn: t('driftstatus.parts.database', 'Databasen'), lage: klar?.databas ?? null },
    { id: 'filer', namn: t('driftstatus.parts.files', 'Lagringen av filer'), lage: klar?.filer ?? null },
  ]
  const trasiga = delar.filter((d) => d.lage === 'fel')

  const lage = !klar
    ? 'kontrollerar'
    : trasiga.length > 0 || klar.tjanstFel
      ? 'storning'
      : delar.every((d) => d.lage === 'ok')
        ? 'fungerar'
        : 'okant'

  const rubrik = {
    kontrollerar: t('driftstatus.checking', 'Kontrollerar …'),
    fungerar: t('driftstatus.ok', 'Det vi kontrollerar fungerar'),
    storning: trasiga.length
      ? `${t('driftstatus.disruption', 'Störning')}: ${trasiga.map((d) => d.namn.toLowerCase()).join(', ')}`
      : t('driftstatus.disruption', 'Störning'),
    okant: t('driftstatus.unknown', 'Vi kunde inte kontrollera läget'),
  }[lage]

  const Ikon = { kontrollerar: Loader2, fungerar: CheckCircle, storning: AlertTriangle, okant: HelpCircle }[lage]
  const ikonKlass = {
    kontrollerar: 'animate-spin motion-reduce:animate-none text-stone-500 dark:text-stone-400',
    fungerar: 'text-emerald-600',
    storning: 'text-amber-600',
    okant: 'text-stone-500 dark:text-stone-400',
  }[lage]

  const lageText = (l: Lage) =>
    kontrollerar
      ? t('driftstatus.checking', 'Kontrollerar …')
      : l === 'ok'
        ? t('driftstatus.state.ok', 'Fungerar')
        : l === 'fel'
          ? t('driftstatus.state.error', 'Störning')
          : '—'

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-900">
      <main className="max-w-3xl mx-auto px-4 py-8">
        <Link to="/" className="inline-flex items-center gap-2 min-h-[44px] text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 mb-4">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {t('driftstatus.backToHome', 'Till startsidan')}
        </Link>

        <header className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-2">
            {t('driftstatus.title', 'Driftstatus')}
          </h1>
          <p className="text-stone-600 dark:text-stone-400">
            {t('driftstatus.intro', 'Här ser du läget just nu. Vi sparar ingen historik, så sidan visar inte hur det har varit tidigare.')}
          </p>
        </header>

        <div className="bg-white dark:bg-stone-800 rounded-2xl shadow-sm p-6 sm:p-8 space-y-8">
          <section>
            <div role="status" aria-live="polite">
              <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-3">
                <Ikon className={`w-6 h-6 flex-shrink-0 ${ikonKlass}`} aria-hidden="true" />
                {rubrik}
              </h2>
              {lage === 'okant' && (
                <p className="mt-2 text-gray-700 dark:text-gray-300">
                  {t('driftstatus.unknownHelp', 'Det kan bero på ditt eget nät eller på att tjänsten inte svarar. Se efter att du har internet och försök igen.')}
                </p>
              )}
              {klar && (
                <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
                  {t('driftstatus.checkedAt', 'Kontrollerat')}{' '}
                  <time dateTime={klar.tid.toISOString()}>
                    {klar.tid.toLocaleString(datumSprak(i18n.language), { dateStyle: 'medium', timeStyle: 'medium' })}
                  </time>
                </p>
              )}
            </div>

            <ul className="mt-4 divide-y divide-stone-200 dark:divide-stone-700">
              {delar.map((d) => (
                <li key={d.id} data-testid={`del-${d.id}`} className="py-3">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-gray-800 dark:text-gray-100">{d.namn}</span>
                    <span className="font-semibold text-gray-800 dark:text-gray-100">{lageText(d.lage)}</span>
                  </div>
                  {klar && d.lage === null && (
                    <p className="text-sm text-stone-600 dark:text-stone-400">
                      {t('driftstatus.state.noAnswer', 'Vi fick inget svar om den här delen.')}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
              {t('driftstatus.notChecked', 'Inloggningen, AI-verktygen, jobbsökningen och e-posten kontrolleras inte här.')}
            </p>

            {/* aria-disabled i stället för disabled: fokus ska ligga kvar på knappen. */}
            <Button
              type="button"
              variant="secondary"
              ton="kvarter"
              className="mt-4 aria-disabled:opacity-60 aria-disabled:cursor-not-allowed"
              aria-disabled={vantar}
              aria-describedby={sparrad && !kontrollerar ? 'drift-sparr' : undefined}
              onClick={() => {
                if (!sparrad && !upptagen.current) void kor()
              }}
            >
              {t('driftstatus.again', 'Kontrollera igen')}
            </Button>
            {sparrad && !kontrollerar && (
              <p id="drift-sparr" className="mt-2 text-sm text-stone-600 dark:text-stone-400">
                {t('driftstatus.wait', 'Du kan kontrollera igen om en liten stund.')}
              </p>
            )}
          </section>

          {lage === 'storning' && klar && (
            <section>
              <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-3">
                {t('driftstatus.help.title', 'Det här kan du göra')}
              </h2>
              <ul className="list-disc pl-5 space-y-2 text-gray-700 dark:text-gray-300">
                {klar.databas === 'fel' && (
                  <li>{t('driftstatus.help.database', 'Det kan bli problem att logga in och att spara. Har du skrivit en text, spara en kopia hos dig själv.')}</li>
                )}
                {klar.filer === 'fel' && (
                  <li>{t('driftstatus.help.files', 'Det kan bli problem att ladda upp eller öppna filer. Vänta med det om du kan.')}</li>
                )}
                <li>{t('driftstatus.help.retry', 'Vänta en stund och kontrollera igen.')}</li>
                <li>{t('driftstatus.help.deadline', 'Har du en ansökan som måste in snart? Skicka den direkt till arbetsgivaren.')}</li>
              </ul>
            </section>
          )}

          <section>
            <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-3 flex items-center gap-3">
              <Mail className="w-5 h-5 text-[var(--c-text)]" aria-hidden="true" />
              {t('driftstatus.contact.title', 'Kontakta oss')}
            </h2>
            <p className="text-gray-700 dark:text-gray-300">
              {t('driftstatus.contact.text', 'Fungerar det inte för dig? Mejla oss och berätta vad du försökte göra.')}{' '}
              <a href={`mailto:${KONTAKT}`} className="inline-flex items-center min-h-[44px] text-[var(--c-text)] font-medium underline">
                {KONTAKT}
              </a>
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
