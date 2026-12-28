/** KF13: policyn ska säga att stilen är avstängd från början och går att ta bort. */
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Privacy from './Privacy'

afterEach(cleanup)

describe('Integritetspolicyn — brevskrivarens stil', () => {
  it('har ett stycke som säger opt-in, borttagning och att inget tränas', () => {
    render(<MemoryRouter><Privacy /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: /brevskrivaren lär sig|letter writer learns/i })).toBeInTheDocument()
    const stycke = screen.getByText(/avstängt tills du själv slår på det|off until you turn it on/i)
    expect(stycke.textContent).toMatch(/ta bort|remove/i)
    expect(stycke.textContent).toMatch(/ingen modell tränas|no model is trained/i)
  })
})
