/**
 * Tillståndet för presentationstexten i ForeslaDialog (AIX20).
 *
 * - Ett orört utkast följer kryssen: urkryssade fält försvinner direkt.
 * - Text som konsulenten ändrat skrivs aldrig över utan ett uttryckligt ja.
 * - Ändrad text vars utkast byggde på ett fält som sedan kryssats ur räknas
 *   som inaktuell, och får inte skickas förrän konsulenten sagt att den är
 *   genomgången — företaget ser texten ofiltrerad.
 */

import { useCallback, useRef, useState } from 'react'
import type { DelningsFalt } from '@/services/delningsforslagApi'
import { byggPresentationsutkast, type FaltNyckel, type Presentationsunderlag } from './presentationsutkast'
import { hamtaPresentationsunderlag } from './presentationsunderlag'

interface Tillstand {
  text: string
  /** Senast insatta utkast; text === utkast betyder orört. */
  utkast: string | null
  /** Fält vars uppgifter kan finnas kvar i texten. */
  byggdPa: FaltNyckel[]
  underlag: Presentationsunderlag
  tomma: FaltNyckel[]
  bekraftad: boolean
}

const START: Tillstand = { text: '', utkast: null, byggdPa: [], underlag: {}, tomma: [], bekraftad: false }

const arOrort = (s: Tillstand) => s.utkast !== null && s.text === s.utkast
/** Får texten ersättas utan att något konsulenten skrivit går förlorat? */
const farErsattas = (s: Tillstand) => !s.text.trim() || arOrort(s)

export function usePresentationstext(participantId: string, falt: DelningsFalt) {
  const [s, setS] = useState<Tillstand>(START)
  const [hamtar, setHamtar] = useState(false)
  const [hamtfel, setHamtfel] = useState(false)
  const [vantarPaJa, setVantarPaJa] = useState(false)
  const faltRef = useRef(falt)
  const omgang = useRef(0)

  const nollstall = useCallback(() => {
    omgang.current += 1
    setS(START)
    setHamtar(false)
    setHamtfel(false)
    setVantarPaJa(false)
  }, [])

  const skriv = (text: string) => {
    setVantarPaJa(false)
    setS((prev) => ({ ...prev, text, bekraftad: false, byggdPa: text.trim() ? prev.byggdPa : [] }))
  }

  /** Anropas när kryssen ändras. */
  const kryssaOm = (nya: DelningsFalt) => {
    faltRef.current = nya
    setS((prev) => {
      // Ett orört utkast (även ett som blivit tomt) byggs om ur det redan hämtade.
      if (!arOrort(prev)) return { ...prev, bekraftad: false }
      const u = byggPresentationsutkast(prev.underlag, nya)
      return { ...prev, text: u.text, utkast: u.text, byggdPa: u.anvanda, tomma: u.tomma, bekraftad: false }
    })
  }

  const hamtaUtkast = async (ersattEgenText: boolean) => {
    const min = ++omgang.current
    setHamtar(true)
    setHamtfel(false)
    setVantarPaJa(false)
    try {
      const underlag = await hamtaPresentationsunderlag(participantId, faltRef.current)
      if (min !== omgang.current) return
      setS((prev) => {
        // Skrev konsulenten något medan vi hämtade behålls det.
        if (!ersattEgenText && !farErsattas(prev)) return prev
        const u = byggPresentationsutkast(underlag, faltRef.current)
        // Inget att skriva: rör inte texten, bara beskedet om de tomma fälten.
        if (!u.text) return { ...prev, underlag, tomma: u.tomma }
        return { text: u.text, utkast: u.text, byggdPa: u.anvanda, underlag, tomma: u.tomma, bekraftad: false }
      })
    } catch {
      if (min === omgang.current) setHamtfel(true)
    } finally {
      if (min === omgang.current) setHamtar(false)
    }
  }

  const begarUtkast = () => {
    if (farErsattas(s)) void hamtaUtkast(false)
    else setVantarPaJa(true)
  }

  const inaktuella = s.byggdPa.filter((k) => !falt[k])
  /** Ikryssade fält som ett orört utkast ännu inte har hämtat. */
  const nyaKryss = arOrort(s) && (Object.keys(falt) as FaltNyckel[]).some((k) => falt[k] && s.underlag[k] === undefined)

  return {
    text: s.text,
    skriv,
    kryssaOm,
    nollstall,
    begarUtkast,
    ersatt: () => void hamtaUtkast(true),
    behall: () => setVantarPaJa(false),
    bekrafta: (bekraftad: boolean) => setS((prev) => ({ ...prev, bekraftad })),
    bekraftad: s.bekraftad,
    inaktuella,
    tomma: s.tomma.filter((k) => falt[k]),
    nyaKryss,
    hamtar,
    hamtfel,
    vantarPaJa,
  }
}
