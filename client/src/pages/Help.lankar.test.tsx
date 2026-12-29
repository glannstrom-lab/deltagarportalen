/**
 * KC18 (2026-12-29): FAQ-länkarna hette "Gå till <kategori>" — "Gå till komma
 * igång" ledde till CV-byggaren. Länken ska säga vart den går (WCAG 2.4.4).
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import '@/i18n/config'

vi.mock('@/components/layout/index', () => ({ PageLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }))
vi.mock('@/components/FocusModeProvider', () => ({ useFocusMode: () => ({ isFocusMode: false, leaveWizard: vi.fn() }) }))

import Help from './Help'

afterEach(cleanup)

describe('Hjälp — länkarna under frågorna', () => {
  it('varje "Gå till …" leder alltid till samma sida, och säger vilken', () => {
    render(<MemoryRouter><Help /></MemoryRouter>)
    const lankar = screen.getAllByRole('link', { name: /^Gå till / })
    expect(lankar.length).toBeGreaterThan(8)
    const mal = new Map<string, string>()
    for (const l of lankar) {
      const namn = l.textContent!.trim()
      const href = l.getAttribute('href')!
      expect(mal.get(namn) ?? href).toBe(href)
      mal.set(namn, href)
    }
    expect(mal.get('Gå till CV-byggaren')).toBe('/cv')
    expect(mal.get('Gå till Sök jobb')).toBe('/job-search')
  })
})
