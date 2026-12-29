import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, act, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import '@/i18n/config'
import Driftstatus from './Driftstatus'

// Samma form som supabase/functions/health/index.ts svarar med.
const svarFran = (database: 'ok' | 'error', storage: 'ok' | 'error') => {
  const status = database === 'error' ? 'unhealthy' : storage === 'error' ? 'degraded' : 'healthy'
  return new Response(
    JSON.stringify({ status, timestamp: '2026-12-29T15:51:02.482Z', checks: { database, storage } }),
    { status: status === 'unhealthy' ? 503 : 200 },
  )
}
const nere = () => Promise.reject(new TypeError('Failed to fetch'))

type Svar = () => Response | Promise<Response>

function stubbaFetch(tjanst: Svar, webb: Svar = () => new Response(null, { status: 200 })) {
  const mock = vi.fn(async (url: string, _init?: RequestInit) => (url === '/' ? webb() : tjanst()))
  vi.stubGlobal('fetch', mock)
  return mock
}

const visa = () => render(<MemoryRouter><Driftstatus /></MemoryRouter>)
const rubrik = (namn: string | RegExp) => screen.findByRole('heading', { level: 2, name: namn })
const del = (id: string) => within(screen.getByTestId(`del-${id}`))
const knapp = () => screen.getByRole('button', { name: 'Kontrollera igen' })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Driftstatus', () => {
  it('visar att den kontrollerar innan svaret kommit, utan att påstå något', () => {
    stubbaFetch(() => new Promise<Response>(() => {}))
    visa()
    expect(screen.getByRole('heading', { level: 2, name: 'Kontrollerar …' })).toBeInTheDocument()
    expect(screen.queryByText('Fungerar')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Kontrollerat/)).not.toBeInTheDocument()
  })

  it('fungerar: alla tre delar och tidpunkt', async () => {
    stubbaFetch(() => svarFran('ok', 'ok'))
    visa()
    await rubrik('Det vi kontrollerar fungerar')
    for (const id of ['webb', 'databas', 'filer']) expect(del(id).getByText('Fungerar')).toBeInTheDocument()
    expect(screen.getByText(/^Kontrollerat/)).toBeInTheDocument()
    expect(screen.queryByText('Det här kan du göra')).not.toBeInTheDocument()
  })

  it('hälsoanropet bär inga egna headers (annars preflight, som funktionen svarar 405 på)', async () => {
    const mock = stubbaFetch(() => svarFran('ok', 'ok'))
    visa()
    await rubrik('Det vi kontrollerar fungerar')
    const anrop = mock.mock.calls.find(([url]) => url.endsWith('/functions/v1/health'))!
    expect(anrop[1]?.headers).toBeUndefined()
    expect(anrop[1]?.method).toBeUndefined()
  })

  it('störning i databasen (503) namnger delen och säger vad man kan göra', async () => {
    stubbaFetch(() => svarFran('error', 'ok'))
    visa()
    await rubrik('Störning: databasen')
    expect(del('databas').getByText('Störning')).toBeInTheDocument()
    expect(del('filer').getByText('Fungerar')).toBeInTheDocument()
    expect(screen.getByText(/problem att logga in/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'support@jobin.se' })).toHaveAttribute('href', 'mailto:support@jobin.se')
  })

  it('störning i fillagringen (degraded, 200)', async () => {
    stubbaFetch(() => svarFran('ok', 'error'))
    visa()
    await rubrik('Störning: lagringen av filer')
    expect(screen.getByText(/ladda upp eller öppna filer/)).toBeInTheDocument()
    expect(screen.queryByText(/problem att logga in/)).not.toBeInTheDocument()
  })

  it('503 utan delbesked: störning, men delarna visas som okända', async () => {
    stubbaFetch(() => new Response(JSON.stringify({ status: 'unhealthy', timestamp: 'x' }), { status: 503 }))
    visa()
    await rubrik('Störning')
    expect(del('databas').getByText('—')).toBeInTheDocument()
    expect(del('databas').getByText('Vi fick inget svar om den här delen.')).toBeInTheDocument()
  })

  it('webbplatsen svarar med fel', async () => {
    stubbaFetch(() => svarFran('ok', 'ok'), () => new Response(null, { status: 500 }))
    visa()
    await rubrik('Störning: webbplatsen')
  })

  it('tjänsten svarar men webbplatsen går inte att nå: störning, inte läsarens nät', async () => {
    stubbaFetch(() => svarFran('ok', 'ok'), nere)
    visa()
    await rubrik('Störning: webbplatsen')
  })

  it('inget svar alls: kunde inte kontrollera, och säger att det kan vara det egna nätet', async () => {
    stubbaFetch(nere, nere)
    visa()
    await rubrik('Vi kunde inte kontrollera läget')
    expect(screen.getByText(/ditt eget nät/)).toBeInTheDocument()
    expect(screen.queryByText('Fungerar')).not.toBeInTheDocument()
    expect(screen.queryByText('Störning')).not.toBeInTheDocument()
  })

  it('ett svar som inte är ett hälsosvar räknas inte som besked', async () => {
    stubbaFetch(() => new Response(JSON.stringify({ error: 'Internt fel' }), { status: 500 }))
    visa()
    await rubrik('Vi kunde inte kontrollera läget')
    expect(del('webb').getByText('Fungerar')).toBeInTheDocument()
    expect(del('databas').getByText('—')).toBeInTheDocument()
  })

  it('ger upp efter tidsgränsen', async () => {
    vi.useFakeTimers()
    const hanger = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_res, rej) => {
          init?.signal?.addEventListener('abort', () => rej(new DOMException('abort', 'AbortError')))
        }),
    )
    vi.stubGlobal('fetch', hanger)
    visa()
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(screen.getByRole('heading', { level: 2, name: 'Vi kunde inte kontrollera läget' })).toBeInTheDocument()
  })

  it('spärrar snabba klick och pollar aldrig själv', async () => {
    vi.useFakeTimers()
    const mock = stubbaFetch(() => svarFran('ok', 'ok'))
    visa()
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(mock).toHaveBeenCalledTimes(2)

    expect(knapp()).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(knapp())
    fireEvent.click(knapp())
    expect(mock).toHaveBeenCalledTimes(2)

    await act(() => vi.advanceTimersByTimeAsync(10 * 60_000))
    expect(mock).toHaveBeenCalledTimes(2)

    expect(knapp()).toHaveAttribute('aria-disabled', 'false')
    fireEvent.click(knapp())
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(mock).toHaveBeenCalledTimes(4)
  })
})
