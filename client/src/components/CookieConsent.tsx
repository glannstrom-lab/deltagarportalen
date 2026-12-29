/* eslint-disable react-refresh/only-export-components -- legitim samexistens av komponent + context/konstant/helper-export */
/**
 * Cookie Consent Banner
 * GDPR-compliant cookie consent with granular control
 */

import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'

export interface CookiePreferences {
  necessary: boolean // Always true, cannot be disabled
  analytics: boolean // Sentry error tracking
}

const COOKIE_CONSENT_KEY = 'jobin_cookie_consent'
const COOKIE_PREFERENCES_KEY = 'jobin_cookie_preferences'

/**
 * TR1: CSS-variabel med bannerns höjd medan den syns. Konsumenter: Login och
 * Register (bottenpadding på den yttersta behållaren). Tom när bannern är stängd.
 */
export const COOKIE_BANNER_HEIGHT_VAR = '--cookie-banner-h'
/** Bottenpadding för publika sidor utan bottennav: p-4 + bannerns höjd. */
export const PUBLIC_PAGE_BOTTOM_PADDING = `calc(1rem + var(${COOKIE_BANNER_HEIGHT_VAR}, 0px))`

export function getCookieConsent(): boolean {
  return localStorage.getItem(COOKIE_CONSENT_KEY) === 'true'
}

export function getCookiePreferences(): CookiePreferences {
  const stored = localStorage.getItem(COOKIE_PREFERENCES_KEY)
  if (stored) {
    try {
      return JSON.parse(stored)
    } catch {
      // Invalid JSON, return defaults
    }
  }
  return { necessary: true, analytics: false }
}

export function hasAnalyticsConsent(): boolean {
  return getCookieConsent() && getCookiePreferences().analytics
}

