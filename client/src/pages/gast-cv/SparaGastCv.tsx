/**
 * Inloggad med ett gäst-CV som väntar: spara det på kontot.
 *
 * Tre regler: ett CV som redan finns skrivs aldrig över (det nya kan sparas
 * som en egen version). Utkastet tas bort ur webbläsaren först när sparandet
 * lyckats, eller när personen själv väljer bort det. Misslyckas något syns det.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { cvApi } from '@/services/cvApi'
import { saknadeGrundsamtycken } from '@/services/consentApi'
import { sparaBekraftelseMal } from '@/lib/returnTo'
import { kortDatum } from '@/lib/datumsprak'
import { Button } from '@/components/ui/Button'
import { LoadingState } from '@/components/ui/LoadingState'
import { gastAttSpara } from '../interest-guide/gast/gastSvar'
import { GAST_RUTT } from '../interest-guide/gast/gastNyckel'
import { GAST_CV_RUTT, byggCvData, gastCvAttSpara, kontotHarInnehall, rensaGastCv } from './gastCvData'

type Steg = 'kollar' | 'sparar' | 'bekrafta' | 'finns' | 'fel' | 'sparat'

export function SparaGastCv() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const profile = useAuthStore((s) => s.profile)
  // Läses en gång: efter lyckat sparande töms lagringen, och då ska vyn inte hoppa.
  const [gast] = useState(gastCvAttSpara)
  const [steg, setSteg] = useState<Steg>('kollar')
  const [somVersion, setSomVersion] = useState(false)
  const startad = useRef(false)

  const saknarSamtycke = !!profile && saknadeGrundsamtycken(profile).length > 0

  const klart = useCallback(async (version: boolean) => {
    const mal = version ? '/cv/my-cvs' : '/cv'
    rensaGastCv()
    await Promise.all(
      [['cv'], ['cv-versions'], ['hub', 'jobsok']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    )
    // Väntar ett yrkestest också? Säg det, annars glöms det bort i fliken.
    if (gastAttSpara()) setSteg('sparat')
    else navigate(mal, { replace: true })
  }, [navigate, queryClient])

  const spara = useCallback(async (version: boolean) => {
    if (!gast) return
    setSomVersion(version)
    setSteg('sparar')
    try {
      const data = byggCvData(gast.cv)
      if (version) {
        const namn = t('cvBuilder.gast.versionsnamn', 'CV utan konto {{datum}}', {
          datum: kortDatum(new Date(), i18n.language),
        })
        await cvApi.saveVersion(namn, data)
      } else {
        await cvApi.updateCV(data)
      }
      await klart(version)
    } catch (err) {
      console.error('Failed to save guest CV:', err)
      setSteg('fel')
    }
  }, [gast, i18n.language, klart, t])

  const kolla = useCallback(async () => {
    if (!gast) return
    setSteg('kollar')
    try {
      if (kontotHarInnehall(await cvApi.getCV())) setSteg('finns')
      else if (gast.kalla === 'kopia') setSteg('bekrafta')
      else await spara(false)
    } catch (err) {
      console.error('Failed to read account CV:', err)
      setSteg('fel')
    }
  }, [gast, spara])

  useEffect(() => {
    if (!profile || !gast || startad.current) return
    // Villkoren först. Skalet visar samtyckessteget; App tar oss tillbaka hit.
    if (saknarSamtycke) {
      sparaBekraftelseMal(GAST_CV_RUTT, profile.id)
      navigate('/', { replace: true })
      return
    }
    startad.current = true
    queueMicrotask(() => void kolla())
  }, [profile, gast, saknarSamtycke, kolla, navigate])

  if (!gast) return <Navigate to="/cv" replace />

  if (steg === 'kollar' || steg === 'sparar') {
    return <LoadingState title={t('cvBuilder.gast.sparar', 'Sparar ditt CV')} size="lg" />
  }

  const slang = () => {
    rensaGastCv()
    navigate('/cv', { replace: true })
  }

  const rubrik = 'text-lg font-bold text-stone-900 dark:text-stone-100'
  const brod = 'mt-2 text-stone-700 dark:text-stone-300'

  return (
    <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-5">
      {steg === 'fel' && (
        <div role="alert">
          <h2 className={rubrik}>{t('cvBuilder.gast.felRubrik', 'Vi kunde inte spara ditt CV')}</h2>
          <p className={brod}>{t('cvBuilder.gast.felText', 'Det du skrev finns kvar i den här webbläsaren. Försök igen.')}</p>
          <Button className="mt-4" onClick={() => void (somVersion ? spara(true) : kolla())}>
            {t('cvBuilder.gast.forsokIgen', 'Försök igen')}
          </Button>
        </div>
      )}
      {steg === 'finns' && (
        <>
          <h2 className={rubrik}>{t('cvBuilder.gast.finnsRubrik', 'Det finns redan ett CV på ditt konto')}</h2>
          <p className={brod}>
            {t('cvBuilder.gast.finnsText', 'Vi ändrar inte det. Du kan spara det du just skrev som en egen version. Den ligger sedan under Mina CV.')}
          </p>
          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            <Button onClick={() => void spara(true)}>{t('cvBuilder.gast.sparaVersion', 'Spara som egen version')}</Button>
            <Button variant="outline" onClick={slang}>{t('cvBuilder.gast.kasta', 'Ta bort det jag skrev')}</Button>
          </div>
        </>
      )}
      {steg === 'bekrafta' && (
        <>
          <h2 className={rubrik}>{t('cvBuilder.gast.bekraftaRubrik', 'Spara CV:t på ditt konto?')}</h2>
          <p className={brod}>
            {t('cvBuilder.gast.bekraftaText', 'I den här webbläsaren finns ett påbörjat CV. Spara det bara om det var du som skrev det.')}
          </p>
          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            <Button onClick={() => void spara(false)}>{t('cvBuilder.gast.sparaCv', 'Spara CV:t')}</Button>
            <Button variant="outline" onClick={slang}>{t('cvBuilder.gast.kasta', 'Ta bort det jag skrev')}</Button>
          </div>
        </>
      )}
      {steg === 'sparat' && (
        <div role="status">
          <h2 className={rubrik}>{t('cvBuilder.gast.sparatRubrik', 'Ditt CV är sparat')}</h2>
          <p className={brod}>{t('cvBuilder.gast.ocksaTest', 'Du har också gjort ett yrkestest som inte är sparat än.')}</p>
          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            <Link to={GAST_RUTT} className="inline-flex items-center justify-center min-h-[44px] rounded-xl border border-stone-300 dark:border-stone-600 px-5 font-semibold text-stone-900 dark:text-stone-100">
              {t('cvBuilder.gast.sparaTest', 'Spara yrkestestet')}
            </Link>
            <Button onClick={() => navigate(somVersion ? '/cv/my-cvs' : '/cv', { replace: true })}>
              {t('cvBuilder.gast.tillMittCv', 'Till mitt CV')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
