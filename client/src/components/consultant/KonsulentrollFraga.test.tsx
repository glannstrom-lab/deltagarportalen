import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { KonsulentrollFraga } from './KonsulentrollFraga'
import { orgApi } from '@/services/orgApi'

const konto = vi.hoisted(() => ({ roll: 'USER' }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (val: (s: unknown) => unknown) => val({ user: { id: 'u1' }, profile: { role: konto.roll } }),
}))
vi.mock('@/services/orgApi', () => ({ orgApi: { myMemberships: vi.fn(), godkannKonsulentroll: vi.fn() } }))

const medlem = (role: string, org: object = {}) =>
  [{ role, organization: { name: 'Hällefors kommun', kind: 'kommun', is_demo: false, ...org } }] as never
const vidKlar = vi.fn()
const visa = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <KonsulentrollFraga vidKlar={vidKlar} />
  </QueryClientProvider>,
)
const knapp = () => screen.findByRole('button', { name: 'Ja, ge mig konsulentvyn' })

beforeEach(() => {
  vi.clearAllMocks()
  konto.roll = 'USER'
})

describe('KonsulentrollFraga (KU1)', () => {
  it('ger rollen först när personen själv säger ja', async () => {
    vi.mocked(orgApi.myMemberships).mockResolvedValue(medlem('konsulent'))
    vi.mocked(orgApi.godkannKonsulentroll).mockResolvedValue(undefined)
    visa()
    expect(await screen.findByRole('heading', { name: 'Arbetar du på Hällefors kommun?' })).toBeInTheDocument()
    expect(orgApi.godkannKonsulentroll).not.toHaveBeenCalled()
    fireEvent.click(await knapp())
    await waitFor(() => expect(vidKlar).toHaveBeenCalledTimes(1))
  })

  it('visar databasens nej och öppnar inget', async () => {
    vi.mocked(orgApi.myMemberships).mockResolvedValue(medlem('chef'))
    vi.mocked(orgApi.godkannKonsulentroll).mockRejectedValue({ message: 'Kontot är kopplat som deltagare.' })
    visa()
    fireEvent.click(await knapp())
    expect(await screen.findByRole('alert')).toHaveTextContent('Kontot är kopplat som deltagare.')
    expect(vidKlar).not.toHaveBeenCalled()
  })

  it.each([
    ['utan medlemskap', [] as never],
    ['företagskonto', medlem('arbetsgivare', { kind: 'arbetsgivare' })],
    ['demo', medlem('konsulent', { is_demo: true })],
  ])('frågar inte: %s', async (_namn, svar) => {
    vi.mocked(orgApi.myMemberships).mockResolvedValue(svar)
    const { container } = visa()
    await waitFor(() => expect(orgApi.myMemberships).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(container).toBeEmptyDOMElement()
  })

  it('frågar inte den som redan är konsulent', () => {
    konto.roll = 'CONSULTANT'
    const { container } = visa()
    expect(container).toBeEmptyDOMElement()
    expect(orgApi.myMemberships).not.toHaveBeenCalled()
  })
})
