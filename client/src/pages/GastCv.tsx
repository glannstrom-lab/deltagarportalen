/**
 * CV utan konto (/prova-cv, G14). Eget skal som yrkestestet: logotyp,
 * språkval, formulär och förhandsvisning. Kontot behövs först när man vill
 * spara CV:t eller ladda ner det som PDF (/api/cv-pdf kräver inloggning).
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '@/stores/authStore'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { PUBLIC_PAGE_BOTTOM_PADDING } from '@/components/CookieConsent'
import { Button } from '@/components/ui/Button'
import { CVPreview } from '@/components/cv/CVPreview'
import { SkaladA4 } from '@/components/cv/SkaladA4'
import { GastCvFormular } from './gast-cv/GastCvFormular'
import { GastCvKlar } from './gast-cv/GastCvKlar'
import { SparaGastCv } from './gast-cv/SparaGastCv'
import { byggCvData, harSkrivit, lasGastCv, rensaGastCv, skrivGastCv, tomtCv, type GastCvLage } from './gast-cv/gastCvData'
import { rensaGammalGastCvKopia } from './gast-cv/gastCvNyckel'

const TOMT_LAGE = (): GastCvLage => ({ cv: tomtCv(), steg: 0, klar: false })

function GastFlode() {
  const { t } = useTranslation()
  const [lage, setLage] = useState<GastCvLage>(() => lasGastCv() ?? TOMT_LAGE())
  const [visar, setVisar] = useState(false)
  const [fragarRensa, setFragarRensa] = useState(false)

  const andra = (nytt: GastCvLage) => {
    skrivGastCv(nytt)
    setLage(nytt)
    if (nytt.steg !== lage.steg || nytt.klar !== lage.klar) {
      setVisar(false)
      window.scrollTo?.({ top: 0 })
    }
  }
  const rensa = () => {
    rensaGastCv()
    setLage(TOMT_LAGE())
    setFragarRensa(false)
    window.scrollTo?.({ top: 0 })
  }

  return (
    <div className="space-y-4">
      {lage.klar ? (
        <GastCvKlar cv={lage.cv} onAndra={() => andra({ ...lage, klar: false })} />
      ) : (
        <>
          <GastCvFormular lage={lage} onChange={andra} />
          <Button variant="outline" className="w-full min-h-[44px]" aria-expanded={visar} aria-controls="gast-cv-forhandsvisning" onClick={() => setVisar((v) => !v)}>
            {visar
              ? t('cvBuilder.gast.doljForhandsvisning', 'Dölj förhandsvisningen')
              : t('cvBuilder.gast.visaForhandsvisning', 'Visa förhandsvisning')}
          </Button>
          <div id="gast-cv-forhandsvisning">
            {visar && (
              <div className="rounded-xl border border-stone-200 dark:border-stone-700 overflow-hidden bg-white">
                <SkaladA4>
                  <CVPreview data={byggCvData(lage.cv)} />
                </SkaladA4>
              </div>
            )}
          </div>
        </>
      )}

      {harSkrivit(lage.cv) && (
        <div className="text-center">
          {fragarRensa ? (
            <div role="group" aria-label={t('cvBuilder.gast.rensaFraga', 'Ta bort allt du skrivit?')}>
              <p className="mb-2 text-stone-800 dark:text-stone-200">{t('cvBuilder.gast.rensaFraga', 'Ta bort allt du skrivit?')}</p>
              <div className="flex justify-center gap-3">
                <Button variant="outline" className="min-h-[44px]" onClick={rensa}>{t('cvBuilder.gast.jaTaBort', 'Ja, ta bort')}</Button>
                <Button variant="ghost" className="min-h-[44px]" onClick={() => setFragarRensa(false)}>{t('cvBuilder.gast.nejBehall', 'Nej, behåll')}</Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" className="min-h-[44px]" onClick={() => setFragarRensa(true)}>
              {t('cvBuilder.gast.rensa', 'Ta bort det jag skrivit')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export default function GastCv() {
  const { t } = useTranslation()
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  useEffect(rensaGammalGastCvKopia, [])
  const rubrik = t('cvBuilder.gast.rubrik', 'Skriv ett CV utan konto')

  return (
    <div
      data-domain="activity"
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
      <main id="main-content" className="mx-auto max-w-2xl" aria-label={rubrik}>
        <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">{rubrik}</h1>
        {isAuthenticated ? (
          <div className="mt-4"><SparaGastCv /></div>
        ) : (
          <>
            <p className="mt-2 mb-4 text-stone-700 dark:text-stone-300">
              {t('cvBuilder.gast.ingress', 'Det du skriver stannar i den här webbläsaren. Inget sparas på jobin.se förrän du skapar ett konto. Du kan skriva ut gratis. PDF-nedladdning kräver konto.')}
            </p>
            <GastFlode />
          </>
        )}
      </main>
    </div>
  )
}
