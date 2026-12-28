/**
 * Uppdrag B (2026-09-22, "persistens och utloggning"): stores-passet hittade
 * innehållsbärande localStorage-nycklar som låg UTANFÖR
 * `USER_SCOPED_STORAGE_KEYS` och därför överlevde `clearUserScopedStorage()`
 * — sparade jobb, intervjusimulatorns sessioner/utkast, och fyra
 * Zustand-persisterade stores vars in-memory-rensning
 * (`lib/rensaVidUtloggning.ts`) bara triggar om store-modulen redan laddats
 * i sessionen.
 *
 * Testet nedan verifierar mekaniken direkt mot `localStorage` (jsdom), inte
 * bara att strängarna står i listan — en sträng i en array bevisar
 * ingenting om vad `clearUserScopedStorage()` faktiskt gör vid körning.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { USER_SCOPED_STORAGE_KEYS, clearUserScopedStorage } from './safeStorage'
import {
  INSTALLNINGAR_GAMMAL_NYCKEL,
  INSTALLNINGAR_INNEHALL,
  INSTALLNINGAR_TILLGANGLIGHET,
} from '@/lib/installningarLagring'

const NYA_NYCKLAR_UPPDRAG_B = [
  'savedJobs',
  'saved-jobs',
  'interview_sessions',
  'interview_simulator_sessions',
  'interview_simulator_utkast',
  'ai-team-storage',
  'cv-ui-storage',
  'energy-storage',
  'profile-storage',
] as const

beforeEach(() => {
  localStorage.clear()
})

describe('USER_SCOPED_STORAGE_KEYS — uppdrag B, 2026-09-22', () => {
  it('innehåller de nya nycklarna (sparade jobb, intervjusimulator, fyra Zustand-stores)', () => {
    for (const key of NYA_NYCKLAR_UPPDRAG_B) {
      expect(USER_SCOPED_STORAGE_KEYS, `saknar "${key}"`).toContain(key)
    }
  })

  it('clearUserScopedStorage() raderar de nya nycklarna på riktigt, inte bara i listan', () => {
    for (const key of NYA_NYCKLAR_UPPDRAG_B) localStorage.setItem(key, 'x')
    // Sanity: faktiskt satta innan rensning, annars bevisar removeItem inget.
    for (const key of NYA_NYCKLAR_UPPDRAG_B) expect(localStorage.getItem(key)).toBe('x')

    clearUserScopedStorage()

    for (const key of NYA_NYCKLAR_UPPDRAG_B) {
      expect(localStorage.getItem(key), `"${key}" borde vara raderad`).toBeNull()
    }
  })

  it('ST3: rensar innehållsnyckeln men INTE tillgänglighetsnyckeln (utan att storen laddats)', () => {
    expect(USER_SCOPED_STORAGE_KEYS).toContain(INSTALLNINGAR_INNEHALL)
    expect(USER_SCOPED_STORAGE_KEYS).not.toContain(INSTALLNINGAR_TILLGANGLIGHET)
    expect(USER_SCOPED_STORAGE_KEYS).not.toContain(INSTALLNINGAR_GAMMAL_NYCKEL)

    localStorage.setItem(INSTALLNINGAR_TILLGANGLIGHET, JSON.stringify({ state: { language: 'en', highContrast: true } }))
    localStorage.setItem(INSTALLNINGAR_INNEHALL, JSON.stringify({ state: { energyLevel: 'low', weeklySummary: true } }))
    clearUserScopedStorage()
    expect(localStorage.getItem(INSTALLNINGAR_TILLGANGLIGHET)).not.toBeNull()
    expect(localStorage.getItem(INSTALLNINGAR_INNEHALL)).toBeNull()
  })

  it('USER_SCOPED_STORAGE_KEYS har inga dubbletter', () => {
    const unika = new Set(USER_SCOPED_STORAGE_KEYS)
    expect(unika.size).toBe(USER_SCOPED_STORAGE_KEYS.length)
  })
})

/**
 * Golvet: ingen nyckel får försvinna ur listan tyst.
 *
 * Tillagt 2026-09-24 efter ett mutationsstickprov: 'wellness_data' och
 * 'calendar_mood_entries' — hälsouppgifter, art. 9 — kunde strykas ur
 * USER_SCOPED_STORAGE_KEYS utan att ett enda test föll. Testet ovan pinnar bara
 * nycklarna från uppdrag B. Nästa person som loggade in på samma dator hade då
 * fått föregångarens mående.
 *
 * Listan nedan är hela USER_SCOPED_STORAGE_KEYS den 2026-09-24. Nya nycklar får
 * läggas till i källan utan att röra testet (arrayContaining); att TA BORT en
 * kräver att den stryks här också, alltså ett medvetet beslut.
 */
