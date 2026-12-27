/** SX5 — notisen till konsulenten leder till deltagarens sida och bär id:t. */
import { describe, it, expect, vi } from 'vitest'
import { notifieraKonsulent } from './fickJobbet'

const m = vi.hoisted(() => ({ insert: vi.fn(async () => ({ error: null })) }))

vi.mock('@/services/jobsApi', () => ({ jobAlertsApi: {} }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(async () => ({ data: { id: 'kons-1' }, error: null })),
    from: vi.fn(() => ({ insert: m.insert })),
    auth: { getSession: vi.fn(async () => ({ data: { session: { user: { id: 'delt-1' } } }, error: null })) },
  },
}))

describe('notifieraKonsulent (SX5)', () => {
  it('länkar till deltagaren och lägger id:t i data', async () => {
    await notifieraKonsulent({ deltagarnamn: 'En deltagare', foretag: 'Nordfrakt', titel: 'Lager', startdatum: null })
    expect(m.insert).toHaveBeenCalledWith(expect.objectContaining({
      user_id: 'kons-1',
      action_url: '/consultant/participants/delt-1',
      data: expect.objectContaining({ participant_id: 'delt-1' }),
    }))
  })
})
