/** TT2: låg banderoll med två lika tunga val och policylänken kvar. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CookieConsent } from './CookieConsent'

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

function visa() {
  render(<MemoryRouter><CookieConsent /></MemoryRouter>)
  act(() => { vi.advanceTimersByTime(600) })
}

describe('TT2: banderollen', () => {
  it('avvisa har samma utseende som acceptera, och båda är minst 44 px', () => {
    visa()
    const ja = screen.getByRole('button', { name: /acceptera alla/i })
    const nej = screen.getByRole('button', { name: /endast nödvändiga/i })
    expect(nej.className).toBe(ja.className)
    expect(ja.className).toContain('min-h-[44px]')
    expect(screen.getByRole('link', { name: /integritetspolicy/i })).toHaveAttribute('href', '/privacy')
  })

  it('avvisa sparar bara det nödvändiga', () => {
    visa()
    fireEvent.click(screen.getByRole('button', { name: /endast nödvändiga/i }))
    expect(JSON.parse(localStorage.getItem('jobin_cookie_preferences')!)).toEqual({ necessary: true, analytics: false })
  })

  it('felspårningen är inte förvald under Anpassa', () => {
    visa()
    fireEvent.click(screen.getByRole('button', { name: /anpassa/i }))
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false')
  })
})
