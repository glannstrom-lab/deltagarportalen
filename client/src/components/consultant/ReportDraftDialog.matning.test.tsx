/**
 * AIX23: utkastets utfall räknas som ett tal. Testet fäller om något annat än
 * funktion och utfall ur de fasta listorna skickas till räknaren.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { ReportDraftDialog } from './ReportDraftDialog'
import { callAI } from '@/services/aiApi'
import { andradAndel, klassaUtkast, AI_LOGG_FINNS } from '@/services/aiLogg'

const rpc = vi.hoisted(() => vi.fn(async () => ({ data: null, error: null })))

vi.mock('@/lib/supabase', () => {
  const bygg = (table: string) => {
    const b: Record<string, unknown> = {}
    const kedja = () => b
    for (const m of ['select', 'eq', 'order', 'gte']) b[m] = vi.fn(kedja)
    const data = table === 'consultant_journal'
      ? [{ content: 'Hemlig journaltext.', category: 'GENERAL', created_at: new Date().toISOString() }]
      : []
    b.then = (los: (v: unknown) => void) => los({ data, error: null })
    return b
  }
  return {
    supabase: {
      auth: {
        getUser: vi.fn(async () => ({ data: { user: { id: 'konsulent-1' } } })),
        getSession: vi.fn(async () => ({ data: { session: { access_token: 't', user: { id: 'konsulent-1' } } } })),
      },
      from: vi.fn(bygg),
      rpc,
    },
  }
})
vi.mock('@/services/aiApi', () => ({ callAI: vi.fn() }))

const UTKAST = 'Deltagaren har sökt tre jobb och varit på ett besök hos arbetsgivaren under perioden.'

beforeEach(() => {
  sessionStorage.clear()
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(async () => {}) }, configurable: true })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

async function skapa(namn: RegExp = /skapa utkast/i) {
  vi.mocked(callAI).mockResolvedValueOnce({ utkast: UTKAST } as never)
  fireEvent.click(screen.getByRole('button', { name: namn }))
  return await screen.findByLabelText('Rapportutkast')
}

const rendera = (props: { matUtkast?: boolean } = { matUtkast: true }) =>
  render(<ReportDraftDialog isOpen onClose={vi.fn()} participantId="p1" {...props} />)

/** Exakt två fält ur fasta listor. Ett extra fält eller en text fäller. */
const bara = (utfall: string) => ['rakna_ai_utkast', { p_funktion: 'konsulent-rapportutkast', p_utfall: utfall }]

async function kopiera() {
  fireEvent.click(screen.getByRole('button', { name: /^kopiera|^kopierat/i }))
  await screen.findByRole('button', { name: /kopierat/i })
}

describe('AIX23: utfallet räknas utan text', () => {
  it.each([
    ['oforandrat', UTKAST],
    ['latt_andrat', UTKAST.replace('tre', 'fyra')],
    ['kraftigt_andrat', 'Helt omskrivet av mig.'],
  ])('%s vid kopiering, och bara en gång', async (utfall, sparad) => {
    rendera()
    const ruta = await skapa()
    fireEvent.change(ruta, { target: { value: sparad } })
    await kopiera()
    await kopiera()
    expect(rpc.mock.calls).toEqual([bara(utfall)])
  })

  it('kastat när utkastet slängs', async () => {
    rendera()
    await skapa()
    fireEvent.click(screen.getByRole('button', { name: /kasta utkastet/i }))
    expect(rpc.mock.calls).toEqual([bara('kastat')])
  })

  it('kastat när ett nytt utkast ersätter ett som aldrig hämtats ut', async () => {
    rendera()
    await skapa()
    await skapa(/skapa nytt utkast/i)
    await waitFor(() => expect(rpc.mock.calls).toEqual([bara('kastat')]))
  })

  it('ett återställt utkast mäts mot AI:ns text, inte mot det sparade', async () => {
    const forsta = rendera()
    fireEvent.change(await skapa(), { target: { value: 'Helt omskrivet av mig.' } })
    forsta.unmount()
    rendera()
    fireEvent.click(await screen.findByRole('button', { name: /fortsätt på utkastet/i }))
    await kopiera()
    expect(rpc.mock.calls).toEqual([bara('kraftigt_andrat')])
  })

  it('av som standard: inget anrop och ingen kopia av originalet sparas', async () => {
    expect(AI_LOGG_FINNS).toBe(false)
    const vy = rendera({})
    await skapa()
    vy.unmount()
    expect(sessionStorage.getItem('jobin-rapportutkast:konsulent-1:p1')).not.toContain('matning')
    rendera({})
    fireEvent.click(await screen.findByRole('button', { name: /börja om/i }))
    expect(rpc).not.toHaveBeenCalled()
  })

  it('avståndet räknas på ord', () => {
    expect(andradAndel('a b c d e', 'a  b c d e\n')).toBe(0)
    expect(klassaUtkast('a b c d e', 'a b c d x')).toBe('latt_andrat')
    expect(klassaUtkast('a b c d e', 'a x y d e')).toBe('kraftigt_andrat')
  })
})
