/**
 * journalLoften — "Ska ringa arbetsgivaren på torsdag" blir ett förslag (AIX19).
 *
 * Fasta svenska regler, ingen AI. Hellre missa än gissa: en mening ger ett
 * förslag bara om samma sats har ett löfte (ska + verb, eller t.ex. "ringer")
 * OCH exakt ett datum som går att räkna ut. Tveksamma ord (inte, kanske, om hon,
 * eller …), "nästa torsdag" och "före/efter <datum>" ger inget förslag.
 *
 * Datum räknas från anteckningens dag. "nästa vecka" blir måndagen i nästa
 * vecka — det står i förslaget.
 */
import { addDays, formatLocalDate, veckansMandag } from '@/services/aktivitetSchema'

export interface Loft {
  /** Meningen ur journalen, ordagrant. */
  mening: string
  /** YYYY-MM-DD, lokal tid. */
  datum: string
  /** Tidsuttrycket som datumet räknats från, t.ex. "på torsdag". */
  uttryck: string
}

const F = '(?<![\\p{L}\\p{N}])'
const E = '(?![\\p{L}\\p{N}])'
const re = (kalla: string) => new RegExp(`${F}(?:${kalla})${E}`, 'giu')

const VERB =
  'ringa|mejla|maila|skicka|kontakta|boka|följa upp|höra av|återkomma|lämna|fylla i|ansöka|söka|kolla|kontrollera|prata|träffa|ordna|skriva|uppdatera|förbereda|fixa|besöka|ta kontakt|sms:a|messa|påminna|gå igenom|hämta|registrera|anmäla'

const LOFTE = [
  re(`(?:ska|skall|lovar|lovade|lovat|kommer att)(?:\\s+[\\p{L}:]+){0,4}?\\s+(?:${VERB})`),
  re('ringer|mejlar|mailar|skickar|kontaktar|bokar|återkommer|följer upp|hör av (?:mig|sig)'),
]

const TVEKSAMT = re(
  'inte|ej|aldrig|kanske|eventuellt|ev|försöka|försöker|eller|skulle|funderar|ifall|beroende|preliminärt|om möjligt|se om|om (?:hon|han|hen|de|det|den|du|vi|jag|arbetsgivaren|inget|någon)|glömde|missade|avbokat|avbokad|inställt|inställd',
)

const VECKODAG = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag']
const DAG = VECKODAG.join('|')
const MANAD = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december']
const MANAD_RE = `${MANAD.join('|')}|jan|feb|mar|apr|jun|jul|aug|sept|sep|okt|nov|dec`

/** Uttryck som gör datumet osäkert: då blir det inget förslag alls. */
const OSAKERT_DATUM = re(
  `nästa (?:${DAG})|i (?:${DAG})s|förra|(?:före|innan|efter|från|fr\\.o\\.m|tidigast)(?: (?:på|den))? (?:${DAG}|nästa|\\d{1,2}|i morgon|imorgon)|vecka \\d+|v\\. ?\\d+|om (?:en|ett|två|tre|fyra|\\d+) (?:dag|dagar|vecka|veckor|månad|månader)|nästa månad|i slutet av|i början av`,
)

/** Längre fram än så är troligen ett datum i det förflutna — hoppa över. */
const MAX_DAGAR_FRAM = 180

function datumFor(ar: number, manad: number, dag: number): string | null {
  const d = new Date(ar, manad - 1, dag)
  return d.getMonth() === manad - 1 && d.getDate() === dag ? formatLocalDate(d) : null
}

function kommandeDatum(anteckning: Date, manad: number, dag: number, ar?: number): string | null {
  const bas = formatLocalDate(anteckning)
  const max = addDays(bas, MAX_DAGAR_FRAM)
  const kandidater = ar
    ? [datumFor(ar, manad, dag)]
    : [datumFor(anteckning.getFullYear(), manad, dag), datumFor(anteckning.getFullYear() + 1, manad, dag)]
  return kandidater.find((k): k is string => !!k && k >= bas && k <= max) ?? null
}

const veckodag = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d).getDay()
}

interface Tid { datum: string; uttryck: string }

