/** Små formulärdelar för gäst-CV:t. Text och val går genom components/ui. */
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { inputBase, labelBase } from '@/styles/design-system'
import { cn } from '@/lib/utils'

export function Textruta({ label, hint, value, onChange, rows = 4 }: {
  label: string
  hint?: string
  value: string
  onChange: (v: string) => void
  rows?: number
}) {
  const faltId = useId()
  return (
    <div>
      <label htmlFor={faltId} className={labelBase}>{label}</label>
      {hint && <p id={`${faltId}-hint`} className="mb-1 text-sm text-stone-700 dark:text-stone-300">{hint}</p>}
      <textarea
        id={faltId}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={hint ? `${faltId}-hint` : undefined}
        className={cn(inputBase, 'resize-y')}
      />
    </div>
  )
}

/** En rad i en lista (ett jobb, en utbildning, ett språk) med egen ta bort-knapp. */
export function Post({ rubrik, onTaBort, children }: { rubrik: string; onTaBort: () => void; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <fieldset className="rounded-xl border border-stone-200 dark:border-stone-700 p-4 space-y-3">
      <legend className="px-1 text-sm font-semibold text-stone-900 dark:text-stone-100">{rubrik}</legend>
      {children}
      <Button type="button"
        variant="ghost"
        size="sm"
        className="min-h-[44px]"
        onClick={onTaBort}
        aria-label={t('cvBuilder.gast.taBortPost', 'Ta bort {{namn}}', { namn: rubrik })}
      >
        {t('cvBuilder.gast.taBort', 'Ta bort')}
      </Button>
    </fieldset>
  )
}
