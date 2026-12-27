import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { FocusSalaryWizard } from './FocusSalaryWizard'
import { SKATTEAR } from '@/lib/skatt'
import { YRKESOMRADEN, LONEREGIONER, ERFARENHETSNIVAER } from '@/data/lonedata'

describe('FocusSalaryWizard — skatteåret', () => {
  it('säger vilket års skatteregler nettot bygger på', () => {
    const val = { yrke: YRKESOMRADEN[0].namn, region: LONEREGIONER[0].namn, erfarenhet: ERFARENHETSNIVAER[0].namn }
    render(<FocusSalaryWizard val={val} onValChange={vi.fn()} onExit={vi.fn()} />)

    // Tre val är redan gjorda: tre steg framåt till resultatet.
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole('button', { name: /nästa|fortsätt/i }))
    }

    expect(screen.getByText(new RegExp(`${SKATTEAR} års skatteregler`))).toBeInTheDocument()
  })
})
