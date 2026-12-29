/**
 * presentationsutkast — AIX20: ett kort utkast till presentationstexten i
 * ForeslaDialog, byggt med fasta regler (ingen AI) av de ikryssade fälten.
 *
 * Texten sparas i employer_share_proposals.presentation_text. Den läses av
 * deltagaren före svaret och av företaget efter ett ja (vyn
 * employer_proposals) — och vyn filtrerar INTE texten efter show_*. Ett
 * uttag ur ett okryssat fält här vore alltså en läcka. Därför läses varje
 * del av underlaget bara bakom sin egen flagga. Grind: presentationsutkast.test.ts.
 */

import { cvPoster, type CvPost } from '@/components/foretag/cvPoster'
import { DELNINGSFALT, type DelningsFalt } from '@/services/delningsforslagApi'

/** Rådata i samma form som databasen; undefined = inte hämtad. */
export interface Presentationsunderlag {
  show_contact?: { location: string | null }
  show_summary?: { summary: string | null }
  show_skills?: { skills: ReadonlyArray<{ name: string | null }> }
  show_experience?: { experience: unknown }
  show_education?: { education: unknown }
}

export type FaltNyckel = keyof DelningsFalt

export interface Presentationsutkast {
  text: string
  /** Fälten som faktiskt bidrog med text. */
  anvanda: FaltNyckel[]
  /** Ikryssade och hämtade fält som inte gav något att skriva. */
  tomma: FaltNyckel[]
}

const MAX_CITAT = 300
const MAX_ERFARENHETER = 3
const MAX_UTBILDNINGAR = 2
const MAX_KOMPETENSER = 6

function rensad(v: string | null | undefined): string {
  return (v ?? '').replace(/\s+/g, ' ').trim()
}

/** Kortar vid en meningsgräns, annars vid ett mellanslag. */
function kortaCitat(text: string): string {
  if (text.length <= MAX_CITAT) return text
  const del = text.slice(0, MAX_CITAT)
  const mening = Math.max(del.lastIndexOf('. '), del.lastIndexOf('! '), del.lastIndexOf('? '))
  if (mening > 80) return del.slice(0, mening + 1)
  return `${del.slice(0, del.lastIndexOf(' ')).trim()} …`
}

/** Rubrik, ställe och period — aldrig beskrivningen (fritext, kan bära vad som helst). */
function posterText(varde: unknown, forbindelse: string, max: number): string {
  return (cvPoster(varde) ?? [])
    .filter((p: CvPost) => p.rubrik)
    .slice(0, max)
    .map((p) => `${p.rubrik}${p.under ? ` ${forbindelse} ${p.under}` : ''}${p.period ? ` (${p.period})` : ''}`)
    .join('; ')
}

function raden(falt: FaltNyckel, u: Presentationsunderlag): string {
  switch (falt) {
    case 'show_contact': {
      // E-post och telefon skrivs aldrig i löptext: företaget får dem i egna fält.
      const ort = rensad(u.show_contact?.location)
      return ort ? `Bor i ${ort}.` : ''
    }
    case 'show_summary': {
      const egen = rensad(u.show_summary?.summary)
      return egen ? `Egna ord ur CV:t: ”${kortaCitat(egen)}”` : ''
    }
    case 'show_skills': {
      const namn = (u.show_skills?.skills ?? []).map((s) => rensad(s.name)).filter(Boolean).slice(0, MAX_KOMPETENSER)
      return namn.length ? `Kompetenser: ${namn.join(', ')}.` : ''
    }
    case 'show_experience': {
      const poster = posterText(u.show_experience?.experience, 'på', MAX_ERFARENHETER)
      return poster ? `Arbetslivserfarenhet: ${poster}.` : ''
    }
    case 'show_education': {
      const poster = posterText(u.show_education?.education, 'vid', MAX_UTBILDNINGAR)
      return poster ? `Utbildning: ${poster}.` : ''
    }
  }
}

export function byggPresentationsutkast(underlag: Presentationsunderlag, falt: DelningsFalt): Presentationsutkast {
  const rader: string[] = []
  const anvanda: FaltNyckel[] = []
  const tomma: FaltNyckel[] = []
  for (const nyckel of DELNINGSFALT) {
    if (!falt[nyckel] || underlag[nyckel] === undefined) continue
    const rad = raden(nyckel, underlag)
    if (rad) {
      rader.push(rad)
      anvanda.push(nyckel)
    } else {
      tomma.push(nyckel)
    }
  }
  return { text: rader.join('\n'), anvanda, tomma }
}
