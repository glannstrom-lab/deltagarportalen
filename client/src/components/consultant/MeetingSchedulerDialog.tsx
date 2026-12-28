/**
 * MeetingSchedulerDialog
 * Dialog för att boka möten med deltagare
 */

import { useState, useEffect, useRef } from 'react'
import {
  X,
  Calendar,
  Clock,
  Video,
  Phone,
  MapPin,
  User,
  Search,
  ChevronLeft,
  ChevronRight,
  Check,
  Loader2,
  Link as LinkIcon,
} from '@/components/ui/icons'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { cn } from '@/lib/utils'
import { aktivitetsplanApi } from '@/services/aktivitetApi'
import { formatLocalDate } from '@/services/aktivitetSchema'
import { motesVarningar, type PassTid } from '@/services/moteskadens'
import { orgApi } from '@/services/orgApi'
import { regelverkForPlan } from './orgTypVisning'

import { anvandareFranSession } from '@/lib/anvandareFranSession'
interface Participant {
  participant_id: string
  first_name: string
  last_name: string
  email: string
}

interface MeetingSchedulerDialogProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  preselectedParticipant?: Participant
  /**
   * RR11 (rollspelet 2026-09-27): mötestypen dialogen föreslår. Var alltid
   * video, även när mötesregeln krävde att nästa möte var fysiskt — se
   * `forvaldMotestyp()` i services/moteskadens.ts. Utan värde: video.
   */
  forvaldTyp?: MeetingType
  /** Visas under mötestypen när förslaget är fysiskt — varför. */
  forvaldSkal?: string
}

type MeetingType = 'video' | 'phone' | 'physical'

const timeSlots = [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
  '17:00', '17:30'
]

const durations = [
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '60 min' },
  { value: 90, label: '90 min' },
]

/**
 * KSL20: minsta längd för ett individuellt möte efter deltagarens nivå hos en
 * Rusta och matcha-leverantör. Källa: AF:s förfrågningsunderlag Rusta och
 * matcha 2, avsnitt 4.1.1 (kontrollerat 2026-12-28).
 */
const MINSTA_LANGD_PER_NIVA = { A: 30, B: 45, C: 60 } as const
type Niva = keyof typeof MINSTA_LANGD_PER_NIVA

/**
 * Slipningen 2026-10-11: dialogen förvalde i dag även en lördag eller söndag och
 * varnade sedan "Söndag — stämmer dagen?". Förvalet är nu närmaste vardag.
 */
function nastaVardag(d: Date): Date {
  const ut = new Date(d)
  const dag = ut.getDay()
  if (dag === 6) ut.setDate(ut.getDate() + 2)
  else if (dag === 0) ut.setDate(ut.getDate() + 1)
  return ut
}

