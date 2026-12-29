/**
 * UnderlagDialog — F10 (2026-09-13): konsulenten lämnar avvikelseunderlaget
 * till biståndshandläggaren och det blir spårbart: när, av vem, till vem, för
 * vilken period och med vilken närvarosammanfattning. Raden hamnar i
 * `activity_plan_handovers` (migration 20260913020000).
 *
 * Sammanfattningen räknas ur passen i vald period och visas innan konsulenten
 * markerar — det som lämnas är det som syns. Beslutet om nedsättning fattas av
 * socialnämnden, aldrig här; dialogen säger det rakt ut.
 *
 * Samma dialog används för att ångra (läge 'angra'): ett skäl krävs, och
 * databasens vakt släpper bara igenom samma dag som underlaget lämnades.
 *
 * RK8 (rollspelet 2026-09-27): markeringen skapade ingen handling — bara en
 * rad. Efter att underlaget lämnats stannar dialogen kvar med knappen
 * "Ladda ner underlaget (PDF)" (underlagspaketPdf.ts). `onSparat` anropas när
 * dialogen stängs, så föräldern får raden oavsett hur den stängs.
 *
 * AIX12: samma vy erbjuder månadsunderlaget med en faktaredogörelse som
 * konsulenten ser först och kan välja bort.
 */
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Input'
import { useQuery } from '@tanstack/react-query'
import { orgApi } from '@/services/orgApi'
import { notifications } from '@/lib/toast'
import {
  sammanfattaNarvaro,
  underlagApi,
  type ActivityPlan,
  type ActivitySession,
  type PlanHandover,
} from '@/services/aktivitetApi'
import { formatLocalDate } from '@/services/aktivitetSchema'
import { laddaNerUnderlagspaket } from '@/services/underlagspaketPdf'
import { useAuthStore } from '@/stores/authStore'
import { ManadsunderlagMedText } from './ManadsunderlagMedText'

interface LamnaProps {
  lage: 'lamna'
  plan: Pick<ActivityPlan, 'id' | 'participant_id' | 'org_id' | 'start_date' | 'end_date' | 'weekly_hours_target' | 'jobsearch_hours_per_week' | 'status' | 'case_reference'>
  /** Deltagarens namn till PDF:en. Utelämnat läses det ur profilen. */
  participantName?: string | null
  sessions: readonly (Pick<ActivitySession, 'date' | 'attendance'> & { absence_reported_at?: string | null })[]
  onClose: () => void
  onSparat: (h: PlanHandover) => void
}

interface AngraProps {
  lage: 'angra'
  underlag: PlanHandover
  onClose: () => void
  onSparat: (h: PlanHandover) => void
}

export type UnderlagDialogProps = LamnaProps | AngraProps

function forstaIManaden(datum: string): string {
  return `${datum.slice(0, 7)}-01`
}

