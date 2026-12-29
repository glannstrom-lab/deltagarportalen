/**
 * KC18 (2026-12-29): profilmenyn stod öppen när man tabbade vidare förbi den,
 * och låg då över det fokuserade elementet. Escape gjorde ingenting.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@/test/utils'
import { TopBar } from './TopBar'

vi.mock('@/lib/supabase', () => ({
  supabase: { channel: () => ({ on() { return this }, subscribe() { return this } }), removeChannel: () => {}, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }) }) }) },
}))
vi.mock('@/stores/authStore', () => {
  const state = { user: { id: 'u1', email: 'a@example.test' }, profile: null, signOut: vi.fn() }
  return { useAuthStore: (sel?: (s: typeof state) => unknown) => (sel ? sel(state) : state) }
})
vi.mock('@/components/NotificationsCenter', () => ({ NotificationBell: () => null }))
vi.mock('@/components/CrisisSupport', () => ({ default: () => null }))
vi.mock('@/components/layout/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }))
vi.mock('@/components/layout/GoogleTranslate', () => ({ GoogleTranslate: () => null, default: () => null }))
vi.mock('./LanguageSwitcher', () => ({ LanguageSwitcher: () => null }))
vi.mock('./GoogleTranslate', () => ({ GoogleTranslate: () => null, default: () => null }))
vi.mock('@/components/FocusModeProvider', () => ({ useFocusMode: () => ({ isFocusModeEnabled: false, toggleFocusMode: vi.fn() }) }))
vi.mock('@/contexts/ThemeContext', () => ({ useTheme: () => ({ isDark: false, toggleDarkMode: vi.fn() }) }))
vi.mock('./TopNav', () => ({ HubNav: () => null }))

afterEach(cleanup)

const oppna = () => {
  render(<><TopBar /><button>utanför</button></>)
  const knapp = screen.getByRole('button', { name: /profil/i })
  knapp.focus()
  fireEvent.click(knapp)
  return knapp
}

describe('TopBar — profilmenyn', () => {
  it('Escape stänger och ger fokus tillbaka till knappen', () => {
    const knapp = oppna()
    const lank = screen.getByRole('link', { name: /visa profil/i })
    lank.focus()
    fireEvent.keyDown(lank, { key: 'Escape' })
    expect(screen.queryByRole('link', { name: /visa profil/i })).toBeNull()
    expect(document.activeElement).toBe(knapp)
  })

  it('stänger när fokus lämnar menyn', () => {
    oppna()
    screen.getByRole('link', { name: /visa profil/i }).focus()
    fireEvent.blur(document.activeElement!, { relatedTarget: screen.getByRole('button', { name: 'utanför' }) })
    expect(screen.queryByRole('link', { name: /visa profil/i })).toBeNull()
  })
})