describe('USER_SCOPED_STORAGE_KEYS — golv', () => {
  const GOLV = [
    'auth-storage', 'cv-edit-version', 'cv-draft', 'cv-last-saved', 'cv-data',
    'default_cv_id', 'cover-letter-write-draft', 'spontaneous-focus-draft',
    'job-applications-crm', 'platsbanken_saved_jobs', 'platsbanken_saved_searches',
    'interest-guide-share', 'interest-result', 'wellness_data', 'dailyTaskDate',
    'dailyTaskIndex', 'dailyTaskCompleted', 'energy-level', 'calendar_events',
    'calendar_goals', 'calendar_mood_entries', 'content-calendar', 'brand-audit-answers',
    'portfolio-items', 'elevator-pitches', 'visibility-progress', 'article_bookmarks',
    'article-bookmarks', 'article_checklists', 'integration-checklist',
    'negotiationChecklist', 'negotiationPrep', 'culture-preferences',
    'dashboard_preferences', 'user_preferences', 'savedJobs', 'saved-jobs',
    'interview_sessions', 'interview_simulator_sessions', 'interview_simulator_utkast',
    'ai-team-storage', 'cv-ui-storage', 'energy-storage', 'profile-storage',
    'jobin_senaste_sidor', 'jobin_daily_job', 'jobin_daily_job_date',
    'jobin_daily_job_filter', 'jobin_daily_job_seen',
    // SX1 2026-12-27
    'interview_berattelser', 'jobin-aiteam-med-maende', 'aiTeam_lastVisitedRoute',
    'jobin_visited_features', 'job-alerts', 'job-notifications', 'spontaneous-visited',
    'ks3-samtyckesfraga-uppskjuten', 'jobin_visa_som', 'jobin_demo_ursprung', 'jobin_demo_konton',
  ]

  it('innehåller varje nyckel som fanns 2026-09-24', () => {
    const saknas = GOLV.filter((k) => !USER_SCOPED_STORAGE_KEYS.includes(k))
    expect(saknas, 'nycklar som inte längre rensas vid utloggning').toEqual([])
  })

  it('hälsouppgifterna rensas på riktigt', () => {
    for (const k of ['wellness_data', 'calendar_mood_entries', 'energy-level']) {
      localStorage.setItem(k, '{"x":1}')
    }
    clearUserScopedStorage()
    for (const k of ['wellness_data', 'calendar_mood_entries', 'energy-level']) {
      expect(localStorage.getItem(k), k).toBeNull()
    }
  })
})

describe('SX1: nästa person på en delad dator', () => {
  /** setup.ts-mocken saknar length/key, så prefixrensningen prövas mot en egen lagring. */
  function riktigLagring(): Storage {
    const m = new Map<string, string>()
    return {
      get length() { return m.size },
      key: (i: number) => [...m.keys()][i] ?? null,
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => { m.set(k, v) },
      removeItem: (k: string) => { m.delete(k) },
      clear: () => m.clear(),
    }
  }

  afterEach(() => vi.unstubAllGlobals())

  it('berättelserna och måendevalet raderas', () => {
    localStorage.setItem('interview_berattelser', '[{"id":"b1"}]')
    localStorage.setItem('jobin-aiteam-med-maende', 'ja')
    clearUserScopedStorage()
    expect(localStorage.getItem('interview_berattelser')).toBeNull()
    expect(localStorage.getItem('jobin-aiteam-med-maende')).toBeNull()
  })

  it('sessionStorage rensas också (cv-draft skrivs dit)', () => {
    sessionStorage.setItem('cv-draft', '{"firstName":"Anna"}')
    clearUserScopedStorage()
    expect(sessionStorage.getItem('cv-draft')).toBeNull()
  })

  it('nycklar med rörligt slut rensas, andra får vara', () => {
    vi.stubGlobal('localStorage', riktigLagring())
    vi.stubGlobal('sessionStorage', riktigLagring())
    sessionStorage.setItem('jobin-rapportutkast:k1:d1', 'text om deltagaren')
    localStorage.setItem('drafts_brev', '{}')
    localStorage.setItem('theme', 'dark')
    clearUserScopedStorage()
    expect(sessionStorage.getItem('jobin-rapportutkast:k1:d1')).toBeNull()
    expect(localStorage.getItem('drafts_brev')).toBeNull()
    expect(localStorage.getItem('theme')).toBe('dark')
  })
})

describe('SX6: gästsvaren', () => {
  it('raderas vid utloggning', () => {
    sessionStorage.setItem('jobin-gast-yrkestest', '{"svar":[1]}')
    clearUserScopedStorage()
    expect(sessionStorage.getItem('jobin-gast-yrkestest')).toBeNull()
  })
})
