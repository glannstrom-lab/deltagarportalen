/** TT1: målet över Google-resan och bekräftelsemejlet. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  sparaOAuthMal, sparaBekraftelseMal, taSparatMal, rensaSparadeMal, rensaOAuthMal,
  OAUTH_MAL_KEY, BEKRAFTELSE_MAL_KEY,
} from './returnTo'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => vi.useRealTimers())

describe('sparade mål (TT1)', () => {
  it('hämtas en gång och raderas', () => {
    sparaOAuthMal('/cv')
    expect(taSparatMal('u1')).toBe('/cv')
    expect(taSparatMal('u1')).toBeNull()
    expect(sessionStorage.getItem(OAUTH_MAL_KEY)).toBeNull()
  })

  it('sparar aldrig en extern adress', () => {
    sparaOAuthMal('https://ondsajt.se')
    sparaOAuthMal('//ondsajt.se')
    expect(sessionStorage.getItem(OAUTH_MAL_KEY)).toBeNull()
  })

  it('validerar även det som redan ligger i lagret', () => {
    sessionStorage.setItem(OAUTH_MAL_KEY, JSON.stringify({ mal: '//ondsajt.se', tid: Date.now() }))
    expect(taSparatMal('u1')).toBeNull()
  })

  it('gammalt Google-mål (över 30 min) kastas', () => {
    vi.useFakeTimers()
    sparaOAuthMal('/cv')
    vi.advanceTimersByTime(31 * 60_000)
    expect(taSparatMal('u1')).toBeNull()
  })

  it('bekräftelsemålet lever ett dygn men bara för samma konto', () => {
    vi.useFakeTimers()
    sparaBekraftelseMal('/cv', 'u1')
    vi.advanceTimersByTime(60 * 60_000)
    expect(taSparatMal('u1')).toBe('/cv')
    sparaBekraftelseMal('/cv', 'u1')
    expect(taSparatMal('annan')).toBeNull()
    expect(localStorage.getItem(BEKRAFTELSE_MAL_KEY)).toBeNull()
  })

  it('lösenordsinloggning rensar bara Google-målet, utloggning båda', () => {
    sparaOAuthMal('/cv')
    sparaBekraftelseMal('/career', 'u1')
    rensaOAuthMal()
    expect(localStorage.getItem(BEKRAFTELSE_MAL_KEY)).not.toBeNull()
    rensaSparadeMal()
    expect(localStorage.getItem(BEKRAFTELSE_MAL_KEY)).toBeNull()
  })
})
