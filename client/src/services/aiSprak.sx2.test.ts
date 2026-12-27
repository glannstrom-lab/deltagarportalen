/* eslint-disable @typescript-eslint/no-require-imports */
/** SX2: språket följer med i de tre anropen, i cachenyckeln och in i prompten. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import i18n from 'i18next'

const callAI = vi.fn()
vi.mock('@/services/aiApi', () => ({ callAI: (...a: unknown[]) => callAI(...a) }))
vi.mock('@/services/cvApi', () => ({
  cvApi: { getCV: async () => ({ summary: 'Jag har arbetat på lager i tre år och kör truck.' }) },
}))

import { forklaraBrev, delaUppgift } from './sprakStodApi'
import { hamtaMatchskal, rensaMatchskalCache } from './matchskalApi'

const ai = require('../../api/ai.js') as {
  PROMPTS: Record<string, (d: unknown) => { system: string; user: string }>
}

const ANNONS = { id: 'a1', text: 'Vi söker en lagerarbetare med truckkort och vana vid skiftarbete.', titel: 'Lager', foretag: 'X' }

let tidigareSprak = 'sv'
beforeEach(() => {
  tidigareSprak = i18n.language
  rensaMatchskalCache()
  callAI.mockReset()
  callAI.mockImplementation(async (fn: string) =>
    fn === 'annons-matchning'
      ? { matchning: { skal: [] } }
      : fn === 'gor-mindre'
        ? { plan: { steg: ['a', 'b'] } }
        : { forklaring: { avsandare: '', vad: 'x', gor: [], senast: [], vem: [] } },
  )
})
afterEach(async () => { await i18n.changeLanguage(tidigareSprak) })

describe('SX2: klienten skickar språket', () => {
  it('i alla tre anropen', async () => {
    await i18n.changeLanguage('en')
    await forklaraBrev('Hej, du är kallad till möte.')
    await delaUppgift('Ringa handläggaren')
    await hamtaMatchskal(ANNONS)
    expect(callAI.mock.calls.map(([fn, d]) => [fn, (d as { sprak?: string }).sprak])).toEqual([
      ['myndighetsbrev', 'en'],
      ['gor-mindre', 'en'],
      ['annons-matchning', 'en'],
    ])
  })

  it('cachen för annonsmatchningen delas inte mellan språk', async () => {
    await i18n.changeLanguage('sv')
    await hamtaMatchskal(ANNONS)
    await i18n.changeLanguage('en')
    await hamtaMatchskal(ANNONS)
    await hamtaMatchskal(ANNONS)
    expect(callAI).toHaveBeenCalledTimes(2)
  })
})

describe('SX2: promptarna har en engelsk gren', () => {
  it.each(['myndighetsbrev', 'gor-mindre'])('%s', (fn) => {
    const data = { brev: 'Du är kallad till Arbetsförmedlingen.', uppgift: 'Ringa', sprak: 'en' }
    const en = ai.PROMPTS[fn](data)
    expect(en.system).toMatch(/simple English/)
    expect(en.system).toMatch(/Swedish names|authorities/)
    expect(en.user).toMatch(/Answer with JSON/)
    if (fn === 'myndighetsbrev') expect(en.system).toMatch(/NEVER translate a quote/)

    const latt = ai.PROMPTS[fn]({ ...data, sprak: 'sv-latt' })
    expect(latt.system).toMatch(/LÄTT SVENSKA/)
    expect(ai.PROMPTS[fn]({ ...data, sprak: 'sv' }).system).not.toMatch(/LÄTT SVENSKA|simple English/)
  })
})
