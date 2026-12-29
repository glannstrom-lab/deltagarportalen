/**
 * KC18 (2026-12-29): sökförslagen stod kvar efter Escape och efter att fokus
 * gått vidare, och täckte Kommun, Län och de andra filtren.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@/test/utils'
import JobSearch from './JobSearch'
import { searchJobs, getAutocomplete } from '@/services/arbetsformedlingenApi'

vi.mock('@/services/arbetsformedlingenApi', () => ({
  searchJobs: vi.fn(),
  getJobDetails: vi.fn(),
  getAutocomplete: vi.fn(),
  SWEDISH_MUNICIPALITIES: [{ code: '0180', name: 'Stockholm' }],
}))
vi.mock('@/hooks/useSavedJobs', () => ({
  useSavedJobs: () => ({ savedJobs: [], saveJob: vi.fn(), removeJob: vi.fn(), isSaved: () => false, getStats: () => ({ total: 0 }) }),
}))
vi.mock('@/hooks/useJobAlerts', () => ({ useJobAlerts: () => ({ alerts: [], createAlert: vi.fn() }) }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }) }) }),
  },
}))

beforeEach(() => {
  vi.mocked(searchJobs).mockResolvedValue({ hits: [], total: { value: 0 } } as never)
  vi.mocked(getAutocomplete).mockResolvedValue(['lagerarbetare', 'lagerarbete'] as never)
})
afterEach(cleanup)

const visaForslag = async () => {
  render(<JobSearch />)
  // Sökpanelen är hopfälld när det redan finns en sökning att visa.
  const panel = screen.getByRole('button', { name: /sök & filtrera/i })
  if (panel.getAttribute('aria-expanded') === 'false') fireEvent.click(panel)
  const falt = await screen.findByRole('combobox', { name: /vad vill du jobba med/i })
  falt.focus()
  fireEvent.change(falt, { target: { value: 'lager' } })
  await screen.findByRole('option', { name: 'lagerarbetare' }, { timeout: 3000 })
  return falt
}

describe('Sök jobb — sökförslagen', () => {
  it('Escape på ett förslag stänger listan och går tillbaka till fältet', async () => {
    const falt = await visaForslag()
    const val = screen.getByRole('option', { name: 'lagerarbetare' })
    val.focus()
    fireEvent.keyDown(val, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(document.activeElement).toBe(falt)
  })

  it('listan stängs när fokus går vidare', async () => {
    const falt = await visaForslag()
    fireEvent.blur(falt, { relatedTarget: screen.getByRole('combobox', { name: 'Kommun' }) })
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})
