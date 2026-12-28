/**
 * AIX18: fasta frågor inför en uppföljning på en plats, valda med regler ur
 * platsens egna uppgifter. Ingen modell är inblandad (AI på deltagardata är
 * spärrad tills A2 är besvarad).
 *
 * Frågorna gäller arbetsuppgifter och stöd. Ingen fråga får gälla hälsa,
 * diagnos eller mående — vaktat av uppfoljningsfragor.test.ts.
 *
 * Alltid sex till åtta frågor.
 */
import type { PlaceringTyp, PlaceringUppfoljning } from '@/services/placeringarApi'

export type Uppfoljningsperiod = 'tidig' | '3man' | '6man'
export type Kundtyp = 'kommun' | 'leverantor' | null

export interface FrageUnderlag {
  typ: PlaceringTyp
  timmarPerVecka: number | null
  kanTrappasUpp: boolean
  vecka: number
  /** Genomförda uppföljningar på platsen. `null` = kunde inte hämtas. */
  tidigare: ReadonlyArray<Pick<PlaceringUppfoljning, 'week_number' | 'is_completed' | 'next_step'>> | null
  /** `null` = kundtypen är okänd eller blandad — då ställs ingen kundtypsfråga. */
  kundtyp: Kundtyp
}

export interface Fraga {
  id: string
  text: string
}

/** Milstolparna vecka 12 och 24 motsvarar tre och sex månader. */
export function periodForVecka(vecka: number): Uppfoljningsperiod {
  if (vecka >= 20) return '6man'
  if (vecka >= 11) return '3man'
  return 'tidig'
}

export const PERIOD_ETIKETT: Record<Uppfoljningsperiod, string> = {
  tidig: 'Uppföljning under de första månaderna',
  '3man': '3-månadersuppföljning',
  '6man': '6-månadersuppföljning',
}

const TYPFRAGA: Record<PlaceringTyp, string> = {
  praktik: 'Vad har deltagaren lärt sig om yrket hittills?',
  arbetstraning: 'Hur fungerar rutinerna, till exempel tider, instruktioner och att be om hjälp?',
  arbetsprovning: 'Vilka arbetsuppgifter har prövats, och vad återstår att pröva?',
  subventionerad_anstallning: 'Vilket anställningsstöd gäller, och när behöver det ses över?',
}

const PERIODFRAGA: Record<Uppfoljningsperiod, string> = {
  tidig: 'Vad behöver ordnas så att de närmaste veckorna fungerar?',
  '3man': 'Vad ska ha hänt fram till sexmånadersuppföljningen?',
  '6man': 'Hur ser arbetsgivaren på fortsättningen efter den här perioden?',
}

function omfattningsfraga(timmar: number | null, kanTrappasUpp: boolean): string {
  if (timmar == null) return 'Hur många timmar i veckan arbetar deltagaren, och passar det uppgifterna?'
  const h = String(timmar).replace('.', ',')
  return kanTrappasUpp
    ? `Passar ${h} timmar i veckan, och är det dags att öka?`
    : `Passar ${h} timmar i veckan och arbetstiderna, eller behöver något ändras?`
}

export function uppfoljningsfragor(u: FrageUnderlag): Fraga[] {
  const fragor: Fraga[] = [
    { id: 'uppgifter', text: 'Vilka arbetsuppgifter gör deltagaren nu, och vilka går bra?' },
    { id: 'svart', text: 'Vilka arbetsuppgifter är svåra, och vad skulle underlätta?' },
    { id: 'stod', text: 'Vilket stöd och vilken handledning finns på arbetsplatsen, och räcker det?' },
    { id: 'typ', text: TYPFRAGA[u.typ] },
    { id: 'omfattning', text: omfattningsfraga(u.timmarPerVecka, u.kanTrappasUpp) },
  ]

  const genomforda = (u.tidigare ?? []).filter((r) => r.is_completed)
  if (genomforda.length > 0) {
    const senaste = genomforda.reduce((a, b) => (b.week_number > a.week_number ? b : a))
    const nasta = senaste.next_step?.trim()
    fragor.push({
      id: 'sedan-sist',
      text: nasta
        ? `Förra gången var nästa steg: "${nasta}". Hur har det gått?`
        : 'Vad har ändrats sedan förra uppföljningen?',
    })
  }

  if (u.kundtyp === 'kommun') {
    fragor.push({ id: 'kundtyp', text: 'Hur går platsen ihop med deltagarens övriga planerade aktiviteter?' })
  } else if (u.kundtyp === 'leverantor') {
    fragor.push({ id: 'kundtyp', text: 'Vad behöver uppdateras i den gemensamma planeringen?' })
  }

  fragor.push({ id: 'period', text: PERIODFRAGA[periodForVecka(u.vecka)] })
  return fragor
}

/** Journaltexten. Bara besvarade frågor tas med; utan svar blir det ingen post (`null`). */
export function uppfoljningsAnteckning(opts: {
  foretag: string
  datum: string
  vecka: number
  fragor: readonly Fraga[]
  svar: Readonly<Record<string, string>>
}): string | null {
  const besvarade = opts.fragor.flatMap((f) => {
    const svar = opts.svar[f.id]?.trim()
    return svar ? [`${f.text}\n${svar}`] : []
  })
  if (besvarade.length === 0) return null
  return [`Uppföljning på ${opts.foretag} ${opts.datum}, vecka ${opts.vecka}.`, ...besvarade].join('\n\n')
}
