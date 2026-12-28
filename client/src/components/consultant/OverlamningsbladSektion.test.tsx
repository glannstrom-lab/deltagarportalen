/** AIX15: förhandsvisningen. Inget hämtas förrän sektionen öppnas. */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const lista = vi.fn()
vi.mock('@/pages/consultant/consultantParticipantsQuery', async () => {
  const { useQuery } = await vi.importActual<typeof import('@tanstack/react-query')>('@tanstack/react-query')
  return { useConsultantParticipants: () => useQuery({ queryKey: ['d'], queryFn: lista }) }
})
vi.mock('@/services/overlamningsblad', async () => {
  const f = await vi.importActual<typeof import('@/services/overlamningsblad')>('@/services/overlamningsblad')
  return { ...f, hamtaBlad: vi.fn() }
})

import { byggBlad, hamtaBlad } from '@/services/overlamningsblad'
import { OverlamningsbladSektion } from './OverlamningsbladSektion'

const visa = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <OverlamningsbladSektion />
  </QueryClientProvider>,
)

beforeEach(() => { lista.mockReset(); vi.mocked(hamtaBlad).mockReset() })
afterEach(cleanup)

describe('OverlamningsbladSektion', () => {
  it('förhandsvisar vald deltagare med "Inget registrerat" och läsfel var för sig', async () => {
    lista.mockResolvedValue([{ participant_id: 'p1', consultant_id: 'k1', first_name: 'Amina', last_name: 'A' }])
    vi.mocked(hamtaBlad).mockResolvedValue(byggBlad('Amina A', { planer: [], pass: [], moten: [], kontakter: [], mal: null, praktik: [], anstallningar: [] }))
    visa()
    expect(lista).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ta ut ett blad' }))
    fireEvent.change(await screen.findByLabelText('Deltagare'), { target: { value: 'p1' } })
    expect(within(await screen.findByTestId('blad-plan')).getByText('Inget registrerat')).toBeInTheDocument()
    expect(within(screen.getByTestId('blad-mal')).getByRole('alert')).toHaveTextContent('Kunde inte läsas')
    expect(within(screen.getByTestId('blad-mal')).queryByText('Inget registrerat')).toBeNull()
    expect(screen.getByRole('button', { name: 'Ladda ner PDF' })).toBeInTheDocument()
    expect(hamtaBlad).toHaveBeenCalledWith('p1', 'k1', 'Amina A')
  })

  it('utan deltagare: säger det', async () => {
    lista.mockResolvedValue([])
    visa()
    fireEvent.click(screen.getByRole('button', { name: 'Ta ut ett blad' }))
    expect(await screen.findByText(/Du har inga deltagare kopplade/)).toBeInTheDocument()
  })
})
