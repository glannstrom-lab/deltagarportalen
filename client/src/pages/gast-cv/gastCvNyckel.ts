/**
 * Nyckeln för gäst-CV:t och kopian för e-postvägen (G14). Egen modul utan
 * tunga beroenden, så att App och Register inte drar in mallar eller formulär.
 *
 * Samma mönster som yrkestestet (interest-guide/gast/gastNyckel): utkastet bor
 * i sessionStorage. En kopia i localStorage skrivs bara när registreringen
 * kräver bekräftad e-post — länken i mejlet öppnar ofta en ny flik. Kopian tas
 * bort när CV:t sparats, när gästen ändrar det, vid utloggning och efter ett
 * dygn. Egen nyckel: yrkestestet och CV:t kan vänta samtidigt utan att krocka.
 */
export const GAST_CV_NYCKEL = 'jobin-gast-cv'
export const GAST_CV_RUTT = '/prova-cv'
/** Samma gräns som målet efter e-postbekräftelsen (lib/returnTo). */
export const CV_KOPIA_MAX_ALDER_MS = 24 * 60 * 60_000

/** Kopiera flikens utkast så att det finns kvar i en ny flik. */
export function sparaGastCvKopia(): void {
  try {
    const raw = sessionStorage.getItem(GAST_CV_NYCKEL)
    if (!raw) return
    localStorage.setItem(GAST_CV_NYCKEL, JSON.stringify({ ...JSON.parse(raw), tid: Date.now() }))
  } catch {
    // blockerad lagring — då gäller bara den här fliken
  }
}

/** Körs vid appstart: en kopia äldre än ett dygn ska inte ligga kvar. */
export function rensaGammalGastCvKopia(): void {
  try {
    const raw = localStorage.getItem(GAST_CV_NYCKEL)
    if (!raw) return
    let tid: unknown
    try {
      tid = (JSON.parse(raw) as { tid?: unknown }).tid
    } catch {
      tid = undefined
    }
    if (typeof tid !== 'number' || Date.now() - tid > CV_KOPIA_MAX_ALDER_MS) {
      localStorage.removeItem(GAST_CV_NYCKEL)
    }
  } catch {
    // otillgänglig lagring
  }
}
