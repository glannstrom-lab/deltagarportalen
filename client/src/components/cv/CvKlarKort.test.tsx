import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CvKlarKort } from './CvKlarKort'

const getAll = vi.fn()
const create = vi.fn()
vi.mock('@/services/jobsApi', () => ({
  jobAlertsApi: { getAll: () => getAll(), create: (a: unknown) => create(a) },
}))
let mejl: boolean | null = true
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => {
      const b = { select: () => b, eq: () => b, maybeSingle: async () => ({ data: { email_notifications: mejl } }) }
      return b
    },
  },
}))
vi.mock('@/lib/anvandareFranSession', () => ({
  anvandareFranSession: async () => ({ data: { user: { id: 'u1' } } }),
}))

function rendera(props: Partial<Parameters<typeof CvKlarKort>[0]> = {}) {
  const onStang = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <CvKlarKort visa titel="Lagerarbetare" onStang={onStang} {...props} />
      </MemoryRouter>
    </QueryClientProvider>
  )
  return { onStang }
}

beforeEach(() => {
  mejl = true
  getAll.mockReset().mockResolvedValue([])
  create.mockReset().mockResolvedValue({})
})

const oppna = () => userEvent.click(screen.getByRole('button', { name: /Mejla mig nya jobb/ }))
const skapa = () => userEvent.click(screen.getByRole('button', { name: 'Skapa bevakning' }))

describe('CvKlarKort', () => {
  it('länkar till jobb med titeln och till brev, utan att flytta fokus', () => {
    rendera()
    expect(screen.getByRole('link', { name: 'Se jobb som Lagerarbetare' }))
      .toHaveAttribute('href', '/job-search?q=Lagerarbetare')
    expect(screen.getByRole('link', { name: 'Skriv ett personligt brev' })).toHaveAttribute('href', '/cover-letter')
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('Ditt CV är nedladdat')
    expect(document.activeElement).toBe(document.body)
    expect(create).not.toHaveBeenCalled()
  })

  it('hittar inte på en titel', () => {
    rendera({ titel: '  ' })
    expect(screen.getByRole('link', { name: 'Se lediga jobb' })).toHaveAttribute('href', '/job-search')
    expect(screen.getByRole('button', { name: 'Mejla mig nya jobb' })).toBeInTheDocument()
  })

  it('går att stänga', async () => {
    const { onStang } = rendera()
    await userEvent.click(screen.getByRole('button', { name: 'Stäng förslaget' }))
    expect(onStang).toHaveBeenCalled()
  })

  it('skapar bevakningen först vid klick, med ändrat yrke och län', async () => {
    rendera()
    await oppna()
    expect(create).not.toHaveBeenCalled()
    const yrke = screen.getByLabelText('Yrke eller sökord')
    await userEvent.clear(yrke)
    await userEvent.type(yrke, 'Truckförare')
    await userEvent.selectOptions(screen.getByLabelText('Var vill du jobba?'), 'SE224')
    await skapa()
    expect(create).toHaveBeenCalledWith({ name: 'Truckförare · Skåne län', query: 'Truckförare', region: 'SE224' })
    expect(await screen.findByText(/Bevakningen är sparad/)).toBeInTheDocument()
  })

  it('skapar ingen dubblett', async () => {
    getAll.mockResolvedValue([{ query: 'lagerarbetare', is_active: true }])
    rendera()
    await oppna()
    await skapa()
    expect(await screen.findByText(/Du bevakar redan/)).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })

  it('säger att mejl inte kommer när de är avstängda', async () => {
    mejl = false
    rendera()
    await oppna()
    expect(await screen.findByText(/Du har stängt av mejl/)).toBeInTheDocument()
  })

  it('säger ifrån när sparandet misslyckas', async () => {
    create.mockRejectedValue(new Error('x'))
    rendera()
    await oppna()
    await skapa()
    expect(await screen.findByRole('alert')).toHaveTextContent('kunde inte sparas')
  })
})
