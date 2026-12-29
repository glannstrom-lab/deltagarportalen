/** AIX19 + AIX22 i journalvyn. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ConfirmDialogProvider } from '@/components/ui/ConfirmDialog'

const db = vi.hoisted(() => ({
  kalender: [] as Record<string, unknown>[],
  journal: [] as Record<string, unknown>[],
  insert: vi.fn(),
  kalenderFel: false,
  journalFel: false,
}))
vi.mock('@/lib/anvandareFranSession', () => ({
  anvandareFranSession: async () => ({ data: { user: { id: 'k1' } }, error: null }),
}))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (tabell: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        in: async () => (db.kalenderFel ? { data: null, error: new Error('nere') } : { data: db.kalender, error: null }),
        insert: async (rad: Record<string, unknown>) => {
          db.insert(tabell, rad)
          return { error: null }
        },
        maybeSingle: async () => ({ data: { participant_id: 'p1' }, error: null }),
        range: async (a: number, b: number) =>
          db.journalFel ? { data: null, error: new Error('nere') } : { data: db.journal.slice(a, b + 1), error: null },
      }
      return q
    },
  },
}))

import { ParticipantJournal, type JournalEntry } from './ParticipantJournal'

const post = (id: string, content: string, category: JournalEntry['category'] = 'GENERAL'): JournalEntry => ({
  id, content, category, createdAt: new Date(2026, 11, 29, 10, 0).toISOString(), consultantId: 'k1',
})
const tillRad = (e: JournalEntry) => ({ id: e.id, content: e.content, category: e.category, created_at: e.createdAt, consultant_id: 'k1' })

function rita(entries: JournalEntry[]) {
  render(
    <ConfirmDialogProvider>
      <ParticipantJournal
        participantName="Anna Andersson"
        entries={entries}
        loadError={null}
        onRetryLoad={vi.fn()}
        onAddEntry={vi.fn(async () => ({ ok: true as const }))}
        onUpdateEntry={vi.fn(async () => ({ ok: true as const }))}
        onDeleteEntry={vi.fn(async () => ({ ok: true as const }))}
        currentConsultantId="k1"
      />
    </ConfirmDialogProvider>,
  )
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 29, 12, 0))
  vi.clearAllMocks()
  db.kalender = []
  db.journal = []
  db.kalenderFel = false
  db.journalFel = false
})
afterEach(() => { vi.useRealTimers() })

/** Dag och tid för anteckningen, aldrig vad som står i den. */
const TITEL = 'Uppföljning ur journalen 29 dec 2026 10:00 — Anna Andersson'

const knapp = () => screen.getByRole('button', { name: /^Lägg i min kalender/ })

describe('Löften i journalen', () => {
  it('inget sparas förrän man klickar, och uppgiften hamnar i konsulentens kalender', async () => {
    rita([post('j1', 'Ska ringa arbetsgivaren på torsdag.')])
    await waitFor(() => expect(knapp()).toBeEnabled())
    expect(db.insert).not.toHaveBeenCalled()
    fireEvent.click(knapp())
    expect(await screen.findByText('Finns i din kalender')).toBeInTheDocument()
    expect(db.insert).toHaveBeenCalledWith('calendar_events', expect.objectContaining({
      user_id: 'k1', date: '2026-12-31', time: '09:00', type: 'task',
      title: TITEL,
    }))
  })

  it('redan tillagd visas som det', async () => {
    db.kalender = [{ date: '2026-12-31', title: TITEL }]
    rita([post('j1', 'Ska ringa arbetsgivaren på torsdag.')])
    expect(await screen.findByText('Finns i din kalender')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Lägg i min kalender/ })).not.toBeInTheDocument()
  })

  it.each(['Ska ringa läkaren om sjukskrivning på torsdag.', 'Ska ringa arbetsgivaren på torsdag.'])('inget ur journalen kopieras till kalendern: %s', async (text) => {
    rita([post('j1', text)])
    await waitFor(() => expect(knapp()).toBeEnabled())
    fireEvent.click(knapp())
    await waitFor(() => expect(db.insert).toHaveBeenCalled())
    const rad = db.insert.mock.calls[0][1]
    expect(rad.title).toBe(TITEL)
    expect(rad.description).not.toMatch(/ringa|läkaren|arbetsgivaren/)
  })

  it('två löften i samma anteckning och dag visas båda men blir en uppgift', async () => {
    rita([post('j1', 'Ska ringa arbetsgivaren på torsdag. Ska mejla skolan på torsdag.')])
    const knappar = await screen.findAllByRole('button', { name: /^Lägg i min kalender/ })
    expect(knappar).toHaveLength(2)
    await waitFor(() => expect(knappar[0]).toBeEnabled())
    fireEvent.click(knappar[0])
    expect(await screen.findAllByText('Finns i din kalender')).toHaveLength(2)
    expect(db.insert).toHaveBeenCalledTimes(1)
  })

  it('en nekad kontroll säger det och sparar inget', async () => {
    db.kalenderFel = true
    rita([post('j1', 'Ska ringa på torsdag.')])
    expect(await screen.findByText(/gick inte att kontrollera/)).toBeInTheDocument()
    fireEvent.click(knapp())
    expect(await screen.findByText('Kunde inte sparas. Försök igen.')).toBeInTheDocument()
    expect(db.insert).not.toHaveBeenCalled()
  })

  it('Oro-anteckningar ger inga förslag', () => {
    rita([post('j1', 'Ska ringa på torsdag.', 'CONCERN')])
    expect(screen.queryByText('Löften i journalen')).not.toBeInTheDocument()
  })
})

describe('Sök i journalen', () => {
  const sok = (ord: string) => {
    fireEvent.change(screen.getByRole('searchbox', { name: 'Sök i journalen' }), { target: { value: ord } })
    fireEvent.click(screen.getByRole('button', { name: 'Sök' }))
  }

  it('hittar även äldre anteckningar och hoppar till de visade', async () => {
    const synlig = post('j1', 'Pratade om körkortet.')
    db.journal = [tillRad(synlig), tillRad(post('gammal', 'Körkort saknas sedan länge.'))]
    rita([synlig])
    sok('körkort')
    expect(await screen.findByText(/2 träffar på ”körkort”, av 2 sökta/)).toBeInTheDocument()
    expect(screen.getByText(/äldre än listan nedan/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Visa i journalen/ }))
    const kort = document.getElementById('journalpost-j1')!
    expect(kort).toHaveFocus()
    expect(kort.querySelector('mark')).toHaveTextContent('körkortet')
  })

  it('inga träffar säger hur många som söktes, fel säger inte "inga träffar"', async () => {
    const synlig = post('j1', 'Pratade om praktik.')
    db.journal = [tillRad(synlig)]
    rita([synlig])
    sok('körkort')
    expect(await screen.findByText('Inga träffar på ”körkort” i 1 sökt anteckning.')).toBeInTheDocument()
    db.journalFel = true
    sok('körkort')
    expect(await screen.findByRole('alert')).toHaveTextContent('Sökningen gick inte att göra.')
    expect(screen.queryByText(/Inga träffar/)).not.toBeInTheDocument()
  })
})
