/** AIX22: böjningar, Oro och att hela journalen hämtas. */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const db = vi.hoisted(() => ({ rader: [] as Record<string, unknown>[], tak: 1000, fel: false }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        maybeSingle: async () => ({ data: { participant_id: 'p1' }, error: null }),
        range: async (a: number, b: number) =>
          db.fel
            ? { data: null, error: new Error('nere') }
            : { data: db.rader.slice(a, Math.min(b + 1, a + db.tak)), error: null },
      }
      return q
    },
  },
}))

import { ordMatchar, markera, sokIAnteckningar, hamtaHelaJournalen } from './journalSokRegler'
import type { JournalEntry } from './ParticipantJournal'

const rad = (id: string, content: string, category: JournalEntry['category'] = 'GENERAL', dag = 1): JournalEntry =>
  ({ id, content, category, createdAt: new Date(2026, 8, dag).toISOString() })

beforeEach(() => { db.rader = []; db.tak = 1000; db.fel = false })

describe('ordMatchar', () => {
  it.each([
    ['körkortet', 'körkort'], ['Körkort', 'körkortet'], ['praktiken', 'praktik'],
    ['intervjuer', 'intervju'], ['möten', 'möte'], ['CV:t', 'cv'], ['ansökan', 'ansökan'],
  ])('%s matchar %s', (text, sok) => expect(ordMatchar(text, sok)).toBe(true))
  it.each([['kort', 'körkort'], ['cvs', 'cvx'], ['bilen', 'bi'], ['mötte', 'möte']])(
    '%s matchar inte %s', (text, sok) => expect(ordMatchar(text, sok)).toBe(false))
})

describe('sokIAnteckningar', () => {
  const alla = [
    rad('a', 'Pratade om körkortet.', 'GENERAL', 1),
    rad('b', 'Körkort finns, praktik saknas.', 'PROGRESS', 5),
    rad('c', 'Oro kring körkort.', 'CONCERN', 3),
  ]

  it('alla ord krävs, nyast först', () => {
    expect(sokIAnteckningar(alla, 'körkort', new Set()).traffar.map((t) => t.id)).toEqual(['b', 'a'])
    expect(sokIAnteckningar(alla, 'körkort praktik', new Set()).traffar.map((t) => t.id)).toEqual(['b'])
  })

  it('Oro söks bara när den redan visas', () => {
    const dold = sokIAnteckningar(alla, 'oro', new Set())
    expect(dold).toMatchObject({ traffar: [], sokta: 2, utelamnadeOro: 1 })
    expect(sokIAnteckningar(alla, 'oro', new Set(['c'])).traffar.map((t) => t.id)).toEqual(['c'])
  })

  it('träffordet markeras', () => {
    expect(markera('Om körkortet nu', ['körkort'])).toEqual([
      { text: 'Om ', traff: false }, { text: 'körkortet', traff: true }, { text: ' nu', traff: false },
    ])
  })
})

describe('hamtaHelaJournalen', () => {
  it('fortsätter även när servern ger färre rader per sida än begärt', async () => {
    db.tak = 2
    db.rader = [1, 2, 3, 4, 5].map((n) => ({ id: `${n}`, content: 'x', category: 'GENERAL', created_at: '2026-09-01' }))
    expect((await hamtaHelaJournalen('1')).map((e) => e.id)).toEqual(['1', '2', '3', '4', '5'])
  })

  it('ett fel kastas, blir aldrig en tom journal', async () => {
    db.fel = true
    await expect(hamtaHelaJournalen('1')).rejects.toThrow('nere')
  })
})
