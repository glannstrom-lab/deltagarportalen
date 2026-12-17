/**
 * DetSerDinKonsulent (KC12): deltagaren ser samma lista som konsulenten, med
 * tre lägen. Tomt är en invit, fel är fel, och texten säger att inget innehåll
 * visas.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DetSerDinKonsulent } from './DetSerDinKonsulent'

const hamta = vi.fn()
vi.mock('@/services/aktivitetTidslinjeApi', async (orig) => ({
  ...(await orig<typeof import('@/services/aktivitetTidslinjeApi')>()),
  hamtaAktivitetTidslinje: (...a: unknown[]) => hamta(...a),
}))

describe('DetSerDinKonsulent', () => {
  beforeEach(() => { hamta.mockReset() })

  it('visar rubrik och förklaringen om att inget innehåll syns', async () => {
    hamta.mockResolvedValue([])
    render(<DetSerDinKonsulent participantId="p1" />)
    expect(screen.getByRole('heading', { name: 'Din aktivitet som konsulenten ser' })).toBeInTheDocument()
    expect(screen.getByText(/aldrig vad du skrev eller vilka jobb/)).toBeInTheDocument()
    expect(await screen.findByText('Inget ännu. Här syns det du gör i portalen, till exempel när du uppdaterar ditt CV.')).toBeInTheDocument()
  })

  it('listar samma rader som konsulenten ser, med etikett, antal och datum', async () => {
    hamta.mockResolvedValue([
      { dag: '2026-12-12', typ: 'cv_updated', antal: 3, senast: '2026-12-12T10:00:00+00:00' },
      { dag: '2026-12-10', typ: 'plan_confirmed', antal: 1, senast: '2026-12-10T08:00:00+00:00' },
    ])
    render(<DetSerDinKonsulent participantId="p1" />)
    expect(await screen.findByText('Uppdaterade CV (3 gånger)')).toBeInTheDocument()
    expect(screen.getByText('Bekräftade planen')).toBeInTheDocument()
    expect(screen.getByText('2026-12-12')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('felläget är ett fel, inte en tom lista', async () => {
    hamta.mockRejectedValue(new Error('nätfel'))
    render(<DetSerDinKonsulent participantId="p1" />)
    expect(await screen.findByText('Vi kunde inte hämta din aktivitet just nu. Försök igen om en stund.')).toBeInTheDocument()
    expect(screen.queryByText(/Inget ännu/)).not.toBeInTheDocument()
  })

  it('laddar visas innan svaret är inne — inget påstående om deltagaren', async () => {
    hamta.mockReturnValue(new Promise(() => {}))
    render(<DetSerDinKonsulent participantId="p1" />)
    expect(screen.getByText('Hämtar din aktivitet…')).toBeInTheDocument()
    expect(screen.queryByText(/Inget ännu/)).not.toBeInTheDocument()
  })
})
