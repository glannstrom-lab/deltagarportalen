/**
 * b2b-sidan lovar "ingen AI i kedjan schema, närvaro och underlag". Varken
 * klientens anrop eller den byggda prompten får innehålla plan eller närvaro,
 * inte ens när en äldre klient skickar fälten.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { LagesbildKort } from './LagesbildKort'

// eslint-disable-next-line @typescript-eslint/no-require-imports -- serverns promptar är CommonJS
const { PROMPTS } = require('../../../api/_prompts/index.js') as {
  PROMPTS: Record<string, (d: unknown) => { system: string; user: string }>
}

const FORBJUDET = /plan|närvar|frånvar|schema|\bpass\b|h\/vecka|timmar|franvaro|narvar|Jobbspåret/i

const db = vi.hoisted(() => ({ data: {} as Record<string, unknown[]>, fel: new Set<string>() }))

vi.mock('@/lib/supabase', () => {
  const bygg = (table: string) => {
    const b: Record<string, unknown> = {}
    const kedja = () => b
    for (const m of ['select', 'eq', 'order', 'gte', 'limit']) b[m] = vi.fn(kedja)
    b.then = (los: (v: unknown) => void) =>
      los(db.fel.has(table) ? { data: null, error: { message: 'nej' } } : { data: db.data[table] ?? [], error: null })
    return b
  }
  return {
    supabase: {
      auth: {
        getUser: vi.fn(async () => ({ data: { user: { id: 'konsulent-1' } } })),
        getSession: vi.fn(async () => ({ data: { session: { access_token: 't', user: { id: 'konsulent-1' } } } })),
      },
      from: vi.fn(bygg),
    },
  }
})

const fetchMock = vi.fn()
const planData = {
  activity_plans: [{ id: 'pl1', status: 'active', start_date: '2026-10-01', end_date: null, weekly_hours_target: 37, template_name: 'Jobbspåret' }],
  activity_sessions: [{ date: '2020-01-01', attendance: 'present' }, { date: '2020-01-02', attendance: 'sick' }],
}

beforeEach(() => {
  db.fel.clear()
  db.data = { ...planData, consultant_journal: [{ content: 'Vi gick igenom CV:t.', category: 'GENERAL', created_at: new Date().toISOString() }] }
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ success: true, lagesbild: 'Läget.' })))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks() })

describe('lägesbilden: plan och närvaro går aldrig till AI:n', () => {
  it('visar dem som portalens egna rader och skickar dem inte', async () => {
    render(<LagesbildKort participantId="p1" />)
    expect(await screen.findByText(/1 närvarande, 1 frånvaro, 0 ej markerade/)).toBeInTheDocument()
    expect(screen.getByText(/mål 37 h\/vecka, Jobbspåret/)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /sammanfatta läget/i }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const kropp = (fetchMock.mock.calls[0][1] as RequestInit).body as string
    expect(kropp).not.toMatch(FORBJUDET)
    const prompt = PROMPTS['konsulent-lagesbild'](JSON.parse(kropp).data)
    expect(prompt.user).toContain('Vi gick igenom CV:t.')
    expect(`${prompt.system}\n${prompt.user}`).not.toMatch(FORBJUDET)
  })

  it('prompten ignorerar fälten från en äldre klient', () => {
    const prompt = PROMPTS['konsulent-lagesbild']({
      underlag: {
        idag: '2026-12-28',
        plan: { status: 'active', start: '2026-10-01', timmarPerVecka: 37, mall: 'Jobbspåret' },
        narvaro: { narvarande: 3, franvaro: 2, ejMarkerat: 1, kommande: 4, dagar: 28 },
        journal: [], mal: [], nastaMote: null,
      },
    })
    expect(`${prompt.system}\n${prompt.user}`).not.toMatch(FORBJUDET)
  })

  it('bara plan och närvaro: AI:n anropas inte', async () => {
    db.data = planData
    render(<LagesbildKort participantId="p1" />)
    fireEvent.click(screen.getByRole('button', { name: /sammanfatta läget/i }))
    expect(await screen.findByText(/ingen journal från de senaste 30 dagarna/i)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ett läsfel i planen är ett fel, inte "ingen plan"', async () => {
    db.fel.add('activity_plans')
    render(<LagesbildKort participantId="p1" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('kunde inte hämtas')
    expect(screen.queryByText('Ingen aktiv plan')).not.toBeInTheDocument()
  })
})
