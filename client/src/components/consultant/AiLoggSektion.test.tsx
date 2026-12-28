import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { AiLoggSektion } from './AiLoggSektion'
import { orgApi } from '@/services/orgApi'
import { mfaApi } from '@/services/mfaApi'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase', () => ({ supabase: { rpc } }))
vi.mock('@/services/orgApi', () => ({ orgApi: { myMemberships: vi.fn() } }))
vi.mock('@/services/mfaApi', () => ({ mfaApi: { assurans: vi.fn(async () => ({ nuvarande: 'aal2' })) } }))

const medlem = (role: string) => [{ org_id: 'o1', role, organization: { id: 'o1', name: 'Kommunen', is_demo: false } }]
const somChef = () => vi.mocked(orgApi.myMemberships).mockResolvedValue(medlem('chef') as never)

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('AiLoggSektion', () => {
  it('visar antal per funktion och månad, små tal som "färre än 5"', async () => {
    somChef()
    rpc.mockResolvedValue({
      data: {
        anrop: [
          { manad: '2026-12', funktion: 'konsulent-lagesbild', antal: 12 },
          { manad: '2026-12', funktion: 'cv-writing', antal: null },
        ],
        utkast: [{ manad: '2026-12', funktion: 'konsulent-rapportutkast', utfall: 'oforandrat', antal: 7 }],
      },
      error: null,
    })
    render(<AiLoggSektion />)
    expect(await screen.findByText('AI-anrop december 2026')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /lägesbild.*12/i })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /skrivhjälp i cv.*färre än 5/i })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /kopierat oförändrat 7/i })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /kastat färre än 5/i })).toBeInTheDocument()
    expect(screen.getByText(/region som svarade loggas inte/i)).toBeInTheDocument()
  })

  it('visas inte för den som inte är chef eller admin', async () => {
    vi.mocked(orgApi.myMemberships).mockResolvedValue(medlem('konsulent') as never)
    const { container } = render(<AiLoggSektion />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
    expect(rpc).not.toHaveBeenCalled()
  })

  it('ett läsfel är ett fel, inte en tom logg', async () => {
    somChef()
    rpc.mockResolvedValue({ data: null, error: { message: 'nej' } })
    render(<AiLoggSektion />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText(/inga ai-anrop/i)).not.toBeInTheDocument()
  })

  it('utan tvåstegsinloggning görs inget anrop', async () => {
    somChef()
    vi.mocked(mfaApi.assurans).mockResolvedValueOnce({ nuvarande: 'aal1', nasta: 'aal2' })
    render(<AiLoggSektion />)
    expect(await screen.findByText(/tvåstegsverifiering/i)).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('migrationen för AI-loggen', () => {
  const sql = readFileSync(resolve(__dirname, '../../../../supabase/migrations/PENDING_20261228_ai_logg_och_utkastutfall.sql'), 'utf8')
    .replace(/--.*$/gm, '')

  it('räknartabellen har inget fritt textfält och inget användar-id', () => {
    const tabell = sql.match(/create table[^(]*\(([\s\S]*?)\n\);/i)?.[1] ?? ''
    const textrader = tabell.split('\n').filter((r) => /\btext\b|jsonb?|varchar/i.test(r))
    expect(textrader.length).toBe(2)
    for (const r of textrader) expect(r).toMatch(/check \(\w+ in \(/i)
    expect(tabell).not.toMatch(/user|consultant|konsulent_id/i)
  })

  it('varje definer-funktion har search_path, återkallad PUBLIC och anon, och rollkontroll', () => {
    const namn = [...sql.matchAll(/create or replace function public\.(\w+)/g)].map((m) => m[1])
    expect(namn).toEqual(['rakna_ai_utkast', 'org_ai_logg'])
    expect(sql.match(/security definer\s+set search_path = public/g)).toHaveLength(2)
    for (const n of namn) {
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${n}\\([^)]*\\) from public;`))
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${n}\\([^)]*\\) from anon;`))
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${n}\\([^)]*\\) to authenticated;`))
    }
    expect(sql).toContain("me.role in ('chef', 'admin')")
  })

  it('funktionen lämnar aldrig ut text eller användar-id ur loggen', () => {
    expect(sql).not.toMatch(/error_message|tokens_used|'user_id'/)
  })
})
