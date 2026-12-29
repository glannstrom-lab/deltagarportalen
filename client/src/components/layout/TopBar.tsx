/**
 * TopBar Component - LinkedIn-inspired minimal design
 * Clean icons without backgrounds, subtle hover states
 */

import { Link, useNavigate, useLocation } from 'react-router-dom'
import {
  Moon,
  Sun,
  LogOut,
  Settings,
  HelpCircle,
  ChevronDown,
  Globe,
  Focus,
  MessageSquarePlus,
} from '@/components/ui/icons'
import { useTyckTillStore } from '@/stores/tyckTillStore'
import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { arLattSvenska, sattLattSvenska } from '@/i18n/lattSvenska'
import { useAuthStore } from '@/stores/authStore'
import { useTheme } from '@/contexts/ThemeContext'
import { cn } from '@/lib/utils'
import { supabase } from '@/lib/supabase'
import { OptimizedImage } from '@/components/ui/OptimizedImage'
import { NotificationBell } from '@/components/notifications/NotificationBell'
import { LanguageSwitcher } from './LanguageSwitcher'
import { GoogleTranslate } from './GoogleTranslate'
import { useFocusMode } from '@/components/FocusModeProvider'
import CrisisSupport from '@/components/CrisisSupport'
import { oppnaPalett } from '@/lib/palettEvent'
import { HubNav } from './TopNav'
import { arKonsulentvy } from './konsulentNav'
import { getActiveHub } from './navigation'
import { isTopNavEnabled } from '@/config/features'
import { Search } from '@/components/ui/icons'

interface UserProfile {
  first_name: string
  last_name: string
  profile_image_url?: string
}

