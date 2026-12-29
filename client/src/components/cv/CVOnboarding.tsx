/* eslint-disable react-refresh/only-export-components -- legitim samexistens av komponent + context/konstant/helper-export */
/**
 * CV Builder Onboarding / Walkthrough
 * Guides first-time users through the CV creation process
 */

import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  X, ChevronRight, ChevronLeft, Sparkles, CheckCircle,
  FileText, User, Briefcase, Award, Eye
} from '@/components/ui/icons'
import { claimOnboardingSession, releaseOnboardingSession } from '@/lib/onboardingCoordinator'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { useAuthStore } from '@/stores/authStore'

const ONBOARDING_OWNER_ID = 'cv-builder' as const

/** Gamla, GLOBALA nyckeln (före SV8/EG4). Läses fortfarande som "redan avfärdad". */
const GAMMAL_NYCKEL = 'cv-onboarding-completed'
/** SV8/EG4: avfärdandet bor per användare, samma mönster som OnboardingFlow (`jobin_tur_avfardad_`). */
const TUR_NYCKEL = 'jobin_tur_avfardad_cv_'

/** Har den här användaren redan avfärdat CV-turen i den här webbläsaren? */
export function cvTurAvfardad(userId?: string | null): boolean {
  try {
    if (localStorage.getItem(GAMMAL_NYCKEL)) return true
    return !!userId && localStorage.getItem(TUR_NYCKEL + userId) === '1'
  } catch {
    return false
  }
}

/** Minns att turen är avfärdad. Utan användar-id (ej inloggad) faller den tillbaka på den gamla nyckeln. */
export function minnsCvTurAvfardad(userId?: string | null): void {
  try {
    localStorage.setItem(userId ? TUR_NYCKEL + userId : GAMMAL_NYCKEL, userId ? '1' : 'true')
  } catch {
    // blockerad lagring — turen får komma tillbaka nästa gång
  }
}

/** Har användaren svarat på cookiebannern? Nyckeln ägs av CookieConsent. */
function hasAnsweredCookieBanner(): boolean {
  try {
    return localStorage.getItem('jobin_cookie_consent') !== null
  } catch {
    // Blockerad storage: banner och guide beter sig som om svaret finns, så
    // guiden inte blir onåbar för den som kör med hårda integritetsinställningar.
    return true
  }
}

interface OnboardingStep {
  id: string
  target: string
  icon: React.ElementType
}
// Texterna bor i cv.onboarding.steps.<id> (sv/en) — guiden var hårdkodad
// svenska i engelskt läge (driftgenomgången 2026-09-22).

const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'welcome',
    target: '',
    icon: Sparkles,
  },
  {
    id: 'design',
    target: 'step-1',
    icon: FileText,
  },
  {
    id: 'personal',
    target: 'step-2',
    icon: User,
  },
  {
    id: 'profile',
    target: 'step-3',
    icon: FileText,
  },
  {
    id: 'experience',
    target: 'step-4',
    icon: Briefcase,
  },
  {
    id: 'skills',
    target: 'step-5',
    icon: Award,
  },
  {
    id: 'preview',
    target: '',
    icon: Eye,
  }
]

interface CVOnboardingProps {
  onComplete: () => void
  onSkip: () => void
}

