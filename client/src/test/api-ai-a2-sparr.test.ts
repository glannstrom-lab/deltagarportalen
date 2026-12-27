/**
 * SX4: spärr A2 ska gälla på servern, inte bara i gränssnittet, och de två
 * konstanterna får inte gå isär.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { A2_BESVARAD } from '@/components/consultant/a2Sparr'

const require = createRequire(import.meta.url)
const AI = resolve(__dirname, '../../api/ai.js')

type Handler = ((req: unknown, res: unknown) => Promise<unknown>) & {
  A2_BESVARAD: boolean
  A2_FUNKTIONER: Set<string>
}

function ladda(): Handler {
  delete require.cache[AI]
  return require(AI) as Handler
}

const ENV_KEYS = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'OPENROUTER_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SERVICE_KEY', 'SENTRY_DSN']
const saved: Record<string, string | undefined> = {}
const originalFetch = global.fetch
let openrouter = 0

beforeEach(() => {
  for (const k of ENV_KEYS) saved[k] = process.env[k]
  process.env.VITE_SUPABASE_URL = 'https://stub.supabase.co'
  process.env.VITE_SUPABASE_ANON_KEY = 'anon-stub'
  process.env.OPENROUTER_API_KEY = 'or-stub'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-stub'
  delete process.env.SUPABASE_SERVICE_KEY
  delete process.env.SENTRY_DSN
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  openrouter = 0
  // Demokonto med alla roller: ingen får förbi spärren.
  global.fetch = vi.fn(async (input: unknown) => {
    const url = String(typeof input === 'string' ? input : (input as { url: string }).url)
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    if (url.includes('openrouter.ai')) { openrouter++; return json({ choices: [{ message: { content: '{}' } }] }) }
    if (url.includes('/auth/v1/user')) return json({ id: 'u1', aud: 'authenticated', email: 'demo@jobin.se' })
    if (url.includes('/rest/v1/rpc/check_rate_limit')) return json([{ allowed: true, remaining: 9 }])
    if (url.includes('/rest/v1/profiles')) return json({ role: 'SUPERADMIN', roles: ['SUPERADMIN', 'CONSULTANT'] })
    if (url.includes('/rest/v1/organization_members')) return json([])
    return json([])
  }) as unknown as typeof fetch
})

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k]
    else process.env[k] = saved[k]
  }
  global.fetch = originalFetch
  vi.restoreAllMocks()
})

describe('spärr A2 i /api/ai', () => {
  it('serverns konstant följer klientens', () => {
    expect(ladda().A2_BESVARAD).toBe(A2_BESVARAD)
  })

  it('spärrar exakt de tre funktioner gränssnittet döljer', () => {
    expect([...ladda().A2_FUNKTIONER].sort()).toEqual(
      ['konsulent-aktivitetsforslag', 'konsulent-journalpost', 'konsulent-namndtext'],
    )
  })

  it.each(['konsulent-journalpost', 'konsulent-namndtext', 'konsulent-aktivitetsforslag'])(
    '%s nekas före modellanropet',
    async (fn) => {
      const captured: { status: number; body: Record<string, unknown> | null } = { status: 0, body: null }
      const res = {
        setHeader: vi.fn(),
        status(code: number) { captured.status = code; return res },
        json(body: Record<string, unknown>) { captured.body = body; return res },
        end: vi.fn(),
      }
      await ladda()({ method: 'POST', headers: { authorization: 'Bearer tok' }, body: { function: fn, data: { stolpar: 'x', mal: 'y' } } }, res)
      expect(captured.status).toBe(403)
      expect(captured.body).toMatchObject({ code: 'A2_EJ_BESVARAD' })
      expect(openrouter).toBe(0)
    },
  )
})
