/**
 * AIX15 — överlämningsblad per deltagare, utan AI.
 *
 * Vem kan ta ut det: den konsulent som har en AKTIV relation till deltagaren
 * (före överlämningen avsändaren, efter den mottagaren). Chefen kan det inte:
 * RLS ger chef/admin planer och pass, men varken möten, mål, journal eller
 * placeringar — ett chefsblad hade visat tomt för sådant som finns.
 *
 * Med: aktiv plan och veckomål, senaste kontakt, nästa möte, öppna punkter,
 * mål och löpande placering. Varje rad bär källa och datum.
 * Aldrig med: hälsa, dagbok, CONCERN-anteckningar, journaltext, planens
 * fritext, försörjningshinder, frånvaroorsaker, punkter om sjukfrånvaro.
 * Frågorna nedan hämtar därför bara de kolumner bladet visar.
 *
 * Tre lägen per avsnitt: rader / "Inget registrerat" / kunde inte läsas.
 */
import { supabase } from '@/lib/supabase'
import { formatLocalDate } from './aktivitetSchema'
import { attGoraForPass, attGoraFonster, type AttGoraPass, type AttGoraTyp } from '@/pages/consultant/oversiktRegler'

/**
 * consultant_placements har bara "egna rader" i RLS (mätt 2026-12-28): en
 * företrädares placeringar syns inte för mottagaren. Sätts till true när
 * PENDING_20261228_placeringar_lasratt.sql har körts.
 */
export const PLACERINGAR_FORETRADARE_LASBARA = false

export const INGET = 'Inget registrerat'
export const KUNDE_INTE_LASAS = 'Kunde inte läsas. Försök igen.'

export interface BladRad {
  text: string
  kalla: string
  /** YYYY-MM-DD, lokal tid. */
  datum: string | null
}

export type AvsnittNyckel = 'plan' | 'kontakt' | 'mote' | 'oppet' | 'mal' | 'placering'

export interface BladAvsnitt {
  nyckel: AvsnittNyckel
  rubrik: string
  status: 'ok' | 'fel'
  rader: BladRad[]
  /** Förbehåll som gäller även när raderna är tomma. */
  not?: string
}

export interface Blad {
  deltagare: string
  framtaget: string
  avsnitt: BladAvsnitt[]
}

export interface PlanKalla { status: string; start_date: string | null; end_date: string | null; weekly_hours_target: number | null; jobsearch_hours_per_week: number | null; template_name: string | null; updated_at: string | null }
export interface MoteKalla { scheduled_at: string; status: string; meeting_type: string }
export interface KontaktKalla { contact_form: string | null; occurred_at: string | null; created_at: string; category: string | null }
export interface MalKalla { title: string | null; status: string | null; deadline: string | null; updated_at: string | null }
export interface PraktikKalla { company_name: string; occupation: string | null; status: string; start_date: string | null; end_date: string | null; updated_at: string | null }
export interface AnstallningKalla { employer_name: string; job_title: string | null; start_date: string | null; end_date: string | null; created_at: string | null }

/** `null` = källan kunde inte läsas. */
export interface BladKallor {
  planer: PlanKalla[] | null
  pass: AttGoraPass[] | null
  moten: MoteKalla[] | null
  kontakter: KontaktKalla[] | null
  mal: MalKalla[] | null
  praktik: PraktikKalla[] | null
  anstallningar: AnstallningKalla[] | null
}

const MOTESTYP: Record<string, string> = { physical: 'Fysiskt möte', video: 'Videomöte', phone: 'Telefonmöte' }
const KONTAKTFORM: Record<string, string> = { telefon: 'Telefon', besok: 'Besök', video: 'Video', meddelande: 'Meddelande', annat: 'Annan kontakt' }
const MALSTATUS: Record<string, string> = { NOT_STARTED: 'inte påbörjat', IN_PROGRESS: 'pågår', BLOCKED: 'står still' }

/** Utan sjuk_utan_intyg och lakarintyg_dag8: de är hälsouppgifter. */
const OPPEN_PUNKT: Partial<Record<AttGoraTyp, string>> = {
  forklaring: 'Frånvaroförklaring väntar på ställningstagande',
  franvaro_utan_anteckning: 'Frånvaro saknar anteckning',
  anmald_franvaro: 'Anmäld frånvaro att bedöma',
  kvittera: 'Redovisning att kvittera',
  omarkerat: 'Pass att markera',
}

