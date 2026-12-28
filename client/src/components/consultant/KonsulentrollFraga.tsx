/**
 * KU1 (2026-12-28): den som lagts till som personal i en organisation men har ett
 * vanligt konto får själv säga ja till konsulentvyn.
 *
 * Bara personen själv kan svara: `godkann_konsulentroll()` tar inga argument och
 * gäller auth.uid(). Databasen nekar deltagare med konsulent, demokonton och
 * företagskonton, och dess svar visas som det är. Ritar inget för alla andra.
 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { orgApi } from '@/services/orgApi'
import { useAuthStore } from '@/stores/authStore'

const PERSONAL = ['handlaggare', 'konsulent', 'chef', 'admin']

/** Hel omladdning: rollen läses när appen startar, och cachen ska inte följa med. */
function oppnaKonsulentvyn() {
  window.location.hash = '#/consultant'
  window.location.reload()
}

export function KonsulentrollFraga({ vidKlar = oppnaKonsulentvyn }: { vidKlar?: () => void }) {
  const { t } = useTranslation()
  const userId = useAuthStore((s) => s.user?.id ?? null)
  const roll = useAuthStore((s) => s.profile?.role ?? null)
  const [sparar, setSparar] = useState(false)
  const [fel, setFel] = useState<string | null>(null)

  const { data: organisation } = useQuery({
    queryKey: ['konsulentroll-fraga', userId],
    queryFn: async () => {
      const medlemskap = await orgApi.myMemberships()
      const traff = medlemskap.find((m) =>
        PERSONAL.includes(m.role) && m.organization && m.organization.kind !== 'arbetsgivare' && !m.organization.is_demo)
      return traff?.organization.name ?? null
    },
    enabled: !!userId && roll === 'USER',
    staleTime: 5 * 60_000,
  })

  if (roll !== 'USER' || !organisation) return null

  const godkann = async () => {
    setSparar(true)
    setFel(null)
    try {
      await orgApi.godkannKonsulentroll()
      vidKlar()
    } catch (e) {
      const text = (e as { message?: string } | null)?.message
      setFel(text || t('konsulentroll.fel', 'Det gick inte att spara. Försök igen om en stund.'))
      setSparar(false)
    }
  }

  return (
    <section
      aria-labelledby="konsulentroll-rubrik"
      className="flex flex-col gap-3 rounded-xl border border-violet-200 dark:border-violet-800/60 bg-violet-50 dark:bg-violet-900/20 px-4 py-3"
    >
      <h2 id="konsulentroll-rubrik" className="m-0 text-base font-semibold text-violet-900 dark:text-violet-200">
        {t('konsulentroll.rubrik', 'Arbetar du på {{organisation}}?', { organisation })}
      </h2>
      <p className="m-0 text-sm text-violet-900 dark:text-violet-200">
        {t('konsulentroll.text', 'Du är tillagd som personal. Säger du ja får kontot konsulentvyn. Är du deltagare eller har fått frågan av misstag kan du låta den vara.')}
      </p>
      {fel && <p role="alert" className="m-0 text-sm text-red-700 dark:text-red-300">{fel}</p>}
      <div>
        <Button type="button" size="sm" onClick={() => void godkann()} disabled={sparar}>
          {sparar ? t('konsulentroll.sparar', 'Sparar…') : t('konsulentroll.ja', 'Ja, ge mig konsulentvyn')}
        </Button>
      </div>
    </section>
  )
}
