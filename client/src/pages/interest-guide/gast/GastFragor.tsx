/**
 * En fråga i taget, som en vanlig radiogrupp: piltangenter väljer, Enter går
 * vidare. Inte QuestionCard — dess pausruta lovar att svaren sparas, och det
 * gör de inte för en gäst.
 */
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useFragor } from '@/services/useIntresseguideInnehall'
import { Button } from '@/components/ui/Button'
import { ArrowLeft, ArrowRight } from '@/components/ui/icons'
import { GAST_FRAGOR, type GastLage } from './gastSvar'

interface Props {
  lage: GastLage
  onChange: (lage: GastLage) => void
}

export function GastFragor({ lage, onChange }: Props) {
  const { t } = useTranslation()
  const oversatta = useFragor()
  const grund = GAST_FRAGOR[lage.index]
  const fraga = oversatta.find((q) => q.id === grund.id) ?? grund
  const varde = lage.answers[grund.id]
  const sista = lage.index === GAST_FRAGOR.length - 1
  const rubrik = useRef<HTMLHeadingElement>(null)

  // Fokus till den nya frågan, så att skärmläsaren läser den.
  useEffect(() => {
    rubrik.current?.focus()
  }, [lage.index])

  const vidare = (e: React.FormEvent) => {
    e.preventDefault()
    if (varde === undefined) return
    if (!sista) {
      onChange({ ...lage, index: lage.index + 1 })
      return
    }
    const saknas = GAST_FRAGOR.findIndex((q) => lage.answers[q.id] === undefined)
    onChange(saknas >= 0 ? { ...lage, index: saknas } : { ...lage, klar: true })
  }

  return (
    <form onSubmit={vidare} className="space-y-5">
      <div>
        <p className="text-sm text-stone-700 dark:text-stone-300">
          {t('interestGuide.gast.frageNr', 'Fråga {{nr}} av {{total}}', { nr: lage.index + 1, total: GAST_FRAGOR.length })}
        </p>
        <div className="mt-2 h-2 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden" aria-hidden="true">
          <div
            className="h-full bg-[var(--c-solid)]"
            style={{ width: `${((lage.index + 1) / GAST_FRAGOR.length) * 100}%` }}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-4 sm:p-6">
        <h2
          ref={rubrik}
          id="gast-fraga"
          tabIndex={-1}
          className="text-lg font-semibold text-stone-900 dark:text-stone-100 focus:outline-none"
        >
          {fraga.text}
        </h2>
        {fraga.subtext && <p className="mt-1 text-sm text-stone-600 dark:text-stone-300">{fraga.subtext}</p>}

        <div role="radiogroup" aria-labelledby="gast-fraga" className="mt-4 space-y-2">
          {[1, 2, 3, 4, 5].map((v) => (
            <label
              key={`${grund.id}-${v}`}
              className={`flex! items-center gap-3 min-h-[48px] px-3 py-2 rounded-xl border cursor-pointer ${
                varde === v
                  ? 'border-[var(--c-solid)] bg-[var(--c-bg)]'
                  : 'border-stone-200 dark:border-stone-700'
              }`}
            >
              <input
                type="radio"
                name={grund.id}
                value={v}
                checked={varde === v}
                onChange={() => onChange({ ...lage, answers: { ...lage.answers, [grund.id]: v } })}
                className="w-5 h-5 shrink-0 accent-[var(--c-solid)]"
              />
              <span className="text-stone-900 dark:text-stone-100">{t(`interestGuide.question.scale.${v}`)}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => onChange({ ...lage, index: lage.index - 1 })}
          disabled={lage.index === 0}
          className="gap-2"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {t('interestGuide.test.previous')}
        </Button>
        <Button type="submit" disabled={varde === undefined} className="gap-2">
          {sista ? t('interestGuide.test.seeMyResult') : t('interestGuide.test.nextQuestion')}
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </form>
  )
}