const dag = (iso: string | null | undefined): string | null => {
  if (!iso) return null
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : formatLocalDate(new Date(iso))
}

function avsnitt(nyckel: AvsnittNyckel, rubrik: string, rader: BladRad[] | null, not?: string): BladAvsnitt {
  return { nyckel, rubrik, status: rader === null ? 'fel' : 'ok', rader: rader ?? [], not }
}

function planRader(planer: PlanKalla[]): BladRad[] {
  return planer.filter((p) => p.status === 'active').map((p) => {
    const delar = [p.template_name || 'Aktiv plan']
    delar.push(p.weekly_hours_target != null ? `veckomål ${p.weekly_hours_target} timmar` : 'veckomål saknas')
    if (p.jobsearch_hours_per_week != null) delar.push(`varav eget jobbsökande ${p.jobsearch_hours_per_week} timmar`)
    delar.push(p.end_date ? `gäller till ${p.end_date}` : 'tills vidare')
    return { text: delar.join(', '), kalla: 'Aktivitetsplanen, ändrad', datum: dag(p.updated_at) ?? p.start_date }
  })
}

function kontaktRader(moten: MoteKalla[], kontakter: KontaktKalla[], nu: Date): BladRad[] {
  const alla = [
    ...moten
      .filter((m) => m.status === 'completed' && new Date(m.scheduled_at) <= nu)
      .map((m) => ({ tid: m.scheduled_at, text: MOTESTYP[m.meeting_type] ?? 'Möte', kalla: 'Genomfört möte' })),
    ...kontakter
      .filter((k) => k.contact_form && k.category !== 'CONCERN')
      .map((k) => ({ tid: k.occurred_at ?? k.created_at, text: KONTAKTFORM[k.contact_form!] ?? 'Kontakt', kalla: 'Journalens kontaktuppgift' })),
  ].sort((a, b) => new Date(b.tid).getTime() - new Date(a.tid).getTime())
  return alla.slice(0, 1).map((r) => ({ text: r.text, kalla: r.kalla, datum: dag(r.tid) }))
}

function nastaMoteRader(moten: MoteKalla[], nu: Date): BladRad[] {
  return moten
    .filter((m) => m.status === 'scheduled' && new Date(m.scheduled_at) > nu)
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
    .slice(0, 1)
    .map((m) => ({
      text: `${MOTESTYP[m.meeting_type] ?? 'Möte'} kl. ${new Date(m.scheduled_at).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}`,
      kalla: 'Bokat möte',
      datum: dag(m.scheduled_at),
    }))
}

function oppnaRader(pass: AttGoraPass[], moten: MoteKalla[], nu: Date): BladRad[] {
  const idag = formatLocalDate(nu)
  const ur: BladRad[] = []
  for (const p of pass) {
    const typ = attGoraForPass(p, idag)?.typ
    const text = typ && OPPEN_PUNKT[typ]
    if (text) ur.push({ text, kalla: 'Närvaron, passets datum', datum: p.date })
  }
  for (const m of moten) {
    if (m.status === 'proposed') ur.push({ text: 'Mötesförslag väntar på svar', kalla: 'Deltagarens förslag', datum: dag(m.scheduled_at) })
    if (m.status === 'scheduled' && new Date(m.scheduled_at) <= nu) ur.push({ text: 'Möte att bekräfta som hållet eller inte', kalla: 'Bokat möte', datum: dag(m.scheduled_at) })
  }
  return ur.sort((a, b) => (a.datum ?? '').localeCompare(b.datum ?? ''))
}

function malRader(mal: MalKalla[]): BladRad[] {
  return mal.filter((m) => m.status !== 'COMPLETED').map((m) => {
    const delar = [m.title?.trim() || 'Mål utan rubrik', MALSTATUS[m.status ?? ''] ?? 'status saknas']
    if (m.deadline) delar.push(`klart senast ${dag(m.deadline)}`)
    return { text: delar.join(', '), kalla: 'Mål, ändrat', datum: dag(m.updated_at) }
  })
}

