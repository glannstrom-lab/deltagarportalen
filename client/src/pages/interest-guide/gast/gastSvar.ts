/**
 * Gästläget i yrkestestet (TT3/G14): vilka frågor som ställs utan konto och
 * var svaren ligger.
 *
 * Frågorna om förutsättningar (ICF) är hälsouppgifter enligt art. 9. En gäst
 * har inget samtycke, så de ställs aldrig här. Allt som läses ur lagringen
 * filtreras mot samma lista, så att en ändrad eller gammal post inte kan bära
 * med sig ett sådant svar till kontot.
 *
 * Svaren ligger i sessionStorage (fliken), se gastNyckel.ts om kopian för
 * e-postvägen. Ingenting härifrån skickas till någon server.
 */
import { allQuestions, ICF_FRAGE_IDN } from '@/services/interestGuideData'

import { GAST_NYCKEL, KOPIA_MAX_ALDER_MS } from './gastNyckel'

export { GAST_NYCKEL, GAST_RUTT } from './gastNyckel'

export const GAST_FRAGOR = allQuestions.filter((q) => !ICF_FRAGE_IDN.includes(q.id))

export interface GastLage {
  answers: Record<string, number>
  /** Vilken fråga gästen står på (index i GAST_FRAGOR). */
  index: number
  /** Sant när alla frågor är besvarade och resultatet har visats. */
  klar: boolean
}

export function allaBesvarade(answers: Record<string, number>): boolean {
  return GAST_FRAGOR.every((q) => answers[q.id] !== undefined)
}

function tolka(raw: string | null): (GastLage & { tid?: number }) | null {
  if (!raw) return null
  try {
    const post = JSON.parse(raw) as Partial<GastLage> & { tid?: number }
    const answers: Record<string, number> = {}
    for (const q of GAST_FRAGOR) {
      const v = post.answers?.[q.id]
      if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5) answers[q.id] = v
    }
    if (Object.keys(answers).length === 0) return null
    const index = Math.min(Math.max(Math.trunc(post.index ?? 0) || 0, 0), GAST_FRAGOR.length - 1)
    return { answers, index, klar: post.klar === true && allaBesvarade(answers), tid: post.tid }
  } catch {
    return null
  }
}

/** Läget i den här fliken. */
export function lasGastLage(): GastLage | null {
  try {
    return tolka(sessionStorage.getItem(GAST_NYCKEL))
  } catch {
    return null
  }
}

export function skrivGastLage(lage: GastLage): void {
  try {
    sessionStorage.setItem(GAST_NYCKEL, JSON.stringify(lage))
    // Ändrade svar gör en tidigare kopia fel.
    localStorage.removeItem(GAST_NYCKEL)
  } catch {
    // blockerad lagring — testet går att göra, men överlever inte en omladdning
  }
}

export interface GastAttSpara {
  answers: Record<string, number>
  /** 'kopia' = svaren kommer från en annan flik, så vi frågar innan vi sparar. */
  kalla: 'fliken' | 'kopia'
}

/** Färdiga svar som väntar på att sparas på ett konto. */
export function gastAttSpara(): GastAttSpara | null {
  const fliken = lasGastLage()
  if (fliken && allaBesvarade(fliken.answers)) return { answers: fliken.answers, kalla: 'fliken' }
  try {
    const kopia = tolka(localStorage.getItem(GAST_NYCKEL))
    if (!kopia || !allaBesvarade(kopia.answers)) return null
    if (typeof kopia.tid !== 'number' || Date.now() - kopia.tid > KOPIA_MAX_ALDER_MS) {
      localStorage.removeItem(GAST_NYCKEL)
      return null
    }
    return { answers: kopia.answers, kalla: 'kopia' }
  } catch {
    return null
  }
}

export function rensaGast(): void {
  for (const lager of [() => sessionStorage, () => localStorage]) {
    try {
      lager().removeItem(GAST_NYCKEL)
    } catch {
      // otillgänglig lagring
    }
  }
}
