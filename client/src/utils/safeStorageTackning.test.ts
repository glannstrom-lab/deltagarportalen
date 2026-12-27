/**
 * SX1 (2026-12-27): ingen ny lagringsnyckel får glömmas bort.
 *
 * Varje `localStorage`/`sessionStorage`-skrivning och varje persist-namn i
 * `client/src` ska antingen rensas vid utloggning eller stå i UNDANTAG med ett
 * skäl. `interview_berattelser` låg utanför i månader utan att något föll.
 *
 * Kan nyckeln inte läsas ur koden (en variabel, ett funktionsanrop) står
 * anropsstället i DYNAMISKA med de nycklar det faktiskt skriver.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { USER_SCOPED_STORAGE_KEYS, USER_SCOPED_STORAGE_PREFIXES } from './safeStorage'

const SRC = resolve(__dirname, '..')

/** Får överleva utloggning. Avslutande `*` = allt med det prefixet. */
const UNDANTAG: Record<string, string> = {
  // Utseende, språk och tillgänglighet — ska gälla nästa gång, även utloggad
  theme: 'temaval',
  language: 'språkval',
  lattSvenska: 'lätt svenska',
  'language-osparat': 'språkval som inte hunnit till molnet',
  googleTranslateLanguage: 'sidöversättningens språk',
  'article-font-size': 'textstorlek',
  'sidebar-collapsed': 'menyns läge',
  'deltagarportal-tillganglighet': 'tillgänglighetsval (ST3)',
  'deltagarportal-settings': 'gammal blandad nyckel, migreras bort vid start',
  // Samtycke och teknik — inget om personen
  jobin_cookie_consent: 'cookieval för webbläsaren',
  jobin_cookie_preferences: 'cookieval för webbläsaren',
  jobin_har_loggat_in: 'bara "någon har loggat in här" (vaktat av App.returnTo.test)',
  'jobin-chunk-reload-ts': 'tidsstämpel mot omladdningsslinga',
  'supabase.auth.token': 'Supabase raderar den själv vid utloggning',
  platsbanken_migrated_to_cloud: 'ja/nej, inget innehåll',
  // Avfärdade tips och rundturer — inget innehåll
  'dismissed-help-tips': 'avfärdade tips',
  'inline-tip-dismissed:*': 'avfärdade tips',
  'cv-onboarding-completed': 'visad rundtur',
  'jobin_tur_avfardad_*': 'visad rundtur, per konto',
  'onboarding-completed:*': 'visad rundtur, per konto',
  profile_onboarding_seen: 'visad rundtur',
  'jobin-guide:*': 'stängd guide, per konto',
  'jobin-onboarding-session-claimed': 'vilket konto som äger flikens rundtur',
  'jobin-radgivare-hord': 'vilka hälsningar fliken spelat',
  'jobin.foretag.raknade-visningar': 'räknarspärr för profilvisningar, bara id',
  'laslogg:visad:*': 'spärr mot dubbla läsloggrader, bara id',
  'besok-loggat:*': 'dagens datum per konto, spärr för besöksloggen',
  lastLoginDate: 'ett datum, skrivs bara utloggad eller vid fel',
  // Innehåll, men kvar med flit
  'jobin-rutiner-*':
    'egna rutiner, nycklade per konto (nästa person ser dem inte) och finns bara i webbläsaren — rensas de är de borta',
}

/** "fil::uttryck" → nycklarna uttrycket står för. */
const DYNAMISKA: Record<string, string[]> = {
  'components/cv/CVOnboarding.tsx::userId ? TUR_NYCKEL + userId : GAMMAL_NYCKEL': ['jobin_tur_avfardad_*', 'cv-onboarding-completed'],
  'components/onboarding/OnboardingFlow.tsx::TUR_NYCKEL + userId': ['jobin_tur_avfardad_*'],
  'components/ui/InlineTip.tsx::STORAGE_PREFIX + storageKey': ['inline-tip-dismissed:*'],
  'components/consultant/ReportDraftDialog.tsx::key': ['jobin-rapportutkast:*'],
  'hooks/useAutoSave.ts::key': ['cover-letter-write-draft'],
  'lib/guideMinne.ts::nyckel(guide, userId)': ['jobin-guide:*'],
  'lib/installningarLagring.ts::INSTALLNINGAR_TILLGANGLIGHET': ['deltagarportal-tillganglighet'],
  'lib/installningarLagring.ts::INSTALLNINGAR_INNEHALL': ['deltagarportal-innehall'],
  'pages/salary/NegotiationTab.tsx::CHECKLIST_NYCKEL': ['negotiationChecklist'],
  'pages/salary/NegotiationTab.tsx::FORBEREDELSE_NYCKEL': ['negotiationPrep'],
  'pages/wellness/rutinLagring.ts::nyckel': ['jobin-rutiner-*'],
  'services/notificationsService.ts::this.STORAGE_KEY': ['job-alerts'],
  'services/notificationsService.ts::this.NOTIFICATIONS_KEY': ['job-notifications'],
  'services/stegLogg.ts::nyckel': ['besok-loggat:*'],
  'services/laslogg.ts::nyckel': ['laslogg:visad:*'],
  'services/visaSomApi.ts::nyckel': ['jobin_demo_ursprung', 'jobin_demo_konton'],
}

