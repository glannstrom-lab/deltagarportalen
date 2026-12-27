/**
 * OnboardingFlow — global welkomstmodal för nya användare.
 *
 * Renders bara om profile.onboarding_completed === false. Vid "Klar" eller
 * "Hoppa över" sätts flaggan till true i Supabase (cross-device-persistens).
 * Hoppa över/Escape sparar dessutom onboarding_progress.valkomstHoppad (FN5).
 * Mounted i Layout.tsx ovanför sidan så den syns första inloggade renderingen.
 *
 * Använder designsystem-tokens (--c-* per aktiv domän, stone-skala).
 */

import { useState, useEffect, type ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  CheckCircle2,
  Target,
  Sparkles,
  FileText,
  Briefcase,
  X,
} from '@/components/ui/icons'
import { useAuthStore } from '@/stores/authStore'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { userApi } from '@/services/userApi'
import { getMyConsultant } from '@/services/myConsultantApi'
import { claimOnboardingSession, releaseOnboardingSession } from '@/lib/onboardingCoordinator'

const ONBOARDING_OWNER_ID = 'global-flow' as const

/**
 * IA3 (2026-09-20): rollerna som arbetar i portalen ska inte mötas av
 * deltagarens välkomstmodal. Alla fyra steg leder till deltagarverktyg
 * (CV-byggaren, intresseguiden, jobbsökningen) och texten tilltalar en
 * arbetssökande — "få stöd från din konsulent" till en konsulent.
 *
 * Företagsskalet monterar aldrig komponenten, så det behöver inte stå här.
 * SUPERADMIN är med flit INTE med: det kontot används för att pröva
 * deltagarvyn i prod och ska bete sig som en deltagare (samma val som i
 * `StartRedirect`, App.tsx).
 */
const ROLLER_UTAN_DELTAGARONBOARDING = ['CONSULTANT', 'ADMIN', 'ARBETSTERAPEUT'] as const

interface Step {
  id: number
  titleKey: string
  fallbackTitle: string
  descriptionKey: string
  fallbackDescription: string
  /** RT5: används bara när vi VET att deltagaren har en konsulent. */
  konsulent?: { key: string; fallback: string }
  icon: ComponentType<{ className?: string }>
  actionKey: string
  fallbackAction: string
  route: string
}

const STEPS: Step[] = [
  {
    id: 1,
    titleKey: 'onboarding.welcome.title',
    fallbackTitle: 'Välkommen till Jobin!',
    descriptionKey: 'onboarding.welcome.description',
    fallbackDescription: 'Här hittar du verktyg för att skapa CV och söka jobb. Vi tar det i din takt.',
    konsulent: {
      key: 'onboarding.welcome.descriptionKonsulent',
      fallback:
        'Här hittar du verktyg för att skapa CV och söka jobb, och du kan få stöd från din konsulent. Vi tar det i din takt.',
    },
    icon: Sparkles,
    actionKey: 'onboarding.welcome.action',
    fallbackAction: 'Kom igång',
    route: '/',
  },
  {
    id: 2,
    titleKey: 'onboarding.cv.title',
    fallbackTitle: 'Skapa ditt CV',
    descriptionKey: 'onboarding.cv.description',
    fallbackDescription:
      'CV-byggaren guidar dig steg för steg. Du kan komma tillbaka och bygga vidare när du har ork.',
    icon: FileText,
    actionKey: 'onboarding.cv.action',
    fallbackAction: 'Bygg CV',
    route: '/cv',
  },
  {
    id: 3,
    titleKey: 'onboarding.interest.title',
    fallbackTitle: 'Hitta passande yrken',
    descriptionKey: 'onboarding.interest.description',
    fallbackDescription:
      'Intresseguiden tar bara några minuter och ger dig personliga yrkesförslag baserat på vad du tycker om.',
    icon: Target,
    actionKey: 'onboarding.interest.action',
    fallbackAction: 'Starta guiden',
    route: '/interest-guide',
  },
  {
    id: 4,
    titleKey: 'onboarding.jobs.title',
    fallbackTitle: 'Sök jobb',
    descriptionKey: 'onboarding.jobs.description',
    fallbackDescription:
      'Tusentals lediga jobb från Arbetsförmedlingen — sök på yrke, plats och anställningstyp.',
    icon: Briefcase,
    actionKey: 'onboarding.jobs.action',
    fallbackAction: 'Sök jobb',
    route: '/job-search',
  },
  {
    id: 5,
    titleKey: 'onboarding.done.title',
    fallbackTitle: 'Du är redo att börja!',
    descriptionKey: 'onboarding.done.description',
    fallbackDescription: 'Allt finns kvar när du vill ta nästa steg.',
    konsulent: {
      key: 'onboarding.done.descriptionKonsulent',
      fallback: 'Allt finns kvar när du vill ta nästa steg. Din konsulent finns här om du behöver hjälp.',
    },
    icon: CheckCircle2,
    actionKey: 'onboarding.done.action',
    fallbackAction: 'Till min vy',
    route: '/',
  },
]