/** Exakt ett datum ur satsen, annars null. */
function datumISats(sats: string, anteckning: Date, relativa: boolean): Tid | null {
  if (OSAKERT_DATUM.test(sats)) { OSAKERT_DATUM.lastIndex = 0; return null }
  OSAKERT_DATUM.lastIndex = 0

  const bas = formatLocalDate(anteckning)
  const fasta: Tid[] = []
  let ogiltigt = false

  for (const m of sats.matchAll(re(`(?:den )?(\\d{1,2})(?::e)? (${MANAD_RE})(?: (\\d{4}))?`))) {
    const namn = m[2].toLowerCase()
    const manad = MANAD.findIndex((x) => x.startsWith(namn.slice(0, 3))) + 1
    const datum = kommandeDatum(anteckning, manad, Number(m[1]), m[3] ? Number(m[3]) : undefined)
    if (datum) fasta.push({ datum, uttryck: m[0] })
    else ogiltigt = true
  }

  // 14/1 — men inte "1/2 dag", "3/4 tid" eller "24/7".
  const siffror = new RegExp(`(?<![\\p{L}\\p{N}/.,-])((?:den |senast |på |(?:${DAG}) )?)(\\d{1,2})/(\\d{1,2})(?![\\p{N}/]|[.,]\\p{N})`, 'giu')
  for (const m of sats.matchAll(siffror)) {
    const [hela, forord, d, man] = m
    const efter = sats.slice((m.index ?? 0) + hela.length)
    if (/^\s*(?:tid|dag|dags|del|av|procent|%)/iu.test(efter)) continue
    if (Number(d) === 24 && Number(man) === 7) continue
    if (!forord && Number(d) < Number(man) && Number(man) <= 4) continue // ser ut som en andel
    const datum = kommandeDatum(anteckning, Number(man), Number(d))
    if (datum) fasta.push({ datum, uttryck: hela.trim() })
    else ogiltigt = true
  }
  if (ogiltigt) return null

  const relativ: Tid[] = []
  const nasta = re('(?:i )?nästa vecka').exec(sats)
  const dagar = [...sats.matchAll(re(nasta ? `(?:(?:på|senast) )?(${DAG})(?:en)?` : `(?:på|senast(?: på)?) (${DAG})(?:en)?`))]

  if (fasta.length) {
    // En veckodag får bara stå precis före sitt datum ("torsdag den 14/1") och
    // måste då stämma. Står den för sig är det två tider: inget förslag.
    if (nasta) return null
    for (const m of sats.matchAll(re(`(${DAG})(?:en)?`))) {
      const efter = sats.slice((m.index ?? 0) + m[0].length).replace(/^\s+(?:den )?/iu, '')
      const intill = fasta.find((f) => efter.startsWith(f.uttryck.replace(/^(?:den|senast|på|\p{L}+dag) /iu, '')))
      if (!intill || veckodag(intill.datum) !== VECKODAG.indexOf(m[1].toLowerCase())) return null
    }
  } else {
    for (const m of sats.matchAll(re('i ?dag'))) relativ.push({ datum: bas, uttryck: m[0] })
    for (const m of sats.matchAll(re('i ?morgon|i morron'))) relativ.push({ datum: addDays(bas, 1), uttryck: m[0] })
    for (const m of sats.matchAll(re('i ?övermorgon'))) relativ.push({ datum: addDays(bas, 2), uttryck: m[0] })

    const nastaMandag = addDays(veckansMandag(bas), 7)
    for (const m of dagar) {
      const mal = VECKODAG.indexOf(m[1].toLowerCase())
      if (nasta) {
        relativ.push({ datum: addDays(nastaMandag, (mal + 6) % 7), uttryck: `${m[0]} ${nasta[0]}` })
      } else {
        const diff = (mal - anteckning.getDay() + 7) % 7
        // "på torsdag" skrivet en torsdag kan betyda i dag eller om en vecka.
        if (diff === 0) return null
        relativ.push({ datum: addDays(bas, diff), uttryck: m[0] })
      }
    }
    if (nasta && dagar.length === 0) relativ.push({ datum: nastaMandag, uttryck: nasta[0] })
    if (!relativa && relativ.length) return null
  }

  const alla = fasta.length ? fasta : relativ
  return new Set(alla.map((t) => t.datum)).size === 1 ? alla[0] : null
}

const traffar = (r: RegExp, s: string) => {
  r.lastIndex = 0
  const ja = r.test(s)
  r.lastIndex = 0
  return ja
}

/**
 * @param anteckning dagen texten räknas från.
 * @param relativa false när det är oklart vilken dag texten skrevs (journalförd
 *   i efterhand eller ändrad senare) — då räknas bara datum som står utskrivna.
 */
export function hittaLoften(text: string, anteckning: Date, relativa = true): Loft[] {
  const ut: Loft[] = []
  for (const mening of text.split(/(?<=[.!?])\s+(?=\p{Lu})|\n+/u).map((m) => m.trim())) {
    if (!mening || mening.endsWith('?') || traffar(TVEKSAMT, mening)) continue
    for (const sats of mening.split(/[;,]| men /)) {
      if (!LOFTE.some((l) => traffar(l, sats))) continue
      const tid = datumISats(sats, anteckning, relativa)
      if (tid && !ut.some((l) => l.datum === tid.datum && l.mening === mening)) ut.push({ mening, ...tid })
    }
  }
  return ut
}
