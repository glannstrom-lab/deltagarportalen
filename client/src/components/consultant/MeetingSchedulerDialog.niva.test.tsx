/**
 * KSL20: mötestiden föreslås efter deltagarens nivå hos en Rusta och matcha-
 * leverantör (A 30, B 45, C 60 min). Aldrig för kommun, alltid ändringsbar.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'k1' } } }) },
    from: () => ({ select: () => ({ eq: async () => ({ data: [], error: null }) }) }),
  },
}))

const getForParticipant = vi.fn()
const myMemberships = vi.fn()
vi.mock('@/services/aktivitetApi', () => ({
  aktivitetsplanApi: {
    passForDeltagareDag: async () => [],
    getForParticipant: (...a: unknown[]) => getForParticipant(...a),
  },
}))
vi.mock('@/services/orgApi', () => ({ orgApi: { myMemberships: () => myMemberships() } }))

import { MeetingSchedulerDialog } from './MeetingSchedulerDialog'

const anna = { participant_id: 'p1', first_name: 'Anna', last_name: 'Andersson', email: 'anna@example.com' }
const medlem = (kind: string) => [{ org_id: 'o1', organization: { kind } }]
const plan = (rom_niva: string | null) => ({ id: 'a1', org_id: 'o1', participant_id: 'p1', rom_niva })
const langd = (n: number) => screen.getByRole('button', { name: `${n} min` })
const oppna = () => render(<MeetingSchedulerDialog isOpen onClose={vi.fn()} onSuccess={vi.fn()} preselectedParticipant={anna} />)

beforeEach(() => {
  myMemberships.mockResolvedValue(medlem('leverantor'))
  getForParticipant.mockResolvedValue(plan('B'))
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('KSL20 — mötestid efter nivå', () => {
  it.each([['A', 30], ['B', 45], ['C', 60]] as const)('nivå %s förifyller %i min och säger varför', async (niva, min) => {
    getForParticipant.mockResolvedValue(plan(niva))
    oppna()
    expect(await screen.findByTestId('niva-motestid')).toHaveTextContent(`Nivå ${niva}: ett individuellt möte ska vara minst ${min} min`)
    expect(langd(min)).toHaveAttribute('aria-pressed', 'true')
    expect(getForParticipant).toHaveBeenCalledWith('p1')
  })

  it('går att ändra, och säger då att det är för kort', async () => {
    oppna()
    await screen.findByTestId('niva-motestid')
    fireEvent.click(langd(30))
    expect(langd(30)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('niva-motestid')).toHaveTextContent('Nivå B kräver minst 45 min för ett individuellt möte. 30 min räcker inte.')
  })

  it('skriver inte över ett val gjort innan planen hunnit svara', async () => {
    let svara: (v: unknown) => void = () => {}
    getForParticipant.mockReturnValue(new Promise((r) => { svara = r }))
    oppna()
    await waitFor(() => expect(getForParticipant).toHaveBeenCalled())
    fireEvent.click(langd(90))
    svara(plan('B'))
    await screen.findByTestId('niva-motestid')
    expect(langd(90)).toHaveAttribute('aria-pressed', 'true')
  })

  it.each([['kommun', 'B'], ['leverantor', null]] as const)('%s med nivå %s: inget förslag', async (kind, niva) => {
    myMemberships.mockResolvedValue(medlem(kind))
    getForParticipant.mockResolvedValue(plan(niva))
    oppna()
    await waitFor(() => expect(getForParticipant).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByTestId('niva-motestid')).toBeNull()
    expect(langd(30)).toHaveAttribute('aria-pressed', 'true')
  })

  it('leverantör och planen går inte att läsa: säger det', async () => {
    getForParticipant.mockRejectedValue(new Error('nätet'))
    oppna()
    expect(await screen.findByTestId('niva-motestid')).toHaveTextContent('Deltagarens nivå kunde inte hämtas')
  })
})