const TUR_NYCKEL = 'jobin_tur_avfardad_'

/** SV1: har den här användaren redan avfärdat välkomstturen i den här webbläsaren? */
function turAvfardad(userId: string | undefined): boolean {
  if (!userId) return false
  try {
    return localStorage.getItem(TUR_NYCKEL + userId) === '1'
  } catch {
    return false // blockerad lagring — databasens flagga får avgöra
  }
}

function minnsTurAvfardad(userId: string | undefined): void {
  if (!userId) return
  try {
    localStorage.setItem(TUR_NYCKEL + userId, '1')
  } catch {
    // Går inte att spara lokalt — databasens flagga (markCompleted) bär valet.
  }
}

export function OnboardingFlow() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { profile, user, updateProfile } = useAuthStore()

  // Lokal state för att kunna stänga snabbt — DB-uppdateringen sker async
  // SV1 (skarpt test 2026-09-29): "avfärdad" levde bara i komponentens state. Monterades
  // modalen om (efter samtyckessteget, eller vid omladdning innan profilen hunnit sparas)
  // kom turen tillbaka och lade sig över andra formulär. Avfärdandet sparas nu per
  // användare i webbläsaren direkt, före nätverksanropet.
  const [dismissed, setDismissedState] = useState<boolean>(() => turAvfardad(user?.id))
  const setDismissed = (v: boolean) => {
    if (v) minnsTurAvfardad(user?.id)
    setDismissedState(v)
  }
  const [currentStep, setCurrentStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [hasSessionClaim, setHasSessionClaim] = useState(false)
  // RT5: false tills svaret säger att det finns en konsulent. Laddning och fel lovar inget.
  const [harKonsulent, setHarKonsulent] = useState(false)

  // IA3: den som arbetar i portalen får aldrig deltagarens välkomstmodal —
  // varken renderad eller claim:ad, så en sido-specifik onboarding inte blockeras
  // av ett claim som ändå inte ritar något.
  const arDeltagarroll = !profile
    ? false
    : !(ROLLER_UTAN_DELTAGARONBOARDING as readonly string[]).includes(profile.activeRole)

  // Visa endast när: inloggad + profil laddad + deltagarroll + ej klar tidigare
  // + ej lokalt avskedad + ingen annan onboarding har redan claim:at sessionen
  // (DESIGN.md §12)
  const shouldShow =
    !!user &&
    !!profile &&
    arDeltagarroll &&
    profile.onboarding_completed === false &&
    !dismissed &&
    !turAvfardad(user?.id) &&
    hasSessionClaim

  // Frequency-cap — denna globala flow ska visas FÖRST (har prioritet över
  // sido-specifika onboardings) men bara om ingen annan claim:at sessionen
  useEffect(() => {
    if (!user || !profile || !arDeltagarroll) return
    if (profile.onboarding_completed !== false || dismissed) return
    if (claimOnboardingSession(ONBOARDING_OWNER_ID)) {
      setHasSessionClaim(true)
      return () => releaseOnboardingSession(ONBOARDING_OWNER_ID)
    }
  }, [user, profile, dismissed, arDeltagarroll])

  const kanVisas = !!user && arDeltagarroll && profile?.onboarding_completed === false
  useEffect(() => {
    if (!kanVisas) return
    let avbruten = false
    getMyConsultant()
      .then((konsulent) => {
        if (!avbruten) setHarKonsulent(!!konsulent)
      })
      .catch(() => {
        if (!avbruten) setHarKonsulent(false)
      })
    return () => {
      avbruten = true
    }
  }, [kanVisas, user?.id])

  // Reset step när modalen visas (t.ex. om användaren stänger och öppnar igen)
  useEffect(() => {
    if (shouldShow) setCurrentStep(0)
  }, [shouldShow])

  // Focus-trap medan modalen är öppen (WCAG 2.4.3 / 2.1.2). Escape avskedar
  // — samma effekt som "Hoppa över" så användaren inte kan fastna.
  const focusTrapRef = useFocusTrap<HTMLDivElement>(shouldShow, {
    // Escape = "Hoppa över", även i databasen — tidigare stängdes turen bara för stunden.
    // FN5: Escape är ett avfärdande, inte ett slutförande — det sparas som "hoppad".
    onEscape: () => { void markCompleted('hoppad') },
    restoreFocus: true,
    autoFocus: true,
  })

  if (!shouldShow) return null

  const step = STEPS[currentStep]
  const Icon = step.icon
  const progress = ((currentStep + 1) / STEPS.length) * 100
  const isLast = currentStep === STEPS.length - 1

  /**
   * FN5: `onboarding_completed` betyder "turen ska inte visas igen" och sätts i båda fallen.
   * Vad som skilde dem åt fanns inte — den som hoppade över såg likadan ut i databasen som
   * den som gick hela vägen, och Översikten kunde därför aldrig erbjuda ett första steg.
   * Ett avfärdande sparas nu också som `onboarding_progress.valkomstHoppad` (jsonb, ingen
   * migration). `updateOnboardingStep` läser först och slår ihop, och kastar vid läsfel —
   * ett läsfel tolkas aldrig som tom progress. Misslyckas flaggan stängs turen ändå:
   * användaren ska inte hållas kvar i en modal för att ett sidoanrop föll.
   */
  const markCompleted = async (utfall: 'klar' | 'hoppad' = 'klar') => {
    if (!profile?.id) return
    setSaving(true)
    try {
      const { error } = await updateProfile({ onboarding_completed: true })
      if (error) console.warn('[Onboarding] kunde inte spara status:', error)
      if (utfall === 'hoppad' && !error) {
        try {
          await userApi.updateOnboardingStep('valkomstHoppad', true)
        } catch (e) {
          console.warn('[Onboarding] kunde inte spara att turen hoppades över:', e)
        }
      }
    } finally {
      setSaving(false)
      setDismissed(true)
    }
  }

  const handleNext = () => {
    if (isLast) {
      void markCompleted('klar')
    } else {
      setCurrentStep(currentStep + 1)
    }
  }

  const handleBack = () => {
    if (currentStep > 0) setCurrentStep(currentStep - 1)
  }

  const handleAction = () => {
    // RT4: på första rutan betyder "Kom igång" nästa ruta, inte att turen är klar.
    if (currentStep === 0) {
      handleNext()
      return
    }
    // Sista steget = "klar" + behåll på dashboard. Övriga steg = navigera till
    // resp. sida och stäng modalen (markeras som klar).
    void markCompleted('klar')
    navigate(step.route)
  }

  const handleSkip = () => {
    void markCompleted('hoppad')
  }

  return (
    <div
      ref={focusTrapRef}
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="bg-white dark:bg-stone-900 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-stone-200 dark:border-stone-700">
        {/* Progress bar */}
        <div className="h-1 bg-stone-100 dark:bg-stone-800">
          <div
            className="h-full bg-[var(--c-solid)] transition-all duration-300"
            style={{ width: `${progress}%` }}
            aria-hidden="true"
          />
        </div>

        <div className="p-6 sm:p-8">
          <div className="flex justify-between items-center mb-6">
            <span className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 tabular-nums">
              {t('onboarding.stepProgress', { current: currentStep + 1, total: STEPS.length, defaultValue: 'Steg {{current}} av {{total}}' })}
            </span>
            <button
              onClick={handleSkip}
              disabled={saving}
              className="inline-flex items-center gap-1 text-sm text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200 transition-colors disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" />
              {t('onboarding.skip', 'Hoppa över')}
            </button>
          </div>

          {/* Steg 1: välkomst-illustration. Övriga steg: domän-pastell ikon-tile. */}
          {currentStep === 0 ? (
            <img
              src="/illustrations/spot-valkommen.webp"
              alt=""
              aria-hidden="true"
              className="w-28 h-28 mx-auto mb-6 select-none"
            />
          ) : (
            <div className="w-20 h-20 rounded-2xl bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/40 flex items-center justify-center mx-auto mb-6">
              <Icon className="w-10 h-10 text-[var(--c-solid)]" />
            </div>
          )}

          <h2
            id="onboarding-title"
            className="text-2xl font-bold text-stone-900 dark:text-stone-100 text-center mb-3"
          >
            {t(step.titleKey, step.fallbackTitle)}
          </h2>
          <p className="text-stone-600 dark:text-stone-300 text-center mb-8 leading-relaxed">
            {harKonsulent && step.konsulent
              ? t(step.konsulent.key, step.konsulent.fallback)
              : t(step.descriptionKey, step.fallbackDescription)}
          </p>

          <div className="flex gap-3">
            {currentStep > 0 && (
              <Button variant="outline" onClick={handleBack} disabled={saving} className="flex-1">
                {t('onboarding.back', 'Tillbaka')}
              </Button>
            )}
            {!isLast && currentStep > 0 && (
              <button
                onClick={handleNext}
                disabled={saving}
                className={cn(
                  'flex-1 py-3 px-4 rounded-xl font-medium',
                  'border border-[var(--c-solid)] text-[var(--c-text)] dark:text-[var(--c-solid)]',
                  'hover:bg-[var(--c-bg)] dark:hover:bg-[var(--c-bg)]/30',
                  'transition-colors disabled:opacity-50'
                )}
              >
                {t('onboarding.nextStep', 'Nästa')}
              </button>
            )}
            <button
              onClick={handleAction}
              disabled={saving}
              className={cn(
                'flex-1 py-3 px-4 rounded-xl font-medium',
                'bg-[var(--c-solid)] text-white',
                'hover:brightness-95 transition-all',
                'inline-flex items-center justify-center gap-2',
                'disabled:opacity-50'
              )}
            >
              {t(step.actionKey, step.fallbackAction)}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default OnboardingFlow
