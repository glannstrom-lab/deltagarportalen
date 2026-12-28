/**
 * AIX14: det visade är identiskt med det skickade. `aiApi` är INTE mockad —
 * både förhandsvisningen och anropet går genom den riktiga maskeringen, och
 * testet jämför mot kroppen `fetch` faktiskt fick.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { LagesbildKort } from './LagesbildKort'
import { ReportDraftDialog } from './ReportDraftDialog'

const db = vi.hoisted(() => ({ journal: [] as Array<Record<string, unknown>> }))

vi.mock('@/lib/supabase', () => {
  const bygg = (table: string) => {
    const b: Record<string, unknown> = {}
    const kedja = () => b
    for (const m of ['select', 'eq', 'order', 'gte', 'limit']) b[m] = vi.fn(kedja)
    b.then = (los: (v: unknown) => void) => los({ data: table === 'consultant_journal' ? db.journal : [], error: null })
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

const rad = (content: string) => ({ content, category: 'GENERAL', created_at: new Date().toISOString() })

beforeEach(() => {
  sessionStorage.clear()
  db.journal = [rad('Ringde om praktik. Personnummer 19850312-1234.')]
  fetchMock.mockImplementation(async () => new Response(JSON.stringify({ success: true, lagesbild: 'Läget.', utkast: 'Utkastet.' })))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const skickad = () => (fetchMock.mock.calls[0][1] as RequestInit).body as string

async function visa(): Promise<string> {
  fireEvent.click(screen.getByRole('button', { name: 'Visa vad som skickas' }))
  return (await screen.findByTestId('skickad-text')).textContent ?? ''
}

describe.each([
  ['lägesbilden', () => render(<LagesbildKort participantId="p1" />), /sammanfatta läget/i],
  ['rapportutkastet', () => render(<ReportDraftDialog isOpen onClose={vi.fn()} participantId="p1" />), /skapa utkast/i],
] as const)('AIX14: %s', (_namn, rendera, knapp) => {
  it('visar exakt det som sedan skickas, efter maskeringen', async () => {
    rendera()
    const visad = await visa()
    expect(visad).toContain('Ringde om praktik')
    expect(visad).not.toContain('19850312-1234')
    expect(fetchMock).not.toHaveBeenCalled()

    // Journalen ändras mellan visning och anrop: det visade gäller ändå.
    db.journal = [rad('En helt annan anteckning.')]
    fireEvent.click(screen.getByRole('button', { name: knapp }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(JSON.stringify(JSON.parse(visad))).toBe(skickad())
  })

  it('hopfälld: underlaget läses på nytt vid anropet', async () => {
    rendera()
    await visa()
    fireEvent.click(screen.getByRole('button', { name: 'Dölj vad som skickas' }))
    db.journal = [rad('En helt annan anteckning.')]
    fireEvent.click(screen.getByRole('button', { name: knapp }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(skickad()).toContain('En helt annan anteckning')
  })
})
