/**
 * KF13: sektionen för brevskrivarens stil ska finnas under Sekretess — också när
 * organisationen stängt av AI, annars går sparade rader inte att ta bort.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'

const org = { sparr: null as null | { org_name: string; ai_enabled: boolean } }

vi.mock('@/services/supabaseApi', () => ({
  userApi: { getProfile: async () => ({ first_name: 'Anna', phone: '' }), updateProfile: vi.fn() },
}))
vi.mock('@/services/consentApi', () => ({ vaxlaSamtycke: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: { from: () => ({}) } }))
vi.mock('@/stores/authStore', () => {
  const state = { user: { id: 'u1', email: 'anna@example.com' }, profile: { first_name: 'Anna' } }
  return { useAuthStore: Object.assign(() => state, { getState: () => state }) }
})
vi.mock('@/contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn(), isDark: false, systemPreference: 'light' }),
}))
vi.mock('@/components/layout/index', () => ({ PageLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }))
vi.mock('@/components/settings/RoleSelector', () => ({ RoleSelector: () => null }))
vi.mock('@/components/settings/ProgramSelector', () => ({ ProgramSelector: () => null }))
vi.mock('@/components/settings/SprakVal', () => ({ SprakVal: () => null }))
vi.mock('@/components/settings/DeleteAccountSection', () => ({ DeleteAccountSection: () => null }))
vi.mock('@/components/settings/MittUnderlagSection', () => ({ MittUnderlagSection: () => null }))
vi.mock('@/components/settings/BrevStilSection', () => ({ BrevStilSection: () => <div>brevstilsektionen</div> }))
vi.mock('@/components/consent/DataSharingSettings', () => ({ DataSharingSettings: () => null }))
vi.mock('@/components/FocusModeProvider', () => ({ useFocusMode: () => ({ isFocusMode: false, toggleFocusMode: vi.fn() }) }))
vi.mock('@/hooks/useOrgAiSparr', () => ({ useOrgAiSparr: () => org.sparr }))
vi.mock('@/components/focus/shell/PageFocusShell', () => ({ PageFocusShell: () => null }))
vi.mock('@/components/focus/pages/FocusSettingsWizard', () => ({ FocusSettingsWizard: () => null }))

import Settings from './Settings'

afterEach(() => {
  cleanup()
  org.sparr = null
})

async function oppnaSekretess() {
  render(<MemoryRouter initialEntries={['/settings']}><Settings /></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: /sekretess|integritet/i }))
}

describe('Inställningar — brevskrivarens stil (KF13)', () => {
  it('sektionen finns för en vanlig användare, utan organisationstexten', async () => {
    await oppnaSekretess()
    expect(await screen.findByText('brevstilsektionen')).toBeInTheDocument()
    expect(screen.queryByText(/inga preferenser används just nu/)).not.toBeInTheDocument()
  })

  it('organisationen har stängt av AI: sektionen finns kvar så att rader kan tas bort', async () => {
    org.sparr = { org_name: 'Testkommunen', ai_enabled: false }
    await oppnaSekretess()
    expect(await screen.findByText('brevstilsektionen')).toBeInTheDocument()
    expect(screen.getByText(/inga preferenser används just nu/)).toBeInTheDocument()
  })
})
