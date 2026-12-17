/**
 * Tidslinje (PG16/F14): tre lägen, invit vid tomt underlag, delvis fel nämns,
 * och en händelse leder till rätt sektion.
 *
 * KC12: under händelserna står deltagarens aktivitet per dag och typ. Den har
 * egna tre lägen. Ett fel där tar inte ner tidslinjen ovan, och tomt är en
 * invit, aldrig en nolla.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { Tidslinje } from './Tidslinje'

const hamtaTidslinje = vi.fn()
vi.mock('@/services/tidslinjeApi', () => ({
  tidslinjeApi: { hamtaTidslinje: (...a: unknown[]) => hamtaTidslinje(...a) },
}))

const hamtaAktivitet = vi.fn()
vi.mock('@/services/aktivitetTidslinjeApi', async (orig) => ({
  ...(await orig<typeof import('@/services/aktivitetTidslinjeApi')>()),
  hamtaAktivitetTidslinje: (...a: unknown[]) => hamtaAktivitet(...a),
}))

describe('Tidslinje', () => {
  beforeEach(() => {
    hamtaTidslinje.mockReset()
    hamtaAktivitet.mockReset()
    // Standard: ingen aktivitet, så händelse-testerna ser bara sina egna listitems.
    hamtaAktivitet.mockResolvedValue([])
  })

  it('visar en invit när det inte finns några händelser — aldrig "kommer"', async () => {
    hamtaTidslinje.mockResolvedValue({ handelser: [], misslyckadeKallor: [] })
    render(<Tidslinje participantId="p1" onGaTill={() => {}} />)
    await waitFor(() => expect(screen.getByText(/inga händelser än/i)).toBeInTheDocument())
    expect(screen.queryByText(/kommer/i)).not.toBeInTheDocument()
  })

  it('listar händelser i tidsordning med datum och leder till rätt sektion', async () => {
    hamtaTidslinje.mockResolvedValue({
      handelser: [
        { id: 'a', typ: 'journal', tidpunkt: '2026-09-12T10:00:00Z', titel: 'Anteckning', detalj: 'Ringde om praktik', sektion: 'journal' },
        { id: 'b', typ: 'pass', tidpunkt: '2026-09-11T09:00:00', titel: 'Pass: Jobbsökarverkstad', detalj: 'Närvarande', sektion: 'aktivitet' },
      ],
      misslyckadeKallor: [],
    })
    const onGaTill = vi.fn()
    render(<Tidslinje participantId="p1" onGaTill={onGaTill} />)
    const rader = await screen.findAllByRole('listitem')
    expect(rader).toHaveLength(2)
    expect(rader[0]).toHaveTextContent('Anteckning')
    expect(rader[1]).toHaveTextContent('Närvarande')
    fireEvent.click(screen.getByRole('button', { name: /Pass: Jobbsökarverkstad/ }))
    expect(onGaTill).toHaveBeenCalledWith('aktivitet')
  })

  it('nämner källor som inte gick att läsa i stället för att visa tomt', async () => {
    hamtaTidslinje.mockResolvedValue({
      handelser: [{ id: 'a', typ: 'mal', tidpunkt: '2026-09-01T08:00:00Z', titel: 'Mål satt', sektion: 'goals' }],
      misslyckadeKallor: ['mötena'],
    })
    render(<Tidslinje participantId="p1" onGaTill={() => {}} />)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/mötena/))
    expect(screen.getByRole('listitem')).toHaveTextContent('Mål satt')
  })

  it('visar ett fel som fel, inte som tom tidslinje', async () => {
    hamtaTidslinje.mockRejectedValue(new Error('nej'))
    render(<Tidslinje participantId="p1" onGaTill={() => {}} />)
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(screen.queryByText(/inga händelser än/i)).not.toBeInTheDocument()
  })

  describe('aktivitet per dag (KC12)', () => {
    beforeEach(() => {
      hamtaTidslinje.mockResolvedValue({ handelser: [], misslyckadeKallor: [] })
    })

    it('listar en rad per dag och typ med etikett, antal över ett, och datum', async () => {
      hamtaAktivitet.mockResolvedValue([
        { dag: '2026-12-12', typ: 'cv_updated', antal: 3, senast: '2026-12-12T10:00:00+00:00' },
        { dag: '2026-12-10', typ: 'job_saved', antal: 1, senast: '2026-12-10T08:00:00+00:00' },
      ])
      render(<Tidslinje participantId="p1" onGaTill={() => {}} />)
      expect(await screen.findByText('Uppdaterade CV (3 gånger)')).toBeInTheDocument()
      expect(screen.getByText('2026-12-12')).toBeInTheDocument()
      expect(screen.getByText('Sparade jobb')).toBeInTheDocument()
      // Ett enstaka tillfälle står utan antal — ingen "(1 gång)".
      expect(screen.queryByText(/Sparade jobb \(/)).not.toBeInTheDocument()
      expect(screen.getByText('Deltagarens aktivitet i portalen (90 dagar)')).toBeInTheDocument()
      expect(screen.getByText(/Visar bara typ och dag, aldrig innehåll/)).toBeInTheDocument()
    })

    it('felläget visar en kort felrad och låter händelserna ovanför stå kvar', async () => {
      hamtaAktivitet.mockRejectedValue(new Error('nätfel'))
      hamtaTidslinje.mockResolvedValue({
        handelser: [{ id: 'a', typ: 'mal', tidpunkt: '2026-09-01T08:00:00Z', titel: 'Mål satt', sektion: 'goals' }],
        misslyckadeKallor: [],
      })
      render(<Tidslinje participantId="p1" onGaTill={() => {}} />)
      expect(await screen.findByText(/Aktiviteten kunde inte hämtas just nu/)).toBeInTheDocument()
      expect(screen.getByRole('listitem')).toHaveTextContent('Mål satt')
      expect(screen.queryByText(/Inga aktiviteter de senaste 90 dagarna/)).not.toBeInTheDocument()
    })

    it('tomläget är en invit, aldrig en nolla', async () => {
      hamtaAktivitet.mockResolvedValue([])
      render(<Tidslinje participantId="p1" onGaTill={() => {}} />)
      expect(await screen.findByText('Inga aktiviteter de senaste 90 dagarna.')).toBeInTheDocument()
      expect(screen.queryByText('0')).not.toBeInTheDocument()
    })
  })
})
