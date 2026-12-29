/** Fältens namn i konsulentvyn (svenska med flit). */
import type { DelningsFalt } from '@/services/delningsforslagApi'

export const DELNINGSFALT_ETIKETT: Record<keyof DelningsFalt, { rubrik: string; beskrivning: string }> = {
  show_contact: { rubrik: 'Kontaktuppgifter', beskrivning: 'E-post, telefon och ort.' },
  show_summary: { rubrik: 'Egen sammanfattning ur CV', beskrivning: 'Deltagarens egen text — aldrig en AI-sammanfattning.' },
  show_skills: { rubrik: 'Kompetenser', beskrivning: 'Kompetenslistan från profilen.' },
  show_experience: { rubrik: 'Arbetslivserfarenhet', beskrivning: 'Arbetslivserfarenheten ur CV:t.' },
  show_education: { rubrik: 'Utbildning', beskrivning: 'Utbildningarna ur CV:t.' },
}
