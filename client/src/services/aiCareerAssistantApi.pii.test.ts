/** KU2: karriärassistenten skickar inte personnummer från webbläsaren. */
import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('../lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } },
}))

import { getNetworkingHelp, getCommutePlan } from './aiCareerAssistantApi'

const original = global.fetch
afterEach(() => { global.fetch = original })

describe('aiCareerAssistantApi — PII', () => {
  it('tar bort personnummer ur fritexten, men behåller resten', async () => {
    const kroppar: string[] = []
    global.fetch = vi.fn(async (_u: unknown, init?: RequestInit) => {
      kroppar.push(String(init?.body))
      return new Response(JSON.stringify({ success: true, result: {} }), { status: 200 })
    }) as unknown as typeof fetch

    await getNetworkingHelp({ userBackground: 'Född 19800101-1234, lön 35 000 kr' } as never)
    await getCommutePlan({ homeAddress: 'Storgatan 1, 252 25 Helsingborg', workAddress: '800101-1234' })

    expect(kroppar[0]).not.toContain('19800101-1234')
    expect(kroppar[0]).toContain('35 000 kr')
    expect(kroppar[1]).not.toContain('800101-1234')
    expect(kroppar[1]).toContain('Storgatan 1, 252 25 Helsingborg')
  })
})
