/**
 * Vart användaren var på väg innan inloggningen.  (spår K11, 2026-08-12)
 *
 * Bakgrund: en gäst som klickade en CTA på en guidesida — "Bygg ditt CV" —
 * fick B2B-säljsidan renderad medan adressfältet fortfarande sa `/#/cv`.
 * Ingen omdirigering, ingen förklaring, ingen väg tillbaka till det hon ville
 * göra. Det är den enda punkten mellan 180 publika sidor och ett konto.
 *
 * SÄKERHET: `returnTo` kommer från URL:en och är alltså användarstyrd. Utan
 * kontroll är det en öppen vidarebefordran — `?returnTo=https://ondsajt.se`
 * hade tagit någon från jobin.se till en fejkad inloggning, med vår domän i
 * historiken. Därför en tillåtlista på formen, inte en blocklista på det
 * farliga: bara en enkel intern sökväg släpps igenom.
 */

/** Sökvägar det aldrig är meningsfullt att skicka någon tillbaka till. */
const ALDRIG = new Set(['/login', '/register', '/'])

/**
 * Radbrytningar, tabbar och andra kontrolltecken kan användas för att bryta
 * ut ur sökvägen. Kontrolleras på teckenkod i stället för med regex — ett
 * regex över intervallet kräver bokstavliga kontrolltecken i källkoden, och
 * de är osynliga för den som granskar diffen.
 */
const harKontrolltecken = (s: string) =>
  [...s].some((c) => {
    const kod = c.charCodeAt(0)
    return kod < 0x20 || kod === 0x7f
  })

/**
 * Returnerar en säker intern sökväg, eller null.
 *
 * Godkänner: `/cv`, `/cv/steg-2`, `/job-search?q=lager`, `/cv#topp`
 * Nekar: absoluta URL:er, protokollrelativa (`//ond.se`), backslash-varianten
 * som vissa webbläsare normaliserar till `//` (`/\ond.se`), och allt som inte
 * börjar med ett ensamt `/`.
 */
export function safeReturnTo(raw: string | null | undefined): string | null {
  if (!raw) return null

  let path = raw
  // En kodad sökväg kan vara dubbelkodad på vägen genom hash-routern.
  // Avkoda tills den är stabil, annars kan `%252f%252fond.se` slinka förbi.
  for (let i = 0; i < 3; i++) {
    let avkodad: string
    try {
      avkodad = decodeURIComponent(path)
    } catch {
      return null // trasig procentkodning — lita inte på den
    }
    if (avkodad === path) break
    path = avkodad
  }

  if (harKontrolltecken(path)) return null

  if (!path.startsWith('/')) return null
  if (path.startsWith('//')) return null // protokollrelativ
  if (path.includes('\\')) return null // `/\ond.se` normaliseras till `//` i vissa webbläsare

  // `/../` kan ta sig ut ur appen i vissa routrar. Vi har inga relativa
  // sökvägar i routetabellen, så det finns inget legitimt fall.
  if (path.split(/[/?#]/).includes('..')) return null

  const utanQuery = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/'
  if (ALDRIG.has(utanQuery)) return null

  return path
}

/**
 * Bygger `/login?returnTo=…`. Utelämnar parametern när sökvägen inte är värd
 * att minnas, så att vi slipper `?returnTo=%2F` i adressfältet.
 */
export function medReturnTo(bas: string, path: string | null | undefined): string {
  const saker = safeReturnTo(path)
  return saker ? `${bas}?returnTo=${encodeURIComponent(saker)}` : bas
}

/* ------------------------------------------------------------------------ *
 * TT1: målet måste överleva resan till Google (och till bekräftelsemejlet).
 * `redirectTo` är fast (Supabases tillåtna adresser), så sökvägen sparas i
 * webbläsaren och hämtas EN gång efter inloggningen och samtyckessteget.
 * Allt går genom `safeReturnTo` både när det sparas och när det läses.
 * ------------------------------------------------------------------------ */

/** Google-vägen: samma flik hela vägen, därför sessionStorage. */
export const OAUTH_MAL_KEY = 'jobin_mal_efter_google'
/** E-postbekräftelse: mejllänken öppnar ofta en ny flik, därför localStorage. */
export const BEKRAFTELSE_MAL_KEY = 'jobin_mal_efter_bekraftelse'

const OAUTH_MAX_ALDER_MS = 30 * 60_000
const BEKRAFTELSE_MAX_ALDER_MS = 24 * 60 * 60_000

interface SparatMal {
  mal: string
  tid: number
  anvandare?: string
}

function spara(lager: () => Storage, nyckel: string, mal: string | null | undefined, anvandare?: string) {
  const saker = safeReturnTo(mal)
  try {
    if (!saker) lager().removeItem(nyckel)
    else lager().setItem(nyckel, JSON.stringify({ mal: saker, tid: Date.now(), anvandare } satisfies SparatMal))
  } catch {
    // blockerad lagring — då hamnar hon på startsidan, som förut
  }
}

function taUt(lager: () => Storage, nyckel: string, maxAlder: number, anvandare: string): string | null {
  try {
    const raw = lager().getItem(nyckel)
    if (!raw) return null
    lager().removeItem(nyckel)
    const post = JSON.parse(raw) as Partial<SparatMal>
    if (typeof post.tid !== 'number' || Date.now() - post.tid > maxAlder) return null
    if (post.anvandare && post.anvandare !== anvandare) return null
    return safeReturnTo(post.mal)
  } catch {
    return null
  }
}

export function sparaOAuthMal(mal: string | null | undefined): void {
  spara(() => sessionStorage, OAUTH_MAL_KEY, mal)
}

export function sparaBekraftelseMal(mal: string | null | undefined, anvandare?: string): void {
  spara(() => localStorage, BEKRAFTELSE_MAL_KEY, mal, anvandare)
}

/** Lösenordsinloggning har sitt mål i URL:en — ett kvarglömt Google-mål ska inte vinna. */
export function rensaOAuthMal(): void {
  spara(() => sessionStorage, OAUTH_MAL_KEY, null)
}

/** Vid utloggning: inget mål får följa med till nästa person. */
export function rensaSparadeMal(): void {
  rensaOAuthMal()
  spara(() => localStorage, BEKRAFTELSE_MAL_KEY, null)
}

/** Hämtar och raderar det sparade målet för den inloggade. */
export function taSparatMal(anvandare: string): string | null {
  const google = taUt(() => sessionStorage, OAUTH_MAL_KEY, OAUTH_MAX_ALDER_MS, anvandare)
  const mejl = taUt(() => localStorage, BEKRAFTELSE_MAL_KEY, BEKRAFTELSE_MAX_ALDER_MS, anvandare)
  return google ?? mejl
}