export function UnderlagDialog(props: UnderlagDialogProps) {
  const { t } = useTranslation()
  const rubrikId = useId()
  const [sparar, setSparar] = useState(false)
  const idag = formatLocalDate(new Date())

  const [mottagare, setMottagare] = useState('')
  // KH11 (rollspelet 2026-09-28): mottagaren var bara fritext, så underlaget nådde aldrig
  // handläggaren i portalen. Finns handläggare i planens organisation väljs de här; då får
  // de en notis och underlaget i sin vy. "Någon annan" behåller fritexten (extern mottagare).
  const [mottagarId, setMottagarId] = useState<string>('')
  const kollegorQ = useQuery({ queryKey: ['org-kollegor'], queryFn: () => orgApi.colleagues(), staleTime: 5 * 60_000 })
  const planOrg = props.lage === 'lamna' ? props.plan.org_id : null
  const handlaggare = (kollegorQ.data ?? []).filter((k) => k.role === 'handlaggare' && k.org_id === planOrg)
  const valjMottagare = (id: string) => {
    setMottagarId(id)
    const k = handlaggare.find((h) => h.user_id === id)
    setMottagare(k ? [k.first_name, k.last_name].filter(Boolean).join(' ') : '')
  }
  const [from, setFrom] = useState(props.lage === 'lamna' ? forstaIManaden(idag) : '')
  const [to, setTo] = useState(idag)
  const [anteckning, setAnteckning] = useState('')
  const [skal, setSkal] = useState('')
  // RK8: det lämnade underlaget, medan dialogen visar nedladdningen.
  const [lamnat, setLamnat] = useState<PlanHandover | null>(null)
  const [laddar, setLaddar] = useState(false)
  const profil = useAuthStore((s) => s.profile)

  const sammanfattning = useMemo(
    () => (props.lage === 'lamna' && from && to && from <= to ? sammanfattaNarvaro(props.sessions, from, to) : null),
    [props, from, to],
  )

  const lamna = async () => {
    if (props.lage !== 'lamna' || !sammanfattning) return
    setSparar(true)
    try {
      const h = await underlagApi.lamna({
        plan: props.plan,
        recipient: mottagare,
        recipient_user_id: mottagarId || null,
        period_from: from,
        period_to: to,
        summary: sammanfattning,
        note: anteckning,
      })
      notifications.success(t('consultant.underlag.sparat'))
      setLamnat(h)
    } catch (err) {
      notifications.error(err instanceof Error ? err.message : t('consultant.underlag.fel'))
    } finally {
      setSparar(false)
    }
  }

  const angra = async () => {
    if (props.lage !== 'angra') return
    setSparar(true)
    try {
      const h = await underlagApi.angra(props.underlag.id, skal)
      props.onSparat(h)
    } catch (err) {
      notifications.error(err instanceof Error ? err.message : t('consultant.underlag.fel'))
    } finally {
      setSparar(false)
    }
  }

  if (props.lage === 'angra') {
    return (
      <Dialog isOpen onClose={props.onClose} labelledBy={rubrikId} className="max-w-md">
        <div className="p-6 space-y-4">
          <h2 id={rubrikId} className="text-lg font-semibold text-stone-900 dark:text-stone-100">
            {t('consultant.underlag.angraBekrafta')}
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-300">{t('consultant.underlag.angraForklaring')}</p>
          <Textarea
            label={t('consultant.underlag.angraSkal')}
            value={skal}
            onChange={(e) => setSkal(e.target.value)}
            rows={3}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={props.onClose} disabled={sparar}>{t('consultant.underlag.avbryt')}</Button>
            <Button variant="danger" onClick={() => void angra()} disabled={sparar || !skal.trim()}>{t('consultant.underlag.angraBekrafta')}</Button>
          </div>
        </div>
      </Dialog>
    )
  }

  if (lamnat) {
    const stang = () => props.onSparat(lamnat)
    const laddaNer = async () => {
      setLaddar(true)
      try {
        await laddaNerUnderlagspaket({
          plan: props.plan,
          underlag: lamnat,
          participantName: props.participantName,
          egetNamn: profil ? { id: profil.id, namn: `${profil.first_name ?? ''} ${profil.last_name ?? ''}` } : null,
        })
      } catch (err) {
        notifications.error(err instanceof Error ? `PDF:en kunde inte skapas: ${err.message}` : 'PDF:en kunde inte skapas')
      } finally {
        setLaddar(false)
      }
    }
    return (
      <Dialog isOpen onClose={stang} labelledBy={rubrikId} className="max-w-lg">
        <div className="p-6 space-y-4">
          <h2 id={rubrikId} className="text-lg font-semibold text-stone-900 dark:text-stone-100">
            Underlaget är lämnat
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-300">
            Markeringen är sparad: {lamnat.period_from} till {lamnat.period_to}, till {lamnat.recipient}.
            Ladda ner underlaget som PDF och skicka det till handläggaren på det sätt ni brukar &mdash; Jobin skickar det inte själv.
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            PDF:en visar varje pass dag för dag, frånvaro med anteckning, om sjukintyg kommit in, och vem som markerade och när.
          </p>
          <ManadsunderlagMedText plan={props.plan} from={lamnat.period_from} to={lamnat.period_to} participantName={props.participantName} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={stang} disabled={laddar}>Klar</Button>
            <Button onClick={() => void laddaNer()} disabled={laddar}>
              {laddar ? 'Skapar PDF…' : 'Ladda ner underlaget (PDF)'}
            </Button>
          </div>
        </div>
      </Dialog>
    )
  }

  const periodOk = Boolean(from && to && from <= to)
  const kanSkicka = periodOk && !!sammanfattning && sammanfattning.pass > 0 && mottagare.trim().length > 0 && !sparar

  return (
    <Dialog isOpen onClose={props.onClose} labelledBy={rubrikId} className="max-w-lg">
      <div className="p-6 space-y-4">
        <h2 id={rubrikId} className="text-lg font-semibold text-stone-900 dark:text-stone-100">
          {t('consultant.underlag.dialogTitel')}
        </h2>
        <p className="text-sm text-stone-600 dark:text-stone-300">{t('consultant.underlag.dialogIngress')}</p>

        {handlaggare.length > 0 && (
          <Select
            id="underlag-mottagare-konto"
            label={t('consultant.underlag.mottagareKonto')}
            value={mottagarId}
            onChange={(e) => valjMottagare(e.target.value)}
            options={[
              ...handlaggare.map((k) => ({ value: k.user_id, label: [k.first_name, k.last_name].filter(Boolean).join(' ') || (k.email ?? '') })),
              { value: '', label: t('consultant.underlag.mottagareAnnan') },
            ]}
          />
        )}
        {mottagarId ? (
          <p className="text-sm text-stone-600 dark:text-stone-300" role="status">{t('consultant.underlag.mottagareIPortalen')}</p>
        ) : (
          <Input
            label={t('consultant.underlag.mottagare')}
            value={mottagare}
            onChange={(e) => setMottagare(e.target.value)}
            placeholder={t('consultant.underlag.mottagarePlaceholder')}
            maxLength={200}
            required
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          <Input type="date" label={t('consultant.underlag.periodFrom')} value={from} min={props.plan.start_date} max={to || idag} onChange={(e) => setFrom(e.target.value)} required />
          <Input type="date" label={t('consultant.underlag.periodTo')} value={to} min={from || props.plan.start_date} max={idag} onChange={(e) => setTo(e.target.value)} required />
        </div>

        <div className="rounded-lg bg-stone-50 dark:bg-stone-800/60 p-3 text-sm" role="status" aria-live="polite">
          <p className="font-medium text-stone-800 dark:text-stone-200 mb-1">{t('consultant.underlag.sammanfattning')}</p>
          {sammanfattning && sammanfattning.pass > 0 ? (
            <p className="text-stone-700 dark:text-stone-300">{t('consultant.underlag.sammanfattningRad', { ...sammanfattning } as Record<string, number>)}</p>
          ) : (
            <p className="text-stone-600 dark:text-stone-400">{t('consultant.underlag.ingaPass')}</p>
          )}
        </div>

        <Textarea
          label={t('consultant.underlag.anteckning')}
          value={anteckning}
          onChange={(e) => setAnteckning(e.target.value)}
          placeholder={t('consultant.underlag.anteckningPlaceholder')}
          rows={3}
          maxLength={2000}
        />
        <p className="text-xs text-stone-500">{t('consultant.underlag.raknasIvo')}</p>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={props.onClose} disabled={sparar}>{t('consultant.underlag.avbryt')}</Button>
          <Button onClick={() => void lamna()} disabled={!kanSkicka}>{t('consultant.underlag.skicka')}</Button>
        </div>
      </div>
    </Dialog>
  )
}
