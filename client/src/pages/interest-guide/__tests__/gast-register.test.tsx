/**
 * TT3: kräver registreringen e-postbekräftelse måste gästsvaren överleva att
 * länken öppnas i en ny flik. Annars skrivs ingen kopia.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import '@/i18n/config'
import Register from '@/pages/Register'
import { GAST_NYCKEL } from '../gast/gastNyckel'

const signUp = vi.fn()
vi.mock('@/stores/authStore', () => ({
  useAuthStore: () => ({ signUp: (...a: unknown[]) => signUp(...a), signInWithGoogle: vi.fn() }),
}))

async function registrera(url: string) {
  const { container } = render(<MemoryRouter initialEntries={[url]}><Register /></MemoryRouter>)
  const falt = (namn: string, varde: string) =>
    fireEvent.change(container.querySelector(`[name="${namn}"]`)!, { target: { value: varde } })
  falt('firstName', 'Test')
  falt('lastName', 'Person')
  falt('email', 'test@example.com')
  falt('password', 'Riktigt-Bra-Ord7!')
  fireEvent.click(container.querySelector('[name="acceptTerms"]')!)
  fireEvent.click(container.querySelector('[name="acceptPrivacy"]')!)
  fireEvent.submit(container.querySelector('form')!)
  await waitFor(() => expect(signUp).toHaveBeenCalled())
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  signUp.mockReset()
  sessionStorage.setItem(GAST_NYCKEL, JSON.stringify({ answers: { r1: 3 }, index: 0, klar: false }))
})
afterEach(cleanup)

describe('Register från gästtestet', () => {
  it('skriver en kopia när e-posten måste bekräftas', async () => {
    signUp.mockResolvedValue({ error: null, needsConfirmation: true })
    await registrera('/register?returnTo=%2Fprova-yrkestest')
    await waitFor(() => expect(localStorage.getItem(GAST_NYCKEL)).not.toBeNull())
  })

  it('skriver ingen kopia när kontot blir inloggat direkt', async () => {
    signUp.mockResolvedValue({ error: null })
    await registrera('/register?returnTo=%2Fprova-yrkestest')
    expect(localStorage.getItem(GAST_NYCKEL)).toBeNull()
  })

  it('skriver ingen kopia när registreringen gäller något annat', async () => {
    signUp.mockResolvedValue({ error: null, needsConfirmation: true })
    await registrera('/register?returnTo=%2Fcv')
    expect(localStorage.getItem(GAST_NYCKEL)).toBeNull()
  })
})
