/**
 * BX2 — dialogen säger hur många pass som föll på helgdag och låter
 * konsulenten ta med dem.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { TillampaMallDialog } from './TillampaMallDialog'

const mall = {
  id: 't1', owner_id: 'c1', org_id: null, name: 'Verkstad', description: null, is_public: false, is_starred: false, usage_count: 0,
  created_at: '', updated_at: '',
  items: [3, 5].map((weekday, i) => ({ id: `i${i}`, template_id: 't1', weekday, start_time: '09:00', end_time: '12:00', title: 'Verkstad', activity_type: 'jobsearch', location: null, notes: null, sort_order: i })),
}

vi.mock('@/services/aktivitetApi', () => ({
  schemamallApi: { list: vi.fn(async () => [mall]) },
  aktivitetsplanApi: { createFromTemplate: vi.fn(async () => ({ plan: { id: 'plan1' }, sessions: [] })) },
  FORSORJNINGSHINDER: [],
  FORSORJNINGSHINDER_ETIKETT: {},
}))

afterEach(() => { cleanup(); vi.clearAllMocks() })

async function oppna() {
  render(<TillampaMallDialog isOpen onClose={() => {}} participantId="p1" participantName="Anna" onCreated={vi.fn()} />)
  await screen.findByLabelText('Veckomål, timmar')
  fireEvent.change(screen.getByLabelText('Startdatum'), { target: { value: '2026-12-28' } })
  fireEvent.change(screen.getByLabelText('Slutdatum'), { target: { value: '2027-01-08' } })
}

describe('TillampaMallDialog — helgdagar (BX2)', () => {
  it('räknar bort passen på helgdag, visar dem och skickar valet vidare', async () => {
    const { aktivitetsplanApi } = await import('@/services/aktivitetApi')
    await oppna()
    // ons 30 dec, fre 1 jan (röd), ons 6 jan (röd), fre 8 jan
    expect(screen.getByText(/2 pass genereras/)).toBeInTheDocument()
    expect(screen.getByText(/2 pass föll på helgdag \(1 jan, 6 jan\) och läggs inte in/)).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Lägg in passen på helgdagarna också'))
    expect(screen.getByText(/4 pass genereras/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Motivering till avvikelsen'), { target: { value: 'Mallens schema.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Skapa plan' }))
    await vi.waitFor(() => expect(aktivitetsplanApi.createFromTemplate).toHaveBeenCalledWith(expect.objectContaining({ medHelgdagar: true })))
  })

  it('säger ingenting om helgdag när inget pass föll på en', async () => {
    await oppna()
    fireEvent.change(screen.getByLabelText('Startdatum'), { target: { value: '2027-01-11' } })
    fireEvent.change(screen.getByLabelText('Slutdatum'), { target: { value: '2027-01-22' } })
    expect(screen.queryByText(/helgdag/)).toBeNull()
  })
})
