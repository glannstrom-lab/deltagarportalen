/**
 * SX6: första besöket efter deploy. Markeringen saknas, men den sparade
 * profilen säger vem som var inloggad, och den läses när modulen laddas.
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { onAuthStateChange: vi.fn() }, from: vi.fn() },
}))

describe('ägaren sås ur den sparade profilen', () => {
  it('ett annat konto efter deploy får inte den förras utkast', async () => {
    localStorage.setItem('auth-storage', JSON.stringify({ state: { profile: { id: 'user-a' }, isAuthenticated: true }, version: 0 }))
    localStorage.setItem('cover-letter-write-draft', '{"text":"A:s brev"}')

    const { skapaAuthByteHanterare } = await import('./authStore')
    await skapaAuthByteHanterare()('SIGNED_IN', { user: { id: 'user-b' } } as never)

    expect(localStorage.getItem('cover-letter-write-draft')).toBeNull()
  })
})
