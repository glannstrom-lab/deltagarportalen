/** Det färdiga gäst-CV:t: förhandsvisning, utskrift och väg till konto. */
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { CVPreview } from '@/components/cv/CVPreview'
import { SkaladA4 } from '@/components/cv/SkaladA4'
import { medReturnTo } from '@/lib/returnTo'
import { GastCvUtskrift } from './GastCvUtskrift'
import { GAST_CV_RUTT, byggCvData, type GastCvFalt } from './gastCvData'

export function GastCvKlar({ cv, onAndra }: { cv: GastCvFalt; onAndra: () => void }) {
  const { t } = useTranslation()
  const data = byggCvData(cv)
  const rubrikRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => rubrikRef.current?.focus(), [])

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-4 sm:p-6">
        <h2 ref={rubrikRef} tabIndex={-1} className="text-xl font-bold text-stone-900 dark:text-stone-100 focus:outline-none">
          {t('cvBuilder.gast.klarRubrik', 'Så här ser ditt CV ut')}
        </h2>
        <p className="mt-2 text-stone-700 dark:text-stone-300">
          {t('cvBuilder.gast.klarText', 'Du kan skriva ut det nu, gratis. För att ladda ner det som PDF, byta mall eller spara det behöver du ett konto.')}
        </p>
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <Button size="lg" onClick={() => window.print()}>
            {t('cvBuilder.gast.skrivUt', 'Skriv ut')}
          </Button>
          <Link
            to={medReturnTo('/register', GAST_CV_RUTT)}
            className="inline-flex items-center justify-center min-h-[44px] rounded-xl border border-stone-300 dark:border-stone-600 px-5 font-semibold text-stone-900 dark:text-stone-100 hover:bg-stone-50 dark:hover:bg-stone-700"
          >
            {t('cvBuilder.gast.skapaKonto', 'Skapa konto och spara CV:t')}
          </Link>
        </div>
        <p className="mt-2 text-sm text-stone-700 dark:text-stone-300">
          {t('cvBuilder.gast.utskriftTips', 'I utskriftsrutan kan du ofta välja ”Spara som PDF”. Stäng av sidhuvud och sidfot för ett renare papper.')}
        </p>
        <Button variant="ghost" className="mt-2 min-h-[44px]" onClick={onAndra}>
          {t('cvBuilder.gast.andra', 'Ändra uppgifterna')}
        </Button>
      </div>

      <div
        role="region"
        aria-label={t('cvBuilder.gast.forhandsvisning', 'Förhandsvisning av ditt CV')}
        className="rounded-xl border border-stone-200 dark:border-stone-700 overflow-hidden bg-white"
      >
        <SkaladA4>
          <CVPreview data={data} />
        </SkaladA4>
      </div>

      <GastCvUtskrift data={data} />
    </div>
  )
}
