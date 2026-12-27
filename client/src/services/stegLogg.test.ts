import { describe, it, expect, vi, beforeEach } from 'vitest'

const rpc = vi.fn()
const senaste = vi.fn()
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...a: unknown[]) => rpc(...a),
    from: () => {
      const b = { select: () => b, eq: () => b, order: () => b, limit: () => senaste() }
      return b
    },
  },
}))
let userId = 'u1'
vi.mock('@/lib/anvandareFranSession', () => ({
  anvandareFranSession: async () => ({ data: { user: { id: userId } } }),
}))

import { loggaSteg, loggaBesok, svenskDag } from './stegLogg'

beforeEach(() => {
  localStorage.clear()
  rpc.mockReset().mockResolvedValue({ error: null })
  senaste.mockReset().mockResolvedValue({ data: [], error: null })
})

describe('stegLogg (RT6)', () => {
  it('skriver händelsen utan poäng och utan fritext', async () => {
    await loggaSteg('cv_downloaded', { format: 'pdf' })
    expect(rpc).toHaveBeenCalledWith('log_user_activity', expect.objectContaining({
      p_activity_type: 'cv_downloaded', p_points: 0, p_description: null, p_metadata: { format: 'pdf' },
    }))
  })

  it('jobbsökning: en rad per halvtimme, inte en per filterändring', async () => {
    userId = 'u-sok'
    await loggaSteg('job_search')
    await loggaSteg('job_search')
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('ett fel i loggen kastas aldrig vidare', async () => {
    rpc.mockRejectedValue(new Error('nät'))
    await expect(loggaSteg('job_alert_created')).resolves.toBeUndefined()
  })

  it('dagen räknas i svensk tid, inte UTC', () => {
    expect(svenskDag(new Date('2026-12-27T23:30:00Z'))).toBe('2026-12-28')
  })

  it('besök: en gång per svensk dag, även efter midnatt i UTC', async () => {
    userId = 'u-besok'
    await loggaBesok(new Date('2026-12-27T10:00:00Z'))
    await loggaBesok(new Date('2026-12-27T20:00:00Z'))
    expect(rpc).toHaveBeenCalledTimes(1)
    await loggaBesok(new Date('2026-12-27T23:30:00Z')) // 28 dec i Sverige
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('besök: redan loggat från en annan enhet ger ingen ny rad', async () => {
    userId = 'u-annan'
    senaste.mockResolvedValue({ data: [{ created_at: '2026-12-27T06:00:00Z' }], error: null })
    await loggaBesok(new Date('2026-12-27T10:00:00Z'))
    expect(rpc).not.toHaveBeenCalled()
  })
})
