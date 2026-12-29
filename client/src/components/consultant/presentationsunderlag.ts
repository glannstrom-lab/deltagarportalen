/**
 * Hämtar underlaget till presentationsutkastet (AIX20) — BARA de ikryssade
 * fälten, med samma källor som vyn employer_proposals.
 *
 * RLS: konsulenten läser profiles (egna deltagare) och cvs (aktiv relation).
 * profile_skills har bara en policy för ägaren (mätt 2026-12-29), så listan
 * kommer tom hit tills PENDING_20261229_konsulent_laser_kompetenser.sql körts.
 * En tom lista betyder därför inte att deltagaren saknar kompetenser.
 */

import { supabase } from '@/lib/supabase'
import type { DelningsFalt } from '@/services/delningsforslagApi'
import type { Presentationsunderlag } from './presentationsutkast'

export async function hamtaPresentationsunderlag(participantId: string, falt: DelningsFalt): Promise<Presentationsunderlag> {
  const underlag: Presentationsunderlag = {}

  if (falt.show_contact) {
    const { data, error } = await supabase.from('profiles').select('location').eq('id', participantId).maybeSingle()
    if (error) throw error
    underlag.show_contact = { location: (data as { location: string | null } | null)?.location ?? null }
  }

  const cvKolumner = [
    falt.show_summary && 'summary',
    falt.show_experience && 'work_experience',
    falt.show_education && 'education',
  ].filter(Boolean)
  if (cvKolumner.length > 0) {
    const { data, error } = await supabase
      .from('cvs')
      .select(cvKolumner.join(', '))
      .eq('user_id', participantId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error) throw error
    const cv = data as unknown as { summary?: string | null; work_experience?: unknown; education?: unknown } | null
    if (falt.show_summary) underlag.show_summary = { summary: cv?.summary ?? null }
    if (falt.show_experience) underlag.show_experience = { experience: cv?.work_experience ?? null }
    if (falt.show_education) underlag.show_education = { education: cv?.education ?? null }
  }

  if (falt.show_skills) {
    const { data, error } = await supabase.from('profile_skills').select('name').eq('user_id', participantId).order('name')
    if (error) throw error
    underlag.show_skills = { skills: (data ?? []) as Array<{ name: string | null }> }
  }

  return underlag
}
