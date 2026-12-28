/**
 * Nyckeln för gästsvaren och kopian för e-postvägen. Egen modul utan
 * frågedata, så att App och Register inte drar in hela intresseguiden.
 *
 * Svaren bor i sessionStorage. En kopia i localStorage skrivs bara när
 * registreringen kräver att e-posten bekräftas: länken i mejlet öppnar ofta en
 * ny flik, och där är sessionStorage tomt. Kopian tas bort när svaren sparats
 * på kontot, vid utloggning, när gästen ändrar svaren, och efter ett dygn.
 */
export const GAST_NYCKEL = 'jobin-gast-yrkestest'
export const GAST_RUTT = '/prova-yrkestest'
/** Samma gräns som målet efter e-postbekräftelsen (lib/returnTo). */
export const KOPIA_MAX_ALDER_MS = 24 * 60 * 60_000

/** Kopiera flikens svar så att de finns kvar i en ny flik. */
export function sparaGastKopia(): void {
  try {
    const raw = sessionStorage.getItem(GAST_NYCKEL)
    if (!raw) return
    localStorage.setItem(GAST_NYCKEL, JSON.stringify({ ...JSON.parse(raw), tid: Date.now() }))
  } catch {
    // blockerad lagring — då gäller bara den här fliken
  }
}

/** Körs vid appstart: en kopia äldre än ett dygn ska inte ligga kvar. */
export function rensaGammalGastKopia(): void {
  try {
    const raw = localStorage.getItem(GAST_NYCKEL)
    if (!raw) return
    let tid: unknown
    try {
      tid = (JSON.parse(raw) as { tid?: unknown }).tid
    } catch {
      tid = undefined
    }
    if (typeof tid !== 'number' || Date.now() - tid > KOPIA_MAX_ALDER_MS) {
      localStorage.removeItem(GAST_NYCKEL)
    }
  } catch {
    // otillgänglig lagring
  }
}
