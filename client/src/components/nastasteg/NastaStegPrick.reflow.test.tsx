/**
 * KC18 (2026-12-29): prickens sr-only-text är absolut placerad. Utan `relative`
 * på omslaget hamnade den utanför skärmen i mobilens flikrad och gav
 * 104–159 px sidledsscroll på /cv, /jobb och /job-search (mätt i prod, 375/320).
 */
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { NastaStegPrick } from './NastaSteg'

afterEach(cleanup)

describe('NastaStegPrick', () => {
  it('omslaget är skärmläsartextens positionsankare', () => {
    render(<NastaStegPrick aktiv />)
    expect(screen.getByTestId('nasta-steg-prick').classList.contains('relative')).toBe(true)
  })
})