export function TopBar() {
  const { t, i18n } = useTranslation()
  const { isDark, toggleDarkMode } = useTheme()
  // Knappen speglar den globala inställningen (UX11)
  const { isFocusModeEnabled: isFocusMode, toggleFocusMode } = useFocusMode()
  const [showUserMenu, setShowUserMenu] = useState(false)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const { signOut, user } = useAuthStore()
  const oppnaTyckTill = useTyckTillStore((s) => s.oppna)
  const menuRef = useRef<HTMLDivElement>(null)
  // N1 (2026-09-10): en 3 px linje under raden i den aktiva hubbens färg —
  // billigaste möjliga "du är här". Byter färg när man byter hubb. Översikt
  // (och sidor utanför hubbarna) får mint, hubbens egen.
  const aktivHubDomain = getActiveHub(location.pathname)?.domain ?? 'action'

  useEffect(() => {
    if (!user) return
    let aktiv = true
    supabase
      .from('profiles')
      .select('first_name, last_name, profile_image_url')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!aktiv) return
        // Felet lästes tidigare inte ut alls — ett äkta läsfel gav samma
        // tysta "inget namn/avatar" som en momentant saknad profilrad, utan
        // spår i loggen. maybeSingle() + explicit loggning ger diagnostik
        // utan att ändra den vänliga degraderingen i UI:t.
        if (error) { console.error('TopBar: kunde inte läsa profilen', error); return }
        if (data) setProfile(data)
      })
    return () => { aktiv = false }
  }, [user])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false)
      }
    }
    if (showUserMenu) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showUserMenu])

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  // Shared icon button style - clean minimal design
  // DESIGN.md §10 — touch-targets ≥ 44 px på mobil (WCAG 2.1 AA SC 2.5.5).
  // Visuell ikon-yta är liten (8x8 desktop) men hela klickytan är 44x44 mobil.
  const iconButtonClass = cn(
    'min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0',
    'w-11 h-11 sm:w-8 sm:h-8 lg:w-7 lg:h-7 flex items-center justify-center rounded-lg',
    'text-stone-500 dark:text-stone-400',
    'hover:bg-stone-100 dark:hover:bg-stone-800',
    'active:bg-stone-200 dark:active:bg-stone-700',
    'transition-colors'
  )

  return (
    <header className="bg-white dark:bg-stone-900 px-3 sm:px-4 pt-1.5 lg:pt-0.5 sticky top-0 z-40">
      {/* data-nav-tat: se undantaget i styles/mobile.css. Den globala
          48px-touchregeln saknar @media och blåste upp logga, sökruta och
          varje ikonknapp även med mus. */}
      <div className="flex items-center justify-between" data-nav-tat="">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2">
          <OptimizedImage
            src="/logo-icon.svg"
            alt="Jobin"
            loading="eager"
            className="h-6 sm:h-8 lg:h-6 w-auto object-contain"
          />
          <div className="hidden sm:block">
            <span className="text-lg font-semibold text-stone-800 dark:text-stone-100">
              jobin<span className="text-[var(--c-text)] dark:text-[var(--c-solid)]">.se</span>
            </span>
          </div>
        </Link>

        {/* Steg 2: huvudkategorierna ligger i SAMMA rad som logga, sök och
            profil — inte i en egen rad under. Tre staplade barer på desktop
            (TopBar + kategorier + undersidor) åt oproportionerligt mycket
            höjd, och skissen visade två. Undersidesraden renderas av Layout. */}
        {isTopNavEnabled() && (
          <div className="hidden lg:block shrink-0 ml-3" data-focus-chrome="topnav">
            <HubNav variant="inline" />
          </div>
        )}

        {/* Sök — den SYNLIGA vägen in i kommandopaletten.
            Paletten skickades först med enbart Ctrl/⌘ K och ingen affordans:
            en funktion som ska lösa "svårt att hitta saker", omöjlig att hitta.
            För målgruppen är en tangentgenväg inte en väg in.

            På desktop en ruta som ser sökbar ut och visar genvägen; på mobil
            en ikonknapp, eftersom det inte finns något tangentbord att trycka
            Ctrl+K på. Mobilen är alltså den som behöver den här mest. */}
        <button
          type="button"
          onClick={oppnaPalett}
          aria-label={t('palette.placeholder', 'Sök efter en sida eller ett verktyg')}
          className="hidden xl:flex items-center gap-2 mx-3 flex-1 max-w-[220px] px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:border-stone-300 dark:hover:border-stone-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-solid)]"
        >
          <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="text-[0.8125rem] truncate">{t('palette.trigger', 'Sök …')}</span>
          <kbd className="ml-auto text-[0.625rem] font-mono border border-stone-200 dark:border-stone-700 rounded px-1 py-px shrink-0">
            Ctrl K
          </kbd>
        </button>

        {/* Actions */}
        <div className="flex items-center gap-0.5 sm:gap-1">
          {/* Sök på mobil — ikon, eftersom rutan ovan inte får plats */}
          <button
            type="button"
            onClick={oppnaPalett}
            aria-label={t('palette.placeholder', 'Sök efter en sida eller ett verktyg')}
            className="xl:hidden w-11 h-11 lg:w-9 lg:h-9 flex items-center justify-center rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-solid)]"
          >
            <Search className="w-5 h-5" aria-hidden="true" />
          </button>

          {/* Language Switcher - hidden on mobile, döljs i fokusläge */}
          <div className="hidden sm:block" data-focus-chrome="topbar-extras">
            <LanguageSwitcher />
          </div>

          {/* Google Translate - hidden on mobile, döljs i fokusläge */}
          <div className="hidden md:block" data-focus-chrome="topbar-extras">
            <GoogleTranslate />
          </div>

          {/* Focus Mode Toggle — alltid synlig så användaren kan slå av */}
          <button
            onClick={toggleFocusMode}
            className={cn(
              iconButtonClass,
              isFocusMode && 'bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/50 text-[var(--c-text)] dark:text-[var(--c-solid)]'
            )}
            title={isFocusMode ? t('topbar.focusModeOff', 'Stäng av fokusläge') : t('topbar.focusModeOn', 'Slå på fokusläge')}
            aria-label={isFocusMode ? t('topbar.focusModeOff', 'Stäng av fokusläge') : t('topbar.focusModeOn', 'Slå på fokusläge')}
            aria-pressed={isFocusMode}
          >
            <Focus size={16} className="sm:w-[18px] sm:h-[18px]" />
          </button>

          {/* Dark Mode Toggle */}
          <button
            onClick={toggleDarkMode}
            className={iconButtonClass}
            title={isDark ? t('topbar.lightMode') : t('topbar.darkMode')}
            aria-label={isDark ? t('topbar.lightMode') : t('topbar.darkMode')}
          >
            {isDark ? <Sun size={16} className="sm:w-[18px] sm:h-[18px]" /> : <Moon size={16} className="sm:w-[18px] sm:h-[18px]" />}
          </button>

          {/* Vanliga frågor — döljs i fokusläge */}
          <Link
            to="/help"
            data-focus-chrome="topbar-extras"
            className="hidden sm:flex w-8 h-8 items-center justify-center rounded-lg text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 active:bg-stone-200 dark:active:bg-stone-700 transition-colors"
            title={t('topbar.faq', 'Vanliga frågor')}
            aria-label={t('topbar.faq', 'Vanliga frågor')}
          >
            <HelpCircle size={18} />
          </Link>

          {/* Behöver du prata? — Crisis Support behålls i fokusläge.
              RR21 (rollspelet 2026-09-27): deltagarens krisknapp hör inte
              hemma i konsulentens arbetsverktyg — visas inte under /consultant. */}
          {!arKonsulentvy(location.pathname) && <CrisisSupport variant="inline" />}

          {/* Notifications — distraktion, döljs i fokusläge */}
          <div data-focus-chrome="topbar-extras">
            <NotificationBell variant="compact" />
          </div>

          {/* Divider - hidden on mobile, döljs i fokusläge */}
          <div className="hidden sm:block h-5 w-px bg-stone-200 dark:bg-stone-700/50 mx-1" data-focus-chrome="topbar-extras" />

          {/* User Menu */}
          {/* KC18: Escape stänger och ger fokus tillbaka; menyn stängs också när
              fokus lämnar den, så att den inte ligger över det man tabbat till. */}
          <div
            className="relative"
            ref={menuRef}
            onKeyDown={(e) => {
              if (e.key !== 'Escape' || !showUserMenu) return
              e.stopPropagation()
              setShowUserMenu(false)
              menuRef.current?.querySelector('button')?.focus()
            }}
            onBlur={(e) => {
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setShowUserMenu(false)
            }}
          >
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className={cn(
                'flex items-center gap-1 sm:gap-1.5 p-0.5 rounded-lg transition-colors',
                'hover:bg-stone-100 dark:hover:bg-stone-800',
                showUserMenu && 'bg-stone-100 dark:bg-stone-800'
              )}
              aria-expanded={showUserMenu}
              aria-haspopup="menu"
              // D28 (2026-09-12): utan namn hette knappen bara förnamnets initial
              // ("C") för skärmläsare. Mobilens motsvarighet heter redan "Min profil".
              aria-label={t('topbar.profile')}
            >
              {/* Avatar */}
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/30 flex items-center justify-center overflow-hidden">
                {profile?.profile_image_url ? (
                  <img src={profile.profile_image_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-[var(--c-text)] text-[0.625rem] sm:text-xs font-semibold">
                    {profile?.first_name?.[0] || user?.email?.[0]?.toUpperCase() || '?'}
                  </span>
                )}
              </div>
              <ChevronDown
                size={12}
                className={cn(
                  'text-stone-400 transition-transform hidden sm:block',
                  showUserMenu && 'rotate-180'
                )}
              />
            </button>

            {/* Dropdown */}
            {showUserMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
                <div className="absolute right-0 top-full mt-1.5 sm:mt-2 w-60 sm:w-64 bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-700/50 shadow-lg overflow-hidden z-50">
                  {/* User Info */}
                  <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-stone-100 dark:border-stone-800">
                    <div className="flex items-center gap-2.5 sm:gap-3">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-stone-100 dark:bg-stone-800 flex items-center justify-center overflow-hidden">
                        {profile?.profile_image_url ? (
                          <img src={profile.profile_image_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-stone-600 dark:text-stone-300 text-base sm:text-lg font-medium">
                            {profile?.first_name?.[0] || user?.email?.[0]?.toUpperCase() || '?'}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm sm:text-base font-medium text-stone-800 dark:text-stone-100 truncate">
                          {profile?.first_name ? `${profile.first_name} ${profile.last_name}` : t('topbar.welcome')}
                        </p>
                        <p className="text-[0.625rem] sm:text-xs text-stone-500 dark:text-stone-400 truncate">{user?.email}</p>
                      </div>
                    </div>
                    <Link
                      to="/profile"
                      onClick={() => setShowUserMenu(false)}
                      className="mt-2.5 sm:mt-3 block w-full text-center py-1.5 text-xs sm:text-sm font-medium text-[var(--c-text)] dark:text-[var(--c-solid)] border border-[var(--c-solid)] dark:border-[var(--c-solid)]/50 rounded-lg hover:bg-[var(--c-bg)] dark:hover:bg-[var(--c-bg)]/30 transition-colors"
                    >
                      {t('topbar.viewProfile', 'Visa profil')}
                    </Link>
                  </div>

                  <div className="p-1.5">
                    {/* Language switcher - mobile only */}
                    <div className="sm:hidden px-3 py-2.5">
                      <div className="flex items-center gap-3 mb-2">
                        <Globe size={18} className="text-stone-400" />
                        <span className="text-sm text-stone-600 dark:text-stone-300">{t('language.label')}</span>
                      </div>
                      <div className="flex gap-2 ml-7">
                        <button
                          onClick={() => { if (arLattSvenska()) void sattLattSvenska(false); i18n.changeLanguage('sv') }}
                          className={cn(
                            'px-3 py-1 text-xs font-medium rounded-full transition-colors',
                            i18n.language === 'sv' && !arLattSvenska()
                              ? 'bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/30 text-[var(--c-text)]'
                              : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600'
                          )}
                        >
                          Svenska
                        </button>
                        <button
                          onClick={() => { void sattLattSvenska(true) }}
                          className={cn(
                            'px-3 py-1 text-xs font-medium rounded-full transition-colors',
                            i18n.language === 'sv' && arLattSvenska()
                              ? 'bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/30 text-[var(--c-text)]'
                              : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600'
                          )}
                        >
                          Lätt svenska
                        </button>
                        <button
                          onClick={() => i18n.changeLanguage('en')}
                          className={cn(
                            'px-3 py-1 text-xs font-medium rounded-full transition-colors',
                            i18n.language === 'en'
                              ? 'bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/30 text-[var(--c-text)]'
                              : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-600'
                          )}
                        >
                          English
                        </button>
                      </div>
                    </div>

                    <div className="sm:hidden my-1 mx-3 border-t border-stone-100 dark:border-stone-800" />

                    <Link
                      to="/settings"
                      onClick={() => setShowUserMenu(false)}
                      className="flex items-center gap-2.5 sm:gap-3 px-3 py-2 sm:py-2.5 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors"
                    >
                      <Settings size={16} className="sm:w-[18px] sm:h-[18px] text-stone-400" />
                      <span className="text-xs sm:text-sm">{t('nav.settings')}</span>
                    </Link>

                    <Link
                      to="/help"
                      onClick={() => setShowUserMenu(false)}
                      className="flex items-center gap-2.5 sm:gap-3 px-3 py-2 sm:py-2.5 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors"
                    >
                      <HelpCircle size={16} className="sm:w-[18px] sm:h-[18px] text-stone-400" />
                      <span className="text-xs sm:text-sm">{t('topbar.help')}</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false)
                        oppnaTyckTill()
                      }}
                      className="w-full flex items-center gap-2.5 sm:gap-3 px-3 py-2 sm:py-2.5 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors"
                    >
                      <MessageSquarePlus size={16} className="sm:w-[18px] sm:h-[18px] text-stone-400" aria-hidden="true" />
                      <span className="text-xs sm:text-sm">{t('tyckTill.menyrad')}</span>
                    </button>

                    <div className="my-1 mx-3 border-t border-stone-100 dark:border-stone-800" />

                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 sm:gap-3 px-3 py-2 sm:py-2.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    >
                      <LogOut size={16} className="sm:w-[18px] sm:h-[18px]" />
                      <span className="text-xs sm:text-sm">{t('nav.logout')}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      {/* Hubblinjen — se aktivHubDomain ovan. Ligger under raden, kant till kant. */}
      <div
        aria-hidden="true"
        data-domain={aktivHubDomain}
        data-testid="hubblinje"
        className="h-[3px] -mx-3 sm:-mx-4 mt-1.5 lg:mt-0.5 bg-[var(--c-solid)]"
      />
    </header>
  )
}
