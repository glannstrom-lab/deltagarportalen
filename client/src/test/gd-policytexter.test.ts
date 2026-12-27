/**
 * GD2/GD3/GD4 (projektgenomgång 2026-12-27): policytexterna ska stämma med
 * koden, röstinmatningen ska redovisas vid varje mikrofonknapp och gallringen
 * av Tyck till ska finnas som PENDING-migration.
 *
 * GD_ROT pekar om vilket träd som läses (används bara för att visa att testet
 * faller mot gammal kod).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SRC = process.env.GD_ROT ?? join(__dirname, '..')
const las = (fil: string) => readFileSync(join(SRC, fil), 'utf-8')
const locale = (sprak: 'sv' | 'en') => JSON.parse(las(`i18n/locales/${sprak}.json`))

describe.each(['sv', 'en'] as const)('GD2 — AI- och policytexter (%s)', (sprak) => {
  const l = locale(sprak)

  it('lovar inte att känsliga uppgifter aldrig skickas, och säger att dagboken kräver godkännande', () => {
    expect(l.aiPolicy.dataFlow.notSentList).not.toMatch(/andra känsliga uppgifter|other sensitive information/i)
    expect(l.aiPolicy.dataFlow.notSentList).toMatch(/dagboken|diary/i)
  })

  it('säger att AI-teamets samtal sparas och att loggen har användar-id', () => {
    expect(l.aiPolicy.questions.a2).toMatch(/AI-teamet sparas|AI team are saved/i)
    expect(l.aiPolicy.security.logs).toMatch(/användar-id|user ID/i)
  })

  it('påstår inte avtal med alla biträden och nämner Resend', () => {
    expect(l.privacy.sharing.dpasIntro).not.toMatch(/avtal med alla biträden|agreements with every processor/i)
    expect(l.privacy.sharing.emailDesc ?? '').toContain('Resend')
  })

  it('påstår inte Data Privacy Framework och skriver inte bara om AI-överföringar', () => {
    expect(l.privacy.transfers.safeguardsDesc).toMatch(/inte EU-US|not the EU-US/i)
    expect(l.privacy.transfers.intro).toContain('Sentry')
  })

  it('nämner radering av inaktiva konton efter 24 månader, utan att lova en varning', () => {
    expect(l.privacy.retention.inactiveDesc ?? '').toContain('24')
    expect(l.privacy.retention.inactiveDesc ?? '').not.toMatch(/varning|warn/i)
  })

  it('GD3: ordräkningen döljer inte att ljudet lämnar webbläsaren', () => {
    expect(l.interviewSimulator.leverans.integritet).toContain('Google')
    expect(l.tal.mikrofonInfo ?? '').toContain('Google')
    expect(l.privacy.voice?.body ?? '').toContain('Google')
  })
})

describe('GD3 — upplysningen står vid varje mikrofonknapp', () => {
  it.each(['pages/JobSearch.tsx', 'pages/InterviewSimulator.tsx', 'components/ai-team/AgentChat.tsx'])(
    '%s', (fil) => {
      expect(las(fil)).toContain('<MikrofonUpplysning')
    },
  )

  it('policysidan har ett stycke om röstinmatning och ingen LinkedIn-länk', () => {
    expect(las('pages/Privacy.tsx')).toContain("t('privacy.voice.body'")
    expect(las('pages/Privacy.tsx')).not.toContain('linkedin.com')
  })
})

describe('GD4 — gallring av Tyck till', () => {
  const sql = () => readFileSync(
    join(__dirname, '../../../supabase/migrations/PENDING_20261227_gd4_tyck_till_gallring.sql'), 'utf-8')

  it('raderar texten med kontot, gallrar på tid och stänger anon', () => {
    expect(sql().startsWith('-- PENDING')).toBe(true)
    expect(sql()).toContain('ON DELETE CASCADE')
    expect(sql()).toContain("INTERVAL '12 months'")
    expect(sql()).toMatch(/REVOKE ALL ON public\.tyck_till FROM PUBLIC;\s*REVOKE ALL ON public\.tyck_till FROM anon;/)
  })
})