function placeringRader(praktik: PraktikKalla[], anstallningar: AnstallningKalla[], idag: string): BladRad[] {
  return [
    ...praktik.filter((p) => p.status === 'pagaende' || p.status === 'planerad').map((p) => ({
      text: [p.company_name, p.occupation, p.status === 'planerad' ? 'planerad' : 'pågår', p.end_date ? `till ${p.end_date}` : null].filter(Boolean).join(', '),
      kalla: p.start_date ? 'Praktikplats, start' : 'Praktikplats, ändrad',
      datum: p.start_date ?? dag(p.updated_at),
    })),
    ...anstallningar.filter((p) => !p.end_date || p.end_date >= idag).map((p) => ({
      text: [p.employer_name, p.job_title].filter(Boolean).join(', '),
      kalla: p.start_date ? 'Anställning, start' : 'Anställning, registrerad',
      datum: p.start_date ?? dag(p.created_at),
    })),
  ]
}

export function byggBlad(deltagare: string, k: BladKallor, nu: Date = new Date()): Blad {
  const idag = formatLocalDate(nu)
  return {
    deltagare,
    framtaget: idag,
    avsnitt: [
      avsnitt('plan', 'Aktiv plan och veckomål', k.planer && planRader(k.planer)),
      avsnitt('kontakt', 'Senaste kontakt', k.moten && k.kontakter && kontaktRader(k.moten, k.kontakter, nu)),
      avsnitt('mote', 'Nästa möte', k.moten && nastaMoteRader(k.moten, nu)),
      avsnitt('oppet', 'Öppet att göra', k.pass && k.moten && oppnaRader(k.pass, k.moten, nu),
        'Pass 14 dagar bakåt och 7 framåt. Sjukfrånvaro och intyg tas inte med. Löften som bara står i journaltexten syns inte här.'),
      avsnitt('mal', 'Mål', k.mal && malRader(k.mal)),
      avsnitt('placering', 'Löpande placering', k.praktik && k.anstallningar && placeringRader(k.praktik, k.anstallningar, idag),
        PLACERINGAR_FORETRADARE_LASBARA ? undefined : 'Anställningar som en tidigare konsulent har registrerat går inte att läsa och finns inte med.'),
    ],
  }
}

/** Ett läsfel stannar i sitt avsnitt: `null`, aldrig en tom lista. */
async function las<T>(fraga: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[] | null> {
  try {
    const { data, error } = await fraga
    if (error) {
      console.error('[overlamningsblad]', error)
      return null
    }
    return (data ?? []) as T[]
  } catch (e) {
    console.error('[overlamningsblad]', e)
    return null
  }
}

export async function hamtaBlad(participantId: string, consultantId: string, deltagare: string, nu: Date = new Date()): Promise<Blad> {
  const { fran, till } = attGoraFonster(nu)
  const anstallningsFraga = supabase
    .from('consultant_placements')
    .select('employer_name, job_title, start_date, end_date, created_at')
    .eq('participant_id', participantId)
  const [planer, pass, moten, kontakter, mal, praktik, anstallningar] = await Promise.all([
    las<PlanKalla>(supabase.from('activity_plans')
      .select('status, start_date, end_date, weekly_hours_target, jobsearch_hours_per_week, template_name, updated_at')
      .eq('participant_id', participantId)),
    las<AttGoraPass>(supabase.from('activity_sessions')
      .select('id, participant_id, date, start_time, end_time, title, activity_type, attendance, attendance_note, sick_certificate_received, marked_at, self_checkin_at, absence_reported_at, participant_explanation, participant_explanation_at')
      .eq('participant_id', participantId)
      .gte('date', fran)
      .lte('date', till)),
    las<MoteKalla>(supabase.from('consultant_meetings')
      .select('scheduled_at, status, meeting_type')
      .eq('participant_id', participantId)),
    // Aldrig `content`: journaltexten hör inte hemma på bladet.
    las<KontaktKalla>(supabase.from('consultant_journal')
      .select('contact_form, occurred_at, created_at, category')
      .eq('participant_id', participantId)
      .not('contact_form', 'is', null)),
    las<MalKalla>(supabase.from('consultant_goals')
      .select('title, status, deadline, updated_at')
      .eq('participant_id', participantId)),
    las<PraktikKalla>(supabase.from('consultant_work_placements')
      .select('company_name, occupation, status, start_date, end_date, updated_at')
      .eq('participant_id', participantId)),
    las<AnstallningKalla>(PLACERINGAR_FORETRADARE_LASBARA ? anstallningsFraga : anstallningsFraga.eq('consultant_id', consultantId)),
  ])
  return byggBlad(deltagare, { planer, pass, moten, kontakter, mal, praktik, anstallningar }, nu)
}