function kallfiler(dir: string): string[] {
  return readdirSync(dir).flatMap((namn) => {
    const p = join(dir, namn)
    if (statSync(p).isDirectory()) return namn === 'test' || namn === '__tests__' ? [] : kallfiler(p)
    return /\.tsx?$/.test(namn) && !/\.test\.tsx?$/.test(namn) ? [p] : []
  })
}

/** Första argumentet: fram till kommat eller parentesen på nivå noll. */
function forstaArgument(text: string): string {
  let djup = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '(' || c === '{' || c === '[') djup++
    else if (c === ')' || c === '}' || c === ']') djup--
    if ((c === ',' && djup === 0) || djup < 0) return text.slice(0, i).trim()
  }
  return text.trim()
}

const filer = kallfiler(SRC).map((p) => ({
  fil: relative(SRC, p).replace(/\\/g, '/'),
  kod: readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''),
}))

const konstanter = new Map<string, Set<string>>()
for (const { kod } of filer) {
  for (const m of kod.matchAll(/\bconst (\w+)\s*(?::\s*string)?=\s*'([^']+)'/g)) {
    konstanter.set(m[1], (konstanter.get(m[1]) ?? new Set()).add(m[2]))
  }
}

function lokalKonstant(kod: string, namn: string): string | null {
  return kod.match(new RegExp(`\\bconst ${namn}\\s*=\\s*'([^']+)'`))?.[1] ?? null
}

function nycklarFor(fil: string, kod: string, uttryck: string): string[] | null {
  const kand = DYNAMISKA[`${fil}::${uttryck}`]
  if (kand) return kand
  const literal = uttryck.match(/^'([^']*)'$/)
  if (literal) return [literal[1]]
  const mall = uttryck.match(/^`([^`$]*)\$\{/)
  if (mall && mall[1]) return [`${mall[1]}*`]
  if (/^\w+$/.test(uttryck)) {
    const lokal = lokalKonstant(kod, uttryck)
    if (lokal) return [lokal]
    const global = konstanter.get(uttryck)
    if (global?.size === 1 && /^[A-Z0-9_]+$/.test(uttryck)) return [...global]
  }
  return null
}

const skrivningar: Array<{ fil: string; uttryck: string; nycklar: string[] | null }> = []
for (const { fil, kod } of filer) {
  for (const m of kod.matchAll(/(?:localStorage|sessionStorage)\.setItem\(/g)) {
    const uttryck = forstaArgument(kod.slice(m.index! + m[0].length))
    skrivningar.push({ fil, uttryck, nycklar: nycklarFor(fil, kod, uttryck) })
  }
  // zustand persist: `name:` i samma fil som anropar persist(
  if (/\bpersist\(/.test(kod)) {
    for (const m of kod.matchAll(/^\s*name:\s*([^,\n]+),/gm)) {
      const uttryck = m[1].trim()
      skrivningar.push({ fil, uttryck, nycklar: nycklarFor(fil, kod, uttryck) })
    }
  }
}

function tacks(nyckel: string): boolean {
  if (nyckel.endsWith('*')) {
    const stam = nyckel.slice(0, -1)
    return nyckel in UNDANTAG || USER_SCOPED_STORAGE_PREFIXES.some((p) => stam.startsWith(p))
  }
  return (
    USER_SCOPED_STORAGE_KEYS.includes(nyckel) ||
    USER_SCOPED_STORAGE_PREFIXES.some((p) => nyckel.startsWith(p)) ||
    nyckel in UNDANTAG
  )
}

describe('varje lagringsnyckel rensas vid utloggning eller har ett skäl att ligga kvar', () => {
  it('svepet hittar skrivningarna (annars bevisar resten ingenting)', () => {
    expect(skrivningar.length).toBeGreaterThan(80)
    expect(skrivningar.some((s) => s.nycklar?.includes('interview_berattelser'))).toBe(true)
  })

  it('varje nyckel går att läsa ur koden eller står i DYNAMISKA', () => {
    const okanda = skrivningar.filter((s) => !s.nycklar).map((s) => `${s.fil}::${s.uttryck}`)
    expect(okanda, 'lägg anropsstället i DYNAMISKA med nycklarna det skriver').toEqual([])
  })

  it('varje nyckel rensas eller är undantagen', () => {
    const glomda = skrivningar.flatMap((s) => (s.nycklar ?? []).filter((n) => !tacks(n)).map((n) => `${n} (${s.fil})`))
    expect(glomda, 'lägg i USER_SCOPED_STORAGE_KEYS, eller i UNDANTAG med skäl').toEqual([])
  })

  it('inget undantag rensas ändå', () => {
    expect(Object.keys(UNDANTAG).filter((n) => USER_SCOPED_STORAGE_KEYS.includes(n))).toEqual([])
  })
})
