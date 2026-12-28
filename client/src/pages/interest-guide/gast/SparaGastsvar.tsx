/**
 * Inloggad med gästsvar som väntar: spara dem på kontot och visa resultatet.
 *
 * Tre regler: finns redan ett test på kontot skrivs det aldrig över utan att
 * personen valt det. Svaren tas bort ur webbläsaren först när sparandet
 * lyckats (eller när personen själv väljer bort dem). Misslyckas något syns det.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { interestGuideApi } from '@/services/cloudStorage'
import { saknadeGrundsamtycken } from '@/services/consentApi'
import { sparaBekraftelseMal } from '@/lib/returnTo'
import { Button } from '@/components/ui/Button'
import { LoadingState } from '@/components/ui/LoadingState'
import { sparaIntresseResultat } from '../sparaResultat'
import { GAST_FRAGOR, GAST_RUTT, gastAttSpara, rensaGast } from './gastSvar'

type Steg = 'kollar' | 'sparar' | 'bekrafta' | 'finns' | 'fel'

export function SparaGastsvar() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const profile = useAuthStore((s) => s.profile)
  // Läses en gång: efter lyckat sparande töms lagringen, och då ska vyn inte hoppa.
  const [gast] = useState(gastAttSpara)
  const [steg, setSteg] = useState<Steg>('kollar')
  const startad = useRef(false)

  const halsosamtycke = Boolean(profile?.health_consent_at)
  const saknarSamtycke = !!profile && saknadeGrundsamtycken(profile).length > 0

  const spara = useCallback(async () => {
    if (!gast) return
    setSteg('sparar')
    try {
      const ok = await sparaIntresseResultat(
        gast.answers,
        GAST_FRAGOR.length - 1,
        halsosamtycke
      )
      if (!ok) {
        setSteg('fel')
        return
      }
      rensaGast()
      await queryClient.invalidateQueries({ queryKey: ['interestProfile'] })
      navigate('/interest-guide/results', { replace: true })
    } catch (err) {
      console.error('Failed to save guest result:', err)
      setSteg('fel')
    }
  }, [gast, halsosamtycke, navigate, queryClient])

  const kolla = useCallback(async () => {
    if (!gast) return
    try {
      const befintligt = await interestGuideApi.getProgress()
      if (befintligt?.answers && Object.keys(befintligt.answers).length > 0) setSteg('finns')
      else if (gast.kalla === 'kopia') setSteg('bekrafta')
      else await spara()
    } catch (err) {
      console.error('Failed to read account result:', err)
      setSteg('fel')
    }
  }, [gast, spara])

  useEffect(() => {
    if (!profile || !gast || startad.current) return
    // Villkoren först. Skalet visar samtyckessteget; App tar oss tillbaka hit.
    if (saknarSamtycke) {
      sparaBekraftelseMal(GAST_RUTT, profile.id)
      navigate('/', { replace: true })
      return
    }
    startad.current = true
    // Utanför effektens kropp: hämtningen sätter tillstånd när den är klar.
    queueMicrotask(() => void kolla())
  }, [profile, gast, saknarSamtycke, kolla, navigate])

  if (!gast) return <Navigate to="/interest-guide" replace />

  if (steg === 'kollar' || steg === 'sparar') {
    return <LoadingState title={t('interestGuide.gast.sparar', 'Sparar ditt resultat')} size="lg" />
  }

  const behall = () => {
    rensaGast()
    // Testfliken: visar klart test, eller låter en påbörjad omgång fortsätta.
    navigate('/interest-guide', { replace: true })
  }

  return (
    <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-5">
      {steg === 'fel' && (
        <div role="alert">
          <h1 className="text-lg font-bold text-stone-900 dark:text-stone-100">
            {t('interestGuide.gast.felRubrik', 'Vi kunde inte spara resultatet')}
          </h1>
          <p className="mt-2 text-stone-700 dark:text-stone-300">
            {t('interestGuide.gast.felText', 'Dina svar finns kvar i den här webbläsaren. Försök igen.')}
          </p>
          <Button className="mt-4" onClick={() => { setSteg('kollar'); void kolla() }}>
            {t('interestGuide.test.retry')}
          </Button>
        </div>
      )}
      {steg === 'finns' && (
        <>
          <h1 className="text-lg font-bold text-stone-900 dark:text-stone-100">
            {t('interestGuide.gast.finnsRubrik', 'Det finns redan ett test på ditt konto')}
          </h1>
          <p className="mt-2 text-stone-700 dark:text-stone-300">
            {t('interestGuide.gast.finnsText', 'Vill du byta ut det mot svaren du just gav? Tidigare klara resultat ligger kvar i historiken.')}
          </p>
          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            <Button onClick={() => void spara()}>{t('interestGuide.gast.byt', 'Byt till de nya svaren')}</Button>
            <Button variant="outline" onClick={behall}>
              {t('interestGuide.gast.behall', 'Behåll det på kontot')}
            </Button>
          </div>
        </>
      )}
      {steg === 'bekrafta' && (
        <>
          <h1 className="text-lg font-bold text-stone-900 dark:text-stone-100">
            {t('interestGuide.gast.bekraftaRubrik', 'Spara testet på ditt konto?')}
          </h1>
          <p className="mt-2 text-stone-700 dark:text-stone-300">
            {t('interestGuide.gast.bekraftaText', 'I den här webbläsaren finns svar från ett yrkestest. Spara dem bara om det var du som svarade.')}
          </p>
          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            <Button onClick={() => void spara()}>{t('interestGuide.gast.sparaMina', 'Spara svaren')}</Button>
            <Button variant="outline" onClick={behall}>
              {t('interestGuide.gast.kasta', 'Ta bort svaren')}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
