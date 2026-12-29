/**
 * Gäst-CV:t (G14): formen, lagringen och omvandlingen till CV-byggarens CVData.
 *
 * Allt som läses ur lagringen filtreras fält för fält, så att en gammal eller
 * ändrad post aldrig kan bära med sig okända fält till kontot. Ingenting
 * härifrån skickas till någon server före registreringen.
 */
import type { CVData } from '@/services/supabaseApi'
import type { Education, Language, Skill, WorkExperience } from '@/types/cv'
import { sanitizeForTemplate } from '@/components/cv/templates/helpers'
import { CV_KOPIA_MAX_ALDER_MS, GAST_CV_NYCKEL } from './gastCvNyckel'

export { GAST_CV_NYCKEL, GAST_CV_RUTT } from './gastCvNyckel'

/** Enspaltig mall: den klarar webbläsarens utskrift utan sidopanel. */
export const GAST_MALL = 'minimal'
export const ANTAL_STEG = 4
export const SPRAKNIVAER: Language['level'][] = ['Grundläggande', 'God', 'Flytande', 'Modersmål']

export interface GastCvFalt {
  firstName: string
  lastName: string
  email: string
  phone: string
  location: string
  title: string
  summary: string
  workExperience: WorkExperience[]
  education: Education[]
  skills: Skill[]
  languages: Language[]
}

export interface GastCvLage {
  cv: GastCvFalt
  /** 0..ANTAL_STEG-1 */
  steg: number
  /** Sant när gästen står på den färdiga sidan. */
  klar: boolean
}

export function tomtCv(): GastCvFalt {
  return {
    firstName: '', lastName: '', email: '', phone: '', location: '', title: '', summary: '',
    workExperience: [], education: [], skills: [], languages: [],
  }
}

export const nyttJobb = (): WorkExperience => ({
  id: crypto.randomUUID(), title: '', company: '', startDate: '', endDate: '', current: false, description: '',
})
export const nyUtbildning = (): Education => ({
  id: crypto.randomUUID(), degree: '', school: '', startDate: '', endDate: '',
})
/** Samma form och startnivå som CV-byggarens SkillsEditor. */
export const nyKompetens = (name: string): Skill => ({
  id: crypto.randomUUID(), name, level: 3, category: 'other',
})
export const nyttSprak = (): Language => ({ id: crypto.randomUUID(), language: '', level: 'God' })

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const lista = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []
const id = (v: unknown): string => text(v) || crypto.randomUUID()

function tolkaCv(raw: unknown): GastCvFalt {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    firstName: text(p.firstName), lastName: text(p.lastName), email: text(p.email),
    phone: text(p.phone), location: text(p.location), title: text(p.title), summary: text(p.summary),
    workExperience: lista(p.workExperience).map((e) => ({
      id: id(e.id), title: text(e.title), company: text(e.company), startDate: text(e.startDate),
      endDate: text(e.endDate), current: e.current === true, description: text(e.description),
    })),
    education: lista(p.education).map((e) => ({
      id: id(e.id), degree: text(e.degree), school: text(e.school),
      startDate: text(e.startDate), endDate: text(e.endDate),
    })),
    skills: lista(p.skills)
      .filter((s) => text(s.name).trim())
      .map((s) => ({ ...nyKompetens(text(s.name)), id: id(s.id) })),
    languages: lista(p.languages).map((l) => ({
      id: id(l.id),
      language: text(l.language),
      level: SPRAKNIVAER.includes(l.level as Language['level']) ? (l.level as Language['level']) : 'God',
    })),
  }
}

/** Har gästen skrivit något som är värt att spara? */
export function harSkrivit(cv: GastCvFalt): boolean {
  const rensat = sanitizeForTemplate(cv)
  return (
    [cv.firstName, cv.lastName, cv.email, cv.phone, cv.location, cv.title, cv.summary].some((v) => v.trim()) ||
    [rensat.workExperience, rensat.education, rensat.skills, rensat.languages].some((l) => l.length > 0)
  )
}

/**
 * Finns det redan något i kontots CV? Försiktigt räknat: ett enda ifyllt fält
 * räcker för att vi inte ska skriva över raden.
 */
