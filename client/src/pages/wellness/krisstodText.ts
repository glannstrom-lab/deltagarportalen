/**
 * Texten som läses upp på Krisstöd. Byggd av samma nycklar som visas, så att
 * det förinspelade klippets hash (data/upplasningar.ts) slår fel när en text
 * ändras, på svenska eller i Lätt svenska. Då läser webbläsarens röst i stället.
 *
 * Numren skrivs med mellanslag så att rösten säger en siffra i taget.
 */
type T = (nyckel: string) => string

const mening = (s: string) => (/[.!?:]$/.test(s) ? s : `${s}.`)
const siffror = (nummer: string) => nummer.split('').join(' ')
const rader = (lista: string[]) => lista.map(mening).join('\n')

export function krisstodText(t: T): string {
  const k = (n: string) => t(`wellness.crisis.${n}`)
  return rader([
    k('needUrgentHelp'),
    k('urgentHelpDescription'),
    k('emergencyContacts'),
    k('contacts.1177.name').replace('1177', siffror('1177')),
    k('contacts.1177.description'),
    siffror('1177'),
    k('contacts.mind.name'),
    k('contacts.mind.description'),
    siffror('90101'),
    k('contacts.112.description'),
    siffror('112'),
    k('roundTheClock'),
    k('shareHeading'),
    k('shareText'),
    k('reminder'),
  ])
}

const OVNINGAR = [
  { titel: 'technique54321', steg: 's54321', antal: 5 },
  { titel: 'coldWater', steg: 'coldWater', antal: 4 },
  { titel: 'activeListening', steg: 'listening', antal: 4 },
]

export function ovningsText(t: T): string {
  const k = (n: string) => t(`wellness.crisis.${n}`)
  return rader([
    k('breathingExercise'),
    k('breathingIntro'),
    k('groundingTechniques'),
    ...OVNINGAR.flatMap((o) => [
      k(`${o.titel}.title`),
      ...Array.from({ length: o.antal }, (_, i) => k(`steps.${o.steg}.${i + 1}`)),
    ]),
  ])
}
