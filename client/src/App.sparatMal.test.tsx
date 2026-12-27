/** TT1: dit hon var på väg — efter inloggning OCH efter samtyckessteget, en gång. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'

const authState = vi.hoisted(() => ({
  isAuthenticated: true,
  isLoading: false,
  profile: null as null | Record<string, unknown>,
}))
vi.mock('./stores/authStore', () => ({
  useAuthStore: (sel?: (s: typeof authState) => unknown) => (sel ? sel(authState) : authState),
}))

import { useGaTillSparatMal } from './App'
import { sparaOAuthMal, OAUTH_MAL_KEY } from './lib/returnTo'

const godkand = { id: 'u1', terms_accepted_at: '2026-01-01', privacy_accepted_at: '2026-01-01' }

function Prov() {
  useGaTillSparatMal()
  const loc = useLocation()
  return <div data-testid="plats">{loc.pathname}</div>
}
const rita = () => <MemoryRouter initialEntries={['/']}><Prov /></MemoryRouter>

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  authState.isAuthenticated = true
  authState.profile = godkand
})

describe('useGaTillSparatMal (TT1)', () => {
  it('går till målet en gång och raderar det', () => {
    sparaOAuthMal('/cv')
    render(rita())
    expect(screen.getByTestId('plats').textContent).toBe('/cv')
    expect(sessionStorage.getItem(OAUTH_MAL_KEY)).toBeNull()
  })

  it('väntar tills samtyckessteget är klart', () => {
    sparaOAuthMal('/cv')
    authState.profile = { id: 'u1', terms_accepted_at: null, privacy_accepted_at: null }
    const vy = render(rita())
    expect(screen.getByTestId('plats').textContent).toBe('/')
    expect(sessionStorage.getItem(OAUTH_MAL_KEY)).not.toBeNull()

    authState.profile = godkand
    vy.rerender(rita())
    expect(screen.getByTestId('plats').textContent).toBe('/cv')
  })

  it('rör inget för en gäst', () => {
    sparaOAuthMal('/cv')
    authState.isAuthenticated = false
    render(rita())
    expect(screen.getByTestId('plats').textContent).toBe('/')
  })
})
