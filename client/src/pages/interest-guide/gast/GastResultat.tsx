/**
 * Resultatet för en gäst: tio yrken i ordning och hur arbetsintressena
 * besvarades. Plats i listan, aldrig procent. Inget hälsoavsnitt — de
 * frågorna har inte ställts.
 */
import { useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { calculateUserProfile, matchningsplats } from '@/services/interestGuideData'
import { useJobbmatchningar, useMatchKontext, useRiasecNamn } from '@/services/useIntresseguideInnehall'
import { medReturnTo } from '@/lib/returnTo'
import { Button } from '@/components/ui/Button'
import { RotateCcw } from '@/components/ui/icons'
import { GAST_RUTT, type GastLage } from './gastSvar'

const KORT = 'rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-4 sm:p-6'

interface Props {
  lage: GastLage
  onAndra: () => void
  onBorjaOm: () => void
}

export function GastResultat({ lage, onAndra, onBorjaOm }: Props) {
  const { t } = useTranslation()
  const riasecNamn = useRiasecNamn()
  const { texter } = useMatchKontext()
  const profil = useMemo(() => calculateUserProfile(lage.answers), [lage.answers])
  const matchningar = useJobbmatchningar(profil)
  const rubrik = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    rubrik.current?.focus()
  }, [])

  return (
    <div className="space-y-5">
      <h1 ref={rubrik} tabIndex={-1} className="text-2xl font-bold text-stone-900 dark:text-stone-100 focus:outline-none">
        {t('interestGuide.gast.resultatRubrik', 'Ditt resultat')}
      </h1>

      <div className="rounded-2xl border border-[var(--c-accent)] bg-[var(--c-bg)] p-4 sm:p-5">
        <p className="text-sm text-stone-800 dark:text-stone-200">
          {t('interestGuide.gast.sparaText', 'Nu finns resultatet bara i den här fliken. Stänger du den är det borta.')}
        </p>
        <Link
          to={medReturnTo('/register', GAST_RUTT)}
          className="mt-3 flex items-center justify-center min-h-[48px] px-4 py-3 rounded-xl text-center font-semibold bg-[var(--c-solid)] text-white dark:text-stone-900 hover:brightness-110"
        >
          {t('interestGuide.gast.sparaKnapp', 'Spara ditt resultat – skapa gratis konto')}
        </Link>
        <Link
          to={medReturnTo('/login', GAST_RUTT)}
          className="mt-1 inline-flex items-center min-h-[44px] text-sm underline text-stone-800 dark:text-stone-200"
        >
          {t('interestGuide.gast.harKonto', 'Har du redan ett konto? Logga in')}
        </Link>
        <p className="mt-2 text-xs text-stone-700 dark:text-stone-300">
          {t('interestGuide.gast.mejlNot', 'Måste du bekräfta din e-post? Då sparar vi en kopia av svaren i den här webbläsaren i högst ett dygn. Öppna länken i mejlet i samma webbläsare.')}
        </p>
      </div>

      <section className={KORT} aria-labelledby="gast-yrken">
        <h2 id="gast-yrken" className="text-lg font-bold text-stone-900 dark:text-stone-100">
          {t('interestGuide.gast.yrkenRubrik', 'Yrken nära dina svar')}
        </h2>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-300">
          {t('interestGuide.gast.yrkenIngress', 'Se listan som idéer att läsa mer om. Testet är inte vetenskapligt prövat.')}
        </p>
        <ol className="mt-3 space-y-2 list-none p-0">
          {matchningar.slice(0, 10).map((m, i) => (
            <li key={m.occupation.id} className="rounded-xl bg-stone-50 dark:bg-stone-900/50 p-3">
              <p className="font-semibold text-stone-900 dark:text-stone-100 break-words">{m.occupation.name}</p>
              <p className="text-sm text-stone-700 dark:text-stone-300">{m.occupation.description}</p>
              <p className="mt-1 text-xs text-stone-600 dark:text-stone-300">
                {matchningsplats(i, matchningar.length, texter)}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className={KORT} aria-labelledby="gast-intressen">
        <h2 id="gast-intressen" className="text-lg font-bold text-stone-900 dark:text-stone-100">
          {t('interestGuide.rv.sexVarldar', 'Sex sorters arbete — så svarade du')}
        </h2>
        <ul className="mt-3 space-y-1 list-none p-0">
          {Object.entries(profil.riasec)
            .sort(([, a], [, b]) => b - a)
            .map(([nyckel, v]) => (
              <li key={nyckel} className="flex justify-between gap-3 text-sm text-stone-800 dark:text-stone-200">
                <span>{riasecNamn[nyckel] ?? nyckel}</span>
                <span className="tabular-nums shrink-0">{t('interestGuide.rv.avFem', '{{value}} av 5', { value: v })}</span>
              </li>
            ))}
        </ul>
      </section>

      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={onAndra}>
          {t('interestGuide.gast.andra', 'Ändra mina svar')}
        </Button>
        <Button variant="outline" onClick={onBorjaOm} className="gap-2">
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          {t('interestGuide.results.restart')}
        </Button>
      </div>
    </div>
  )
}