export function kontotHarInnehall(cv: CVData | null): boolean {
  if (!cv) return false
  const falt = [cv.firstName, cv.lastName, cv.title, cv.email, cv.phone, cv.location, cv.summary, cv.profileImage]
  const listor = [cv.workExperience, cv.education, cv.skills, cv.languages, cv.certificates, cv.links, cv.references]
  return falt.some((v) => !!v?.trim()) || listor.some((l) => !!l?.length)
}

/** CVData som sparas och förhandsvisas: tomma rader tas bort. */
export function byggCvData(cv: GastCvFalt): CVData {
  const rensat = sanitizeForTemplate(cv)
  return {
    ...cv,
    workExperience: rensat.workExperience,
    education: rensat.education,
    skills: rensat.skills,
    languages: rensat.languages,
    template: GAST_MALL,
  }
}

/**
 * Ser texten ut att innehålla ett personnummer? Kräver streck/plus eller
 * sekel (19/20) och en möjlig månad och dag, så att telefonnummer inte larmar.
 */
export function liknarPersonnummer(v: string): boolean {
  const datum = String.raw`(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]|6[1-9]|[78]\d|9[01])`
  return new RegExp(
    String.raw`(?<!\d)(?:(?:19|20)\d{2}${datum}[-+ ]?\d{4}|\d{2}${datum}[-+]\d{4})(?!\d)`,
  ).test(v)
}

export function harPersonnummer(cv: GastCvFalt): boolean {
  return [
    cv.firstName, cv.lastName, cv.location, cv.title, cv.summary,
    ...cv.workExperience.flatMap((e) => [e.title, e.company, e.description ?? '']),
    ...cv.education.flatMap((e) => [e.degree, e.school]),
    ...cv.skills.map((s) => s.name),
  ].some(liknarPersonnummer)
}

function tolka(raw: string | null): (GastCvLage & { tid?: number }) | null {
  if (!raw) return null
  try {
    const post = JSON.parse(raw) as { cv?: unknown; steg?: unknown; klar?: unknown; tid?: number }
    const cv = tolkaCv(post.cv)
    const steg = Math.min(Math.max(Math.trunc(Number(post.steg)) || 0, 0), ANTAL_STEG - 1)
    return { cv, steg, klar: post.klar === true && harSkrivit(cv), tid: post.tid }
  } catch {
    return null
  }
}

/** Läget i den här fliken. */
export function lasGastCv(): GastCvLage | null {
  try {
    return tolka(sessionStorage.getItem(GAST_CV_NYCKEL))
  } catch {
    return null
  }
}

export function skrivGastCv(lage: GastCvLage): void {
  try {
    sessionStorage.setItem(GAST_CV_NYCKEL, JSON.stringify(lage))
    // Ändrat innehåll gör en tidigare kopia fel.
    localStorage.removeItem(GAST_CV_NYCKEL)
  } catch {
    // blockerad lagring — formuläret fungerar, men överlever inte en omladdning
  }
}

export interface GastCvAttSpara {
  cv: GastCvFalt
  /** 'kopia' = utkastet kommer från en annan flik, så vi frågar innan vi sparar. */
  kalla: 'fliken' | 'kopia'
}

/** Ett utkast som väntar på att sparas på ett konto. */
export function gastCvAttSpara(): GastCvAttSpara | null {
  const fliken = lasGastCv()
  if (fliken && harSkrivit(fliken.cv)) return { cv: fliken.cv, kalla: 'fliken' }
  try {
    const kopia = tolka(localStorage.getItem(GAST_CV_NYCKEL))
    if (!kopia || !harSkrivit(kopia.cv)) return null
    if (typeof kopia.tid !== 'number' || Date.now() - kopia.tid > CV_KOPIA_MAX_ALDER_MS) {
      localStorage.removeItem(GAST_CV_NYCKEL)
      return null
    }
    return { cv: kopia.cv, kalla: 'kopia' }
  } catch {
    return null
  }
}

export function rensaGastCv(): void {
  for (const lager of [() => sessionStorage, () => localStorage]) {
    try {
      lager().removeItem(GAST_CV_NYCKEL)
    } catch {
      // otillgänglig lagring
    }
  }
}