export function MeetingSchedulerDialog({
  isOpen,
  onClose,
  onSuccess,
  preselectedParticipant,
  forvaldTyp = 'video',
  forvaldSkal,
}: MeetingSchedulerDialogProps) {
  const [step, setStep] = useState<'participant' | 'datetime' | 'details'>('participant')
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [participants, setParticipants] = useState<Participant[]>([])
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(
    preselectedParticipant || null
  )
  const [selectedDate, setSelectedDate] = useState<Date>(() => nastaVardag(new Date()))
  const [selectedTime, setSelectedTime] = useState<string>('')
  const [duration, setDuration] = useState(30)
  /** Konsulenten har själv valt längd — då skriver förslaget inte över den. */
  const harValtLangd = useRef(false)
  /** `niva: 'fel'` = leverantör, men planen kunde inte läsas. */
  const [nivaKrav, setNivaKrav] = useState<{ deltagare: string; niva: Niva | 'fel' } | null>(null)
  const [meetingType, setMeetingType] = useState<MeetingType>(forvaldTyp)
  const [location, setLocation] = useState('')
  const [meetingLink, setMeetingLink] = useState('')
  const [notes, setNotes] = useState('')
  const [currentMonth, setCurrentMonth] = useState(new Date())
  /** Bokningen misslyckades — visas i dialogen, som inte stängs. */
  const [fel, setFel] = useState<string | null>(null)
  /** Deltagarlistan kunde inte hämtas — skiljs från "inga deltagare". */
  const [hamtFel, setHamtFel] = useState(false)
  /**
   * RK31: deltagarens pass den valda dagen, för krockvarningen. `null` = kunde
   * inte hämtas (då sägs det, i stället för att tiga som om dagen vore fri).
   */
  const [dagensPass, setDagensPass] = useState<{ datum: string; pass: PassTid[] | null } | null>(null)
  const valtDatum = formatLocalDate(selectedDate)
  const deltagarId = selectedParticipant?.participant_id ?? null

  useEffect(() => {
    if (!isOpen || !deltagarId || step === 'participant') return
    let aktiv = true
    aktivitetsplanApi.passForDeltagareDag(deltagarId, valtDatum)
      .then((pass) => { if (aktiv) setDagensPass({ datum: valtDatum, pass }) })
      .catch(() => { if (aktiv) setDagensPass({ datum: valtDatum, pass: null }) })
    return () => { aktiv = false }
  }, [isOpen, deltagarId, valtDatum, step])

  useEffect(() => {
    if (!isOpen || !deltagarId) return
    let aktiv = true
    harValtLangd.current = false
    setNivaKrav(null)
    setDuration(30)
    void (async () => {
      let medlemskap: Awaited<ReturnType<typeof orgApi.myMemberships>>
      try {
        medlemskap = await orgApi.myMemberships()
      } catch {
        return // Kundtypen okänd: inget förslag, inget påstående om nivån.
      }
      try {
        const plan = await aktivitetsplanApi.getForParticipant(deltagarId)
        const niva = plan?.rom_niva
        if (!aktiv || !plan || !niva || regelverkForPlan(medlemskap, plan.org_id) !== 'leverantor') return
        setNivaKrav({ deltagare: deltagarId, niva })
        if (!harValtLangd.current) setDuration(MINSTA_LANGD_PER_NIVA[niva])
      } catch {
        if (aktiv && regelverkForPlan(medlemskap, null) === 'leverantor') {
          setNivaKrav({ deltagare: deltagarId, niva: 'fel' })
        }
      }
    })()
    return () => { aktiv = false }
  }, [isOpen, deltagarId])

  const nivaNu = nivaKrav?.deltagare === deltagarId ? nivaKrav.niva : null
  const nivaRad = nivaNu && (
    <p
      role="status"
      data-testid="niva-motestid"
      className={cn(
        'text-sm mt-2',
        nivaNu !== 'fel' && duration < MINSTA_LANGD_PER_NIVA[nivaNu]
          ? 'text-amber-900 dark:text-amber-200'
          : 'text-stone-600 dark:text-stone-300',
      )}
    >
      {nivaNu === 'fel'
        ? 'Deltagarens nivå kunde inte hämtas. Kontrollera själv hur långt mötet ska vara.'
        : duration < MINSTA_LANGD_PER_NIVA[nivaNu]
          ? `Nivå ${nivaNu} kräver minst ${MINSTA_LANGD_PER_NIVA[nivaNu]} min för ett individuellt möte. ${duration} min räcker inte.`
          : `Nivå ${nivaNu}: ett individuellt möte ska vara minst ${MINSTA_LANGD_PER_NIVA[nivaNu]} min (Rusta och matcha, avsnitt 4.1.1). Du kan ändra längden.`}
    </p>
  )

  const passDenDagen = dagensPass?.datum === valtDatum ? dagensPass.pass : undefined
  const varningar = motesVarningar({ veckodag: selectedDate.getDay(), tid: selectedTime || null, langdMin: duration, pass: passDenDagen ?? [] })
  const varningsruta = (varningar.length > 0 || passDenDagen === null) && (
    <div role="status" data-testid="motes-varningar" className="p-3 rounded-lg text-sm bg-amber-50 text-amber-900 dark:bg-amber-900/30 dark:text-amber-100 space-y-1">
      {varningar.map((v) => <p key={v}>{v}</p>)}
      {passDenDagen === null && <p>Deltagarens pass den dagen kunde inte hämtas — kontrollera schemat innan du bokar.</p>}
    </div>
  )

  useEffect(() => {
    if (!isOpen) return
    setFel(null)
    setMeetingType(forvaldTyp)
    if (preselectedParticipant) {
      // Deltagaren sätts om vid VARJE öppning: resetForm() nollar den, och på
      // deltagarsidan är dialogen monterad hela tiden. Utan raden här blev
      // andra bokningen en tyst no-op (handleSubmit: !selectedParticipant).
      setSelectedParticipant(preselectedParticipant)
      setStep('datetime')
    } else {
      fetchParticipants()
    }
    // forvaldTyp med flit utanför beroendena: förslaget sätts vid öppning och
    // ska inte skriva över ett val konsulenten gjort medan dialogen är öppen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, preselectedParticipant])

  const fetchParticipants = async () => {
    setHamtFel(false)
    try {
      const { data: { user } } = await anvandareFranSession()
      if (!user) return

      const { data, error } = await supabase
        .from('consultant_dashboard_participants')
        .select('participant_id, first_name, last_name, email')
        .eq('consultant_id', user.id)

      if (error) throw error
      setParticipants(data ?? [])
    } catch (error) {
      console.error('Error fetching participants:', error)
      setHamtFel(true)
    }
  }

  const handleSubmit = async () => {
    if (!selectedParticipant || !selectedTime) return

    setFel(null)
    try {
      setLoading(true)
      const { data: { user } } = await anvandareFranSession()
      if (!user) throw new Error('Not authenticated')

      // Combine date and time
      const [hours, minutes] = selectedTime.split(':').map(Number)
      const scheduledAt = new Date(selectedDate)
      scheduledAt.setHours(hours, minutes, 0, 0)

      const { error } = await supabase
        .from('consultant_meetings')
        .insert({
          consultant_id: user.id,
          participant_id: selectedParticipant.participant_id,
          scheduled_at: scheduledAt.toISOString(),
          duration_minutes: duration,
          meeting_type: meetingType,
          location: location || null,
          meeting_link: meetingLink || null,
          notes: notes || null,
          status: 'scheduled',
        })

      if (error) throw error

      onSuccess()
      onClose()
      resetForm()
    } catch (error) {
      console.error('Error creating meeting:', error)
      setFel('Mötet kunde inte bokas. Försök igen om en stund.')
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setStep(preselectedParticipant ? 'datetime' : 'participant')
    setSelectedParticipant(preselectedParticipant ?? null)
    setFel(null)
    setSelectedDate(nastaVardag(new Date()))
    setSelectedTime('')
    setDuration(30)
    harValtLangd.current = false
    setNivaKrav(null)
    setMeetingType(forvaldTyp)
    setLocation('')
    setMeetingLink('')
    setNotes('')
    setSearchQuery('')
  }

  const handleClose = () => {
    onClose()
    resetForm()
  }

  const filteredParticipants = participants.filter(p =>
    `${p.first_name} ${p.last_name}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.email.toLowerCase().includes(searchQuery.toLowerCase())
  )

  // Calendar helpers
  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear()
    const month = date.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)
    const daysInMonth = lastDay.getDate()
    const startingDay = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1 // Monday start

    const days: (Date | null)[] = []

    // Add empty cells for days before the first day of the month
    for (let i = 0; i < startingDay; i++) {
      days.push(null)
    }

    // Add the days of the month
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(new Date(year, month, i))
    }

    return days
  }

  const isToday = (date: Date) => {
    const today = new Date()
    return date.toDateString() === today.toDateString()
  }

  const isPast = (date: Date) => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return date < today
  }

  const isSelected = (date: Date) => {
    return date.toDateString() === selectedDate.toDateString()
  }

  return (
    <Dialog
      isOpen={isOpen}
      onClose={handleClose}
      labelledBy="meeting-dialog-title"
      className="bg-white dark:bg-stone-900 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden"
    >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-stone-200 dark:border-stone-700">
          <div>
            <h2 id="meeting-dialog-title" className="text-xl font-bold text-stone-900 dark:text-stone-100">
              Boka möte
            </h2>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">
              {step === 'participant' && 'Välj deltagare'}
              {step === 'datetime' && 'Välj datum och tid'}
              {step === 'details' && 'Mötesdetaljer'}
            </p>
          </div>
          <button
            onClick={handleClose}
            aria-label="Stäng"
            className="p-2 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-stone-500" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto max-h-[calc(90vh-180px)]">
          {/* Step 1: Select Participant */}
          {step === 'participant' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-600" />
                <input
                  type="text"
                  placeholder="Sök deltagare..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className={cn(
                    'w-full pl-10 pr-4 py-3 rounded-xl',
                    'bg-stone-100 dark:bg-stone-800',
                    'border-2 border-transparent focus:border-[var(--c-solid)]',
                    'text-stone-900 dark:text-stone-100'
                  )}
                />
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {filteredParticipants.map(p => (
                  <button
                    key={p.participant_id}
                    onClick={() => {
                      setSelectedParticipant(p)
                      setStep('datetime')
                    }}
                    className={cn(
                      'w-full flex items-center gap-3 p-4 rounded-xl transition-colors',
                      'hover:bg-[var(--c-bg)] dark:hover:bg-[var(--c-bg)]/30',
                      selectedParticipant?.participant_id === p.participant_id &&
                        'bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/20 ring-2 ring-[var(--c-solid)]'
                    )}
                  >
                    <div className="w-10 h-10 rounded-full bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/40 flex items-center justify-center text-[var(--c-text)] dark:text-[var(--c-text)] font-medium">
                      {p.first_name?.[0]}{p.last_name?.[0]}
                    </div>
                    <div className="text-left">
                      <p className="font-medium text-stone-900 dark:text-stone-100">
                        {p.first_name} {p.last_name}
                      </p>
                      <p className="text-sm text-stone-500 dark:text-stone-400">
                        {p.email}
                      </p>
                    </div>
                  </button>
                ))}
                {hamtFel ? (
                  <p role="alert" className="text-center text-rose-700 dark:text-rose-300 py-8">
                    Deltagarlistan kunde inte hämtas. Stäng och försök igen.
                  </p>
                ) : filteredParticipants.length === 0 && (
                  <p className="text-center text-stone-500 py-8">
                    Inga deltagare hittades
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Step 2: Select Date & Time */}
          {step === 'datetime' && (
            <div className="space-y-6">
              {/* Selected participant */}
              {selectedParticipant && (
                <div className="flex items-center gap-3 p-3 bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/20 rounded-xl">
                  <User className="w-5 h-5 text-[var(--c-text)]" />
                  <span className="font-medium text-stone-900 dark:text-stone-100">
                    {selectedParticipant.first_name} {selectedParticipant.last_name}
                  </span>
                  {!preselectedParticipant && (
                    <button
                      onClick={() => setStep('participant')}
                      className="ml-auto text-sm text-[var(--c-text)] hover:underline"
                    >
                      Ändra
                    </button>
                  )}
                </div>
              )}

              {/* Calendar */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-stone-900 dark:text-stone-100">
                    {currentMonth.toLocaleDateString('sv-SE', { month: 'long', year: 'numeric' })}
                  </h3>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Föregående månad"
                      onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1))}
                      className="p-2 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg"
                    >
                      <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Nästa månad"
                      onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1))}
                      className="p-2 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg"
                    >
                      <ChevronRight className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {['Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör', 'Sön'].map(day => (
                    <div key={day} className="text-center text-xs font-medium text-stone-500 py-2">
                      {day}
                    </div>
                  ))}
                  {getDaysInMonth(currentMonth).map((date, i) => (
                    <button
                      key={i}
                      disabled={!date || isPast(date)}
                      onClick={() => date && setSelectedDate(date)}
                      className={cn(
                        'aspect-square rounded-lg text-sm font-medium transition-colors',
                        !date && 'invisible',
                        date && isPast(date) && 'text-stone-300 dark:text-stone-600 cursor-not-allowed',
                        date && !isPast(date) && 'hover:bg-stone-100 dark:hover:bg-stone-800',
                        // RK31: helgen går att välja men ser ut som helg.
                        date && !isPast(date) && !isSelected(date) && (date.getDay() === 0 || date.getDay() === 6) && 'text-stone-500 dark:text-stone-400',
                        date && isToday(date) && 'ring-2 ring-[var(--c-solid)]',
                        date && isSelected(date) && 'bg-[var(--c-solid)] text-white hover:bg-[var(--c-text)]'
                      )}
                    >
                      {date?.getDate()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time slots */}
              <div>
                <h3 className="font-semibold text-stone-900 dark:text-stone-100 mb-3">
                  Välj tid
                </h3>
                <div className="grid grid-cols-5 gap-2">
                  {timeSlots.map(time => (
                    <button
                      key={time}
                      onClick={() => setSelectedTime(time)}
                      className={cn(
                        'py-2 px-3 rounded-lg text-sm font-medium transition-colors',
                        selectedTime === time
                          ? 'bg-[var(--c-solid)] text-white'
                          : 'bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700'
                      )}
                    >
                      {time}
                    </button>
                  ))}
                </div>
              </div>

              {/* Duration */}
              <div>
                <h3 className="font-semibold text-stone-900 dark:text-stone-100 mb-3">
                  Längd
                </h3>
                <div className="flex flex-wrap gap-2">
                  {durations.map(d => (
                    <button
                      key={d.value}
                      onClick={() => { harValtLangd.current = true; setDuration(d.value) }}
                      aria-pressed={duration === d.value}
                      className={cn(
                        'py-2 px-4 rounded-lg text-sm font-medium transition-colors',
                        duration === d.value
                          ? 'bg-[var(--c-solid)] text-white'
                          : 'bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700'
                      )}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                {nivaRad}
              </div>

              {varningsruta}
            </div>
          )}

          {/* Step 3: Meeting Details */}
          {step === 'details' && (
            <div className="space-y-5">
              {/* Summary */}
              <div className="p-4 bg-stone-50 dark:bg-stone-800 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
                  <User className="w-4 h-4" />
                  <span>{selectedParticipant?.first_name} {selectedParticipant?.last_name}</span>
                </div>
                <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
                  <Calendar className="w-4 h-4" />
                  <span>
                    {selectedDate.toLocaleDateString('sv-SE', {
                      weekday: 'long',
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300">
                  <Clock className="w-4 h-4" />
                  <span>{selectedTime} ({duration} min)</span>
                </div>
              </div>
              {varningsruta}

              {/* Meeting Type */}
              <div>
                <h3 className="font-semibold text-stone-900 dark:text-stone-100 mb-3">
                  Mötestyp
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { type: 'video' as MeetingType, icon: Video, label: 'Video' },
                    { type: 'phone' as MeetingType, icon: Phone, label: 'Telefon' },
                    { type: 'physical' as MeetingType, icon: MapPin, label: 'Fysiskt' },
                  ].map(({ type, icon: Icon, label }) => (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={meetingType === type}
                      onClick={() => setMeetingType(type)}
                      className={cn(
                        'flex flex-col items-center gap-2 p-4 rounded-xl transition-colors',
                        meetingType === type
                          ? 'bg-[var(--c-solid)] text-white'
                          : 'bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700'
                      )}
                    >
                      <Icon className="w-6 h-6" />
                      <span className="text-sm font-medium">{label}</span>
                    </button>
                  ))}
                </div>
                {forvaldSkal && forvaldTyp === 'physical' && (
                  <p className="mt-2 text-xs text-stone-600 dark:text-stone-300">{forvaldSkal}</p>
                )}
              </div>

              {/* Meeting Link (for video) */}
              {meetingType === 'video' && (
                <div>
                  <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-2">
                    Möteslänk
                  </label>
                  <div className="relative">
                    <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-600" />
                    <input
                      type="url"
                      value={meetingLink}
                      onChange={e => setMeetingLink(e.target.value)}
                      placeholder="https://meet.google.com/..."
                      className={cn(
                        'w-full pl-10 pr-4 py-3 rounded-xl',
                        'bg-stone-100 dark:bg-stone-800',
                        'border-2 border-transparent focus:border-[var(--c-solid)]',
                        'text-stone-900 dark:text-stone-100'
                      )}
                    />
                  </div>
                </div>
              )}

              {/* Location (for physical) */}
              {meetingType === 'physical' && (
                <div>
                  <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-2">
                    Plats
                  </label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-stone-600" />
                    <input
                      type="text"
                      value={location}
                      onChange={e => setLocation(e.target.value)}
                      placeholder="Kontoret, rum 302"
                      className={cn(
                        'w-full pl-10 pr-4 py-3 rounded-xl',
                        'bg-stone-100 dark:bg-stone-800',
                        'border-2 border-transparent focus:border-[var(--c-solid)]',
                        'text-stone-900 dark:text-stone-100'
                      )}
                    />
                  </div>
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-2">
                  Anteckningar (valfritt)
                </label>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Agenda, förberedelser..."
                  rows={3}
                  className={cn(
                    'w-full px-4 py-3 rounded-xl resize-none',
                    'bg-stone-100 dark:bg-stone-800',
                    'border-2 border-transparent focus:border-[var(--c-solid)]',
                    'text-stone-900 dark:text-stone-100'
                  )}
                />
              </div>
            </div>
          )}
        </div>

        {fel && (
          <p role="alert" className="mx-5 mb-0 mt-2 p-3 rounded-lg text-sm bg-rose-50 text-rose-800 dark:bg-rose-900/30 dark:text-rose-200">
            {fel}
          </p>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between p-5 border-t border-stone-200 dark:border-stone-700">
          <div>
            {/* Med förvald deltagare finns inget deltagarsteg att gå tillbaka till. */}
            {step !== 'participant' && !(step === 'datetime' && preselectedParticipant) && (
              <Button
                variant="ghost"
                onClick={() => setStep(step === 'details' ? 'datetime' : 'participant')}
              >
                <ChevronLeft className="w-4 h-4 mr-1" />
                Tillbaka
              </Button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" onClick={handleClose}>
              Avbryt
            </Button>
            {step === 'datetime' && selectedTime && (
              <Button onClick={() => setStep('details')}>
                Fortsätt
                <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            )}
            {step === 'details' && (
              <Button onClick={handleSubmit} disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Bokar...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 mr-2" />
                    Boka möte
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
    </Dialog>
  )
}
