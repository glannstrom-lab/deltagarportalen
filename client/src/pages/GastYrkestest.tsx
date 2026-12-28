/**
 * Yrkestestet utan konto (/prova-yrkestest, TT3/G14). Eget skal: logotyp,
 * språkval, test och resultat. Kontot behövs först när man vill spara.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '@/stores/authStore'
import { occupations } from '@/services/interestGuideData'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { PUBLIC_PAGE_BOTTOM_PADDING } from '@/components/CookieConsent'
import { Button } from '@/components/ui/Button'
import { ArrowRight } from '@/components/ui/icons'
import { GastFragor } from './interest-guide/gast/GastFragor'
import { GastResultat } from './interest-guide/gast/GastResultat'
import { SparaGastsvar } from './interest-guide/gast/SparaGastsvar'
import { GAST_FRAGOR, lasGastLage, rensaGast, skrivGastLage, type GastLage } from './interest-guide/gast/gastSvar'

function GastTest() {
  const { t } = useTranslation()
  const [lage, setLage] = useState<GastLage | null>(lasGastLage)

  const andra = (nytt: GastLage) => {
    skrivGastLage(nytt)
    setLage(nytt)
    if (nytt.index !== lage?.index || nytt.klar !== lage?.klar) window.scrollTo?.({ top: 0 })
  }
  const borjaOm = () => {
    rensaGast()
    setLage(null)
  }

  if (lage?.klar) {
    return (
      <GastResultat lage={lage} onAndra={() => andra({ ...lage, klar: false, index: 0 })} onBorjaOm={borjaOm} />
    )
  }
  if (lage) return <GastFragor lage={lage} onChange={andra} />

  return (
    <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-5 sm:p-8">
      <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
        {t('interestGuide.gast.rubrik', 'Yrkestest utan konto')}
      </h1>
      <p className="mt-2 text-stone-700 dark:text-stone-300">
        {t('interestGuide.gast.ingress', '{{antal}} frågor om vad du tycker om och hur du fungerar. Sedan ser du vilka av {{yrken}} yrken som ligger närmast dina svar.', { antal: GAST_FRAGOR.length, yrken: occupations.length })}
      </p>
      <p className="mt-3 text-sm text-stone-700 dark:text-stone-300">
        {t('interestGuide.gast.integritet', 'Dina svar stannar i den här webbläsaren. Vi skickar dem inte till någon server eller AI.')}
      </p>
      <p className="mt-2 text-sm text-stone-700 dark:text-stone-300">
        {t('interestGuide.gast.ingenHalsa', 'Vi frågar inget om hälsa eller ork här.')}
      </p>
      <p className="mt-2 text-sm text-stone-700 dark:text-stone-300">
        {t('interestGuide.intro.whatItIsStrong')}
      </p>
      <Button size="lg" className="mt-5 w-full gap-2" onClick={() => andra({ answers: {}, index: 0, klar: false })}>
        {t('interestGuide.intro.start')}
        <ArrowRight className="w-5 h-5" aria-hidden="true" />
      </Button>
    </div>
  )
}

export default function GastYrkestest() {
  const { t } = useTranslation()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  return (
    <div
      data-domain="coaching"
      className="min-h-screen bg-stone-50 dark:bg-stone-950 px-4 pt-3"
      style={{ paddingBottom: PUBLIC_PAGE_BOTTOM_PADDING }}
    >
      <header className="mx-auto max-w-2xl flex items-center justify-between gap-3 mb-4">
        <Link to="/" className="flex items-center gap-2 min-h-[44px]">
          <img src="/logo-icon.svg" alt="" className="w-8 h-8" />
          <span className="font-bold text-stone-900 dark:text-stone-100">Jobin</span>
        </Link>
        <LanguageSwitcher />
      </header>
      <main id="main-content" className="mx-auto max-w-2xl" aria-label={t('interestGuide.gast.rubrik', 'Yrkestest utan konto')}>
        {isAuthenticated ? <SparaGastsvar /> : <GastTest />}
      </main>
    </div>
  )
}
