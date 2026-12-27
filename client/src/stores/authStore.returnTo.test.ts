/** TT1: authStore sparar målet före Google och vid e-postbekräftelse, och rensar det. */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const auth = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: { auth, from: vi.fn() } }))

import { useAuthStore } from './authStore'
import { OAUTH_MAL_KEY, BEKRAFTELSE_MAL_KEY } from '@/lib/returnTo'

const mal = (lager: Storage, nyckel: string) => JSON.parse(lager.getItem(nyckel) ?? 'null')?.mal ?? null

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  auth.signInWithOAuth.mockResolvedValue({ error: null })
  auth.signOut.mockResolvedValue({ error: null })
})

describe('authStore — målet efter inloggning (TT1)', () => {
  it('sparar returnTo före Google, utan att ändra redirectTo', async () => {
    await useAuthStore.getState().signInWithGoogle('/cv')
    expect(mal(sessionStorage, OAUTH_MAL_KEY)).toBe('/cv')
    expect(auth.signInWithOAuth.mock.calls[0][0].options.redirectTo).toBe(`${window.location.origin}/`)
  })

  it('Google utan mål tar bort ett gammalt', async () => {
    await useAuthStore.getState().signInWithGoogle('/cv')
    await useAuthStore.getState().signInWithGoogle(null)
    expect(sessionStorage.getItem(OAUTH_MAL_KEY)).toBeNull()
  })

  it('sparar målet när kontot måste bekräftas via mejl', async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: 'u9' }, session: null }, error: null })
    const r = await useAuthStore.getState().signUp({
      email: 'a@b.se', password: 'x', firstName: 'Anna', lastName: '', returnTo: '/cv',
    })
    expect(r.needsConfirmation).toBe(true)
    expect(mal(localStorage, BEKRAFTELSE_MAL_KEY)).toBe('/cv')
  })

  it('utloggning rensar sparade mål', async () => {
    await useAuthStore.getState().signInWithGoogle('/cv')
    await useAuthStore.getState().signOut()
    expect(sessionStorage.getItem(OAUTH_MAL_KEY)).toBeNull()
  })
})