export function CVOnboarding({ onComplete, onSkip }: CVOnboardingProps) {
  const { t } = useTranslation()
  const [currentStep, setCurrentStep] = useState(0)
  const [isVisible, setIsVisible] = useState(false) // start dold, claim:a session först
  const { user } = useAuthStore()
  const userId = user?.id

  const handleSkip = () => {
    minnsCvTurAvfardad(userId)
    setIsVisible(false)
    onSkip()
  }

  /**
   * UX19 (2026-08-04): modalen var ingen dialog. Escape stängde inte, klick
   * utanför stängde inte, role/aria-modal saknades, fokus flyttades aldrig in
   * (activeElement = BODY) och de 14 första tabbstoppen låg UTANFÖR modalen på
   * den mörklagda sidan bakom. Enda utvägen var X-ikonen, som saknade
   * tillgängligt namn. Portalen hade redan rätt lösning — `useFocusTrap`
   * används av 13 andra modaler; den här hade bara aldrig kopplats in.
   */
  const modalRef = useFocusTrap<HTMLDivElement>(isVisible, { onEscape: handleSkip })

  // Check if user has seen onboarding before + claim session (DESIGN.md §12)
  useEffect(() => {
    if (cvTurAvfardad(userId)) return

    /**
     * UX16-bonus (2026-08-04): vid förstagångsbesök låg cookiekortet (z-50,
     * fixerat i botten) ovanpå den här modalen (också z-50) så att guidens egna
     * knappar inte gick att trycka. Två saker som båda kräver ett svar kan inte
     * ligga på varandra — cookiebeslutet kommer först, guiden när det är taget.
     */
    if (!hasAnsweredCookieBanner()) {
      const onAnswered = () => {
        if (claimOnboardingSession(ONBOARDING_OWNER_ID)) setIsVisible(true)
      }
      window.addEventListener('cookie-consent-updated', onAnswered)
      return () => {
        window.removeEventListener('cookie-consent-updated', onAnswered)
        releaseOnboardingSession(ONBOARDING_OWNER_ID)
      }
    }

    // Frequency-cap: släpp endast EN onboarding per session
    if (!claimOnboardingSession(ONBOARDING_OWNER_ID)) return
    setIsVisible(true)
    return () => releaseOnboardingSession(ONBOARDING_OWNER_ID)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- engångsprenumeration vid montering, se ovan
  }, [])

  if (!isVisible) return null

  const step = ONBOARDING_STEPS[currentStep]
  const isFirstStep = currentStep === 0
  const isLastStep = currentStep === ONBOARDING_STEPS.length - 1
  const Icon = step.icon

  const handleNext = () => {
    if (isLastStep) {
      completeOnboarding()
    } else {
      setCurrentStep(currentStep + 1)
    }
  }

  const handlePrevious = () => {
    setCurrentStep(currentStep - 1)
  }

  const completeOnboarding = () => {
    minnsCvTurAvfardad(userId)
    setIsVisible(false)
    onComplete()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-in fade-in duration-300"
      onClick={handleSkip}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cv-onboarding-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg max-h-[calc(100dvh-2rem)] bg-white dark:bg-stone-900 rounded-2xl shadow-2xl overflow-y-auto animate-in zoom-in-95 duration-300"
      >
        {/* Header with progress */}
        <div className="bg-[var(--c-solid)] p-6 text-white">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-white/20 rounded-lg">
                <Icon className="w-6 h-6" />
              </div>
              {/* Helvit, inte /80: 80 % vitt på persika (--c-solid) ger 3,79:1 (axe, 2026-09-24) */}
              <span className="text-sm font-medium text-white">
                {t('cv.onboarding.stepOf', { current: currentStep + 1, total: ONBOARDING_STEPS.length })}
              </span>
            </div>
            <button
              onClick={handleSkip}
              aria-label={t('cv.onboarding.closeGuide')}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          
          {/* Progress bar */}
          <div className="h-1 bg-white/20 rounded-full overflow-hidden">
            <div 
              className="h-full bg-white rounded-full transition-all duration-500"
              style={{ width: `${((currentStep + 1) / ONBOARDING_STEPS.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          <h2 id="cv-onboarding-title" className="text-xl sm:text-2xl font-bold text-stone-800 dark:text-stone-100 mb-3">
            {t(`cv.onboarding.steps.${step.id}.title`)}
          </h2>
          <p className="text-stone-600 dark:text-stone-400 mb-6 leading-relaxed">
            {t(`cv.onboarding.steps.${step.id}.description`)}
          </p>

          {/* Tip box */}
          <div className="bg-[var(--c-bg)] border border-[var(--c-accent)]/40 rounded-xl p-4 mb-6">
            <div className="flex gap-3">
              <Sparkles className="w-5 h-5 text-[var(--c-solid)] flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-[var(--c-text)] mb-1">{t('cv.onboarding.tipLabel')}</p>
                <p className="text-sm text-[var(--c-text)]">{t(`cv.onboarding.steps.${step.id}.tip`)}</p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between">
            <button
              onClick={handlePrevious}
              disabled={isFirstStep}
              className={`
                flex items-center gap-1 px-4 py-2 rounded-lg font-medium transition-colors
                ${isFirstStep
                  ? 'text-stone-300 dark:text-stone-600 cursor-not-allowed'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }
              `}
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              {t('cv.onboarding.back')}
            </button>

            <div className="flex gap-2">
              <button
                onClick={handleSkip}
                className="px-4 py-2 text-stone-700 dark:text-stone-300 hover:text-stone-700 dark:hover:text-stone-100 font-medium transition-colors"
              >
                {t('cv.onboarding.skip')}
              </button>
              <button
                onClick={handleNext}
                className="flex items-center gap-1 px-6 py-2 bg-[var(--c-solid)] text-white rounded-lg hover:bg-[var(--c-text)] font-medium transition-colors"
              >
                {isLastStep ? (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    {t('cv.onboarding.start')}
                  </>
                ) : (
                  <>
                    {t('cv.onboarding.next')}
                    <ChevronRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Step indicators. Inte på mobil: mobile.css ger varje knapp 48 px, så
            sju prickar blev 7 × 48 och sköt ut över rutans högerkant
            (mobilgenomgången 2026-10-10). Huvudet säger redan "Steg 1 av 7"
            och har en förloppslinje. */}
        <div className="hidden sm:flex justify-center gap-1.5 pb-4">
          {ONBOARDING_STEPS.map((s, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentStep(idx)}
              aria-label={t('cv.onboarding.goToStep', { current: idx + 1, total: ONBOARDING_STEPS.length, title: t(`cv.onboarding.steps.${s.id}.title`) })}
              aria-current={idx === currentStep ? 'step' : undefined}
              className={`
                w-2 h-2 rounded-full transition-colors
                ${idx === currentStep ? 'bg-[var(--c-solid)]' :
                  idx < currentStep ? 'bg-[var(--c-accent)]' : 'bg-stone-200 dark:bg-stone-700'}
              `}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

// Reset onboarding (for testing or if user wants to see it again)
export function resetOnboarding(userId?: string | null) {
  localStorage.removeItem(GAMMAL_NYCKEL)
  if (userId) localStorage.removeItem(TUR_NYCKEL + userId)
}

// Check if onboarding should be shown
export function shouldShowOnboarding(userId?: string | null): boolean {
  return !cvTurAvfardad(userId)
}