export function CookieConsent() {
  const { t } = useTranslation()
  const [show, setShow] = useState(false)
  const [showCustomize, setShowCustomize] = useState(false)
  const [preferences, setPreferences] = useState<CookiePreferences>({
    necessary: true,
    analytics: false
  })

  useEffect(() => {
    // Check if consent has been given
    const hasConsent = getCookieConsent()
    if (!hasConsent) {
      // Small delay to prevent flash on fast page loads
      const timer = setTimeout(() => setShow(true), 500)
      return () => clearTimeout(timer)
    }
  }, [])

  const saveConsent = (prefs: CookiePreferences) => {
    localStorage.setItem(COOKIE_CONSENT_KEY, 'true')
    localStorage.setItem(COOKIE_PREFERENCES_KEY, JSON.stringify(prefs))
    setShow(false)

    // Dispatch event for Sentry to react
    window.dispatchEvent(new CustomEvent('cookie-consent-updated', { detail: prefs }))
  }

  const handleAcceptAll = () => {
    saveConsent({ necessary: true, analytics: true })
  }

  const handleAcceptNecessary = () => {
    saveConsent({ necessary: true, analytics: false })
  }

  const handleSaveCustom = () => {
    saveConsent(preferences)
  }

  /* TR1 (2026-09-24): på /login och /register finns inget bottennav, så
     bannern låg rakt över "Skapa ett konto" (elementFromPoint gav bannerns
     div i både 1280×800 och 390×844). Bannern publicerar därför sin höjd i
     `--cookie-banner-h` medan den syns; de publika auth-sidorna lägger den
     som bottenpadding så att allt innehåll går att skrolla fram ovanför den.
     Variabeln tas bort när bannern stängs. Den inloggade appen läser den
     inte — där gäller fortfarande UX10:s `--bottom-nav-h` ovan. */
  const [bannerEl, setBannerEl] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!bannerEl) return
    const root = document.documentElement
    const matt = () => {
      root.style.setProperty(COOKIE_BANNER_HEIGHT_VAR, `${Math.round(bannerEl.getBoundingClientRect().height)}px`)
    }
    matt()
    // KC18 (WCAG 2.4.11): tabbar man ned i sidan ska det fokuserade skrollas
    // ovanför bannern, inte hamna bakom den.
    root.style.scrollPaddingBottom = `var(${COOKIE_BANNER_HEIGHT_VAR})`
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(matt) : null
    ro?.observe(bannerEl)
    window.addEventListener('resize', matt)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', matt)
      root.style.removeProperty(COOKIE_BANNER_HEIGHT_VAR)
      root.style.scrollPaddingBottom = ''
    }
  }, [bannerEl])

  if (!show) return null

  return (
    /* UX10 (2026-07-27): wrappern låg som `fixed bottom-0 … z-50 p-4` rakt över
       HubBottomNav (`z-30`, 64 px) och gjorde ALLA FEM hubbar otappbara på mobil
       vid första besöket — hit-test gav 5/5 blockerade knappar på 390×844 och
       360×640. Två ändringar löser det:
         1. `pointer-events-none` på wrappern + `pointer-events-auto` på kortet,
            så den osynliga paddingytan inte längre äter tappar.
         2. Bottenpadding = 1rem + `--bottom-nav-h`, som HubBottomNav sätter när
            det är monterat. Där navet finns lämnar kortet plats åt det; på
            publika sidor (login, registrering) är variabeln 0 och kortet ligger
            kvar exakt där det låg — annars hade fixen skjutit upp kortet över
            inloggningsknappen på mobil. */
    <div
      ref={setBannerEl}
      data-cookie-banner=""
      className="fixed bottom-0 left-0 right-0 z-50 px-2 pt-2 md:px-6 md:pt-6 pointer-events-none"
      style={{ paddingBottom: 'calc(0.5rem + var(--bottom-nav-h, 0px))' }}
    >
      {/* TT2 (2026-12-27): banderollen tog halva mobilskärmen och låg över
          startsidans knappar. Nu en mening, två lika tunga val på en rad och
          en rad med länken till policyn och Anpassa. */}
      <section
        aria-labelledby="cookie-banner-titel"
        className="max-w-2xl max-h-[70dvh] overflow-y-auto mx-auto bg-white dark:bg-stone-800 rounded-2xl shadow-2xl border border-stone-200 dark:border-stone-700 px-3 pt-3 pb-1 sm:px-5 sm:pt-4 pointer-events-auto"
      >
        <h2 id="cookie-banner-titel" className="sr-only">
          {t('cookieConsent.title')}
        </h2>
        <p className="text-sm leading-5 text-stone-700 dark:text-stone-300 mb-2">
          {t('cookieConsent.kort', 'Vi använder cookies som behövs. Felspårning väljer du själv.')}
        </p>

        {showCustomize && (
          <div className="space-y-3 mb-3 p-3 bg-stone-50 dark:bg-stone-900 rounded-xl">
            {/* Necessary - Always enabled */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium text-stone-800 dark:text-stone-200">
                  {t('cookieConsent.necessary')}
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {t('cookieConsent.necessaryDesc')}
                </p>
              </div>
              <span className="text-xs text-stone-600 dark:text-stone-400 flex-shrink-0">
                {t('settings.privacy.consent.required')}
              </span>
            </div>

            {/* Analytics - Optional */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium text-stone-800 dark:text-stone-200">
                  {t('cookieConsent.analytics')}
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {t('cookieConsent.analyticsDesc')}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.analytics}
                aria-label={t('cookieConsent.analytics')}
                onClick={() => setPreferences(p => ({ ...p, analytics: !p.analytics }))}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center flex-shrink-0"
              >
                <span
                  className={`w-10 h-6 rounded-full flex items-center px-1 transition-colors ${
                    preferences.analytics
                      ? 'bg-green-500 justify-end'
                      : 'bg-stone-300 dark:bg-stone-600 justify-start'
                  }`}
                >
                  <span className="w-4 h-4 bg-white rounded-full shadow" />
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Samma variant på båda: att tacka nej är lika lätt som att tacka ja. */}
        {showCustomize ? (
          <Button variant="secondary" size="sm" onClick={handleSaveCustom} className="w-full min-h-[44px]">
            {t('cookieConsent.save')}
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="sm" onClick={handleAcceptAll} className="min-h-[44px] px-2">
              {t('cookieConsent.acceptAll')}
            </Button>
            <Button variant="secondary" size="sm" onClick={handleAcceptNecessary} className="min-h-[44px] px-2">
              {t('cookieConsent.acceptNecessary')}
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 text-sm">
          <Link
            to="/privacy"
            className="inline-flex items-center min-h-[44px] underline underline-offset-2 text-stone-700 dark:text-stone-300"
          >
            {t('cookieConsent.privacyPolicy')}
          </Link>
          <button
            type="button"
            aria-expanded={showCustomize}
            onClick={() => setShowCustomize(v => !v)}
            className="inline-flex items-center min-h-[44px] underline underline-offset-2 text-stone-700 dark:text-stone-300"
          >
            {showCustomize ? t('cookieConsent.tillbaka', 'Tillbaka') : t('cookieConsent.customize')}
          </button>
        </div>
      </section>
    </div>
  )
}

export default CookieConsent
