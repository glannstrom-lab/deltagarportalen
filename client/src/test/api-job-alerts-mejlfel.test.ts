/**
 * DV2 (2026-12-27): jobbevakningens mejl försvann utan larm när Resend var
 * nere — tidsstämpeln flyttades före utskicket, svaret ignorerades och jobbet
 * svarade 200. Ett läsfel i databasen räknades som "0 bevakningar".
 *
 * Testet kör den riktiga handlern med nätverket stubbat och ett minne för
 * `job_alerts` och `job_notifications`, så att flera körningar i rad går att
 * följa.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const require = createRequire(import.meta.url)
const MODUL = resolve(__dirname, '../../api/job-alerts.js')
type Handler = (req: unknown, res: unknown) => Promise<void>

const jobb = (id: string, dag: string) => ({ id, headline: `Jobb ${id}`, employer: { name: 'AB' }, publication_date: dag })

function varld(alert: Record<string, unknown>, annonser: ReturnType<typeof jobb>[]) {
  const tillstand = {
    alert, annonser, resendNere: false, lasfelPa: '' as string,
    kanda: new Set<string>(), mejl: [] as string[], notiser: 0,
  }
  global.fetch = vi.fn(async (input: unknown, init?: { method?: string; body?: string }) => {
    const url = String(typeof input === 'string' ? input : (input as { url: string }).url)
    const method = (init?.method || 'GET').toUpperCase()
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    const body = () => JSON.parse(init?.body || '{}')

    if (url.startsWith('https://jobsearch.api.jobtechdev.se')) {
      const efter = new Date(new URL(url).searchParams.get('published-after') || 0)
      return json({ hits: tillstand.annonser.filter((a) => new Date(a.publication_date) > efter) })
    }
    if (url.startsWith('https://api.resend.com')) {
      if (tillstand.resendNere) return new Response('nere', { status: 503 })
      tillstand.mejl.push(String(body().subject))
      return json({ id: 'm' })
    }
    if (url.includes('/rest/v1/rpc/check_rate_limit')) return json([{ allowed: true, remaining: 4, reset_at: null }])
    const tabell = url.split('/rest/v1/')[1].split('?')[0]
    if (method === 'GET' && tabell === tillstand.lasfelPa) return json({ message: 'db nere' }, 500)
    if (tabell === 'job_alerts') {
      if (method === 'PATCH') { Object.assign(tillstand.alert, body()); return json([]) }
      return json(url.includes('select=user_id') ? [{ user_id: 'u1' }] : [tillstand.alert])
    }
    if (tabell === 'job_notifications') {
      if (method === 'GET') return json([...tillstand.kanda].map((job_id) => ({ job_id })))
      tillstand.kanda.add(body().job_id)
      return json([], 201)
    }
    if (tabell === 'notifications') { tillstand.notiser++; return json([], 201) }
    if (tabell === 'profiles') return json([{ email: 'anna@jobin-test.se' }])
    if (tabell === 'user_preferences') return json([])
    if (tabell === 'email_notifications') return json([], 201)
    throw new Error(`Oväntat nätverksanrop: ${method} ${url}`)
  }) as unknown as typeof fetch
  return tillstand
}

async function kor(nu: string) {
  vi.setSystemTime(new Date(nu))
  delete require.cache[require.resolve(MODUL)]
  const handler = require(MODUL) as Handler
  const svar = { status: 200, body: {} as Record<string, unknown> }
  const res = {
    setHeader: vi.fn(), end: vi.fn(),
    status(c: number) { svar.status = c; return res },
    json(b: Record<string, unknown>) { svar.body = b; return res },
  }
  await handler({ method: 'GET', headers: { authorization: 'Bearer hemlig' }, query: { action: 'check' } }, res)
  return svar
}

const ENV = { VITE_SUPABASE_URL: 'https://stub.supabase.co', VITE_SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's', CRON_SECRET: 'hemlig', RESEND_API_KEY: 're', EMAIL_FROM: 'Jobin <n@jobin.se>', SENTRY_DSN: '' }
const original = global.fetch

beforeEach(() => {
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  global.fetch = original
})

const bevakning = (frekvens: string, senast: string) => ({ id: 'a1', user_id: 'u1', name: 'Lager', query: 'lager', is_active: true, notification_frequency: frekvens, last_checked_at: senast })

describe('job-alerts: mejltjänsten nere', () => {
  it('daglig: 500, fönstret står kvar, och annonsen mejlas en gång när tjänsten är tillbaka', async () => {
    const v = varld(bevakning('daily', '2026-09-28T06:00:00.000Z'), [jobb('1', '2026-09-28T12:00:00Z')])
    v.resendNere = true

    const fel = await kor('2026-09-29T06:00:00Z')
    expect(fel.status).toBe(500)
    expect(fel.body).toMatchObject({ skickade: 0, fel: 1 })
    expect(v.alert.last_checked_at).toBe('2026-09-28T06:00:00.000Z')

    v.resendNere = false
    const ok = await kor('2026-09-30T06:00:00Z')
    expect(ok.status).toBe(200)
    await kor('2026-10-01T06:00:00Z')

    expect(v.mejl).toHaveLength(1)
    expect(v.mejl[0]).toContain('1 nya jobb')
    expect(v.notiser).toBe(1)
  })

  it('veckovis: ett fallet måndagsmejl skickas på tisdagen, utan dubbel portalnotis', async () => {
    // Måndagen 21/9 gick bra; en annons kom på onsdagen.
    const v = varld(bevakning('weekly', '2026-09-21T06:00:00.000Z'), [jobb('1', '2026-09-23T12:00:00Z')])
    await kor('2026-09-24T06:00:00Z') // torsdag: portalnotis, inget mejl
    expect(v.mejl).toHaveLength(0)
    expect(v.alert.last_checked_at).toBe('2026-09-21T06:00:00.000Z')

    v.resendNere = true
    expect((await kor('2026-09-28T06:00:00Z')).status).toBe(500)
    v.resendNere = false
    await kor('2026-09-29T06:00:00Z') // tisdag
    await kor('2026-09-30T06:00:00Z')
    await kor('2026-10-05T06:00:00Z') // nästa måndag: inget nytt

    expect(v.mejl).toHaveLength(1)
    expect(v.notiser).toBe(1)
  })
})

describe('job-alerts: läsfel är inte noll bevakningar', () => {
  it.each(['job_alerts', 'profiles', 'job_notifications'])('svarar 500 när %s inte går att läsa', async (tabell) => {
    const v = varld(bevakning('daily', '2026-09-28T06:00:00.000Z'), [jobb('1', '2026-09-28T12:00:00Z')])
    v.lasfelPa = tabell

    const svar = await kor('2026-09-29T06:00:00Z')

    expect(svar.status).toBe(500)
    expect(v.alert.last_checked_at).toBe('2026-09-28T06:00:00.000Z')
  })
})
