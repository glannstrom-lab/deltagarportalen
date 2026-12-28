/**
 * Begrepp ur regelverk som inte längre gäller, på svenska och engelska.
 *
 * Delas av grinden `src/test/guides-avskaffade-regler.test.ts` (körs i CI) och
 * `scripts/granska-nya-artiklar.cjs` (körs före en ny omgång).
 *
 * Lägg till en rad när en regeländring upptäcks, med datum och källa. Ett
 * begrepp får bara stå i ett avsnitt som självt säger att det är gammalt.
 * Listan håller fynd rättade. Den hittar inga nya.
 *
 * `stycke: true` prövar hela stycket (mellan två tomrader) i stället för en
 * mening, för regler vars sammanhang och förklaring står i grannmeningen.
 */

const GAMMAL_SV =
  /inte längre|finns inte kvar|gällde tidigare|tidigare gällde|det äldre|de äldre|den äldre|före reformen|avskaffa|upphör|ersatt(?:es|s)? av|har ersatts/i
const GAMMAL_EN =
  /no longer|used to|previous(?:ly)?|\bolder\b|\bold (?:term|word|rules)|before the reform|abolished|replaced/i

const REGLER = {
  sv: [
    {
      // "arbetsvillkor" som anställningsvillkor är levande svenska, därför
      // krävs a-kassans sammanhang i samma mening.
      id: 'arbetsvillkor',
      monster:
        /arbetsvillkoret|(?=[^]*\b(?:a-kassa\w*|ersättning\w*|arbetslöshetsersättning|medlemskap\w*|Alfa-kassan)\b)[^]*\barbetsvillkor/i,
      vad: 'arbetsvillkoret — ersatt av inkomstvillkoret 2025-10-01 (iaf.se)',
    },
    {
      // "Aktivitetsstöd med grundbelopp" är Försäkringskassans gällande namn.
      id: 'grundbelopp',
      monster: /grundersättning|grundförsäkring|(?<!aktivitetsstöd med (?:ett )?)grundbelopp/i,
      vad: 'grundersättning/grundbelopp i a-kassan — all ersättning är inkomstbaserad sedan 2025-10-01 (iaf.se)',
    },
    {
      id: 'kassakort',
      monster: /kassakort/i,
      vad: 'kassakort — ersättning söks per månad sedan 2025-10-01 (iaf.se)',
    },
    {
      id: 'lonegaranti',
      monster:
        /länsstyrelsen (?:betalar|som betalar)(?![^.]{0,15}\binte\b)[^.]{0,40}lönegaranti|lönegaranti[^.]{0,60}betalas ut av länsstyrelsen/i,
      vad: 'länsstyrelsen betalar lönegaranti — Skatteverket tog över 2025-02-01 (skatteverket.se)',
    },
    {
      id: 'allman-visstid',
      stycke: true,
      monster: /allm[aä]n(?:na)? visstid/i,
      gammal: /inte längre|ersatt(?:es|s)? av|ersatte|det gamla (?:ordet|begreppet)|det äldre|tidigare/i,
      vad: 'allmän visstid — ersatt av särskild visstid 2022 (LAS 5 §, SFS 2022:835)',
    },
    {
      id: 'karensdag-sjuklon',
      stycke: true,
      // Också "sjuklön (dag 2–14)": sjuklönen räknas från första dagen.
      monster: /^(?=[^]*karensdag\b)(?=[^]*(?:sjuklön|ingen lön|arbetsgivar))|sjuklön[^]{0,80}\bdag 2\s*[–-]\s*14/i,
      vad: 'karensdag för sjuklön — ersatt av karensavdrag 2019 (sjuklönelagen 6 §)',
    },
    {
      id: 'saklig-grund',
      monster: /\bsaklig grund\b/i,
      vad: '"saklig grund" — LAS säger "sakliga skäl" sedan 2022',
    },
    {
      id: 'avvecklat-stod',
      // Bara när stödet beskrivs som något man kan få. Artiklarna som berättar
      // att det är avvecklat ska kunna nämna det.
      monster: /(?:ansök\w*|du kan få|kan du få|beviljar|erbjuder|anvisar)[^.]{0,60}(?:extratjänst|studiestartsstöd)/i,
      gammal: /\binte\b|\binga\b|slutat|avvecklat|tidigare|hänt med/i,
      vad: 'extratjänst/studiestartsstöd — avvecklade (arbetsformedlingen.se, csn.se)',
    },
  ],
  en: [
    {
      id: 'arbetsvillkor',
      monster:
        /(?=[^]*\b(?:a-kassa|benefit|unemployment|membership)\w*)[^]*\bwork (?:condition|requirement)s?\b/i,
      vad: 'work condition in unemployment insurance — replaced by the income condition 2025-10-01',
    },
    {
      id: 'grundbelopp',
      monster: /grundersättning|(?<!activity support with (?:a |the )?)basic (?:amount|benefit|insurance)/i,
      vad: 'basic amount/benefit in a-kassa — all benefit is income-based since 2025-10-01',
    },
    {
      id: 'kassakort',
      stycke: true,
      monster:
        /kassakort|^(?=[^]*(?:a-kassa|benefit|unemploy))[^]*(?:time[ -]?reports?\b|time[ -]?sheets?\b)/i,
      vad: 'time report/kassakort — a-kassa benefit is applied for per month since 2025-10-01',
    },
    {
      id: 'lonegaranti',
      monster: /county administrative boards? (?:pays?|pays? out)\b[^.]{0,40}wage guarantee/i,
      vad: 'county administrative board pays the wage guarantee — Skatteverket since 2025-02-01',
    },
    {
      id: 'allman-visstid',
      stycke: true,
      monster: /general fixed[- ]term|allm[aä]n visstid/i,
      vad: 'general fixed-term employment — replaced by special fixed-term employment 2022',
    },
    {
      id: 'karensdag-sjuklon',
      stycke: true,
      monster:
        /^(?=[^]*(?:karensdag\b|\bwaiting day\b(?!s)))(?=[^]*(?:no pay|sick pay|sjuklön|employer))|sick pay[^]{0,80}\bdays 2\s*[–-]\s*14/i,
      vad: 'unpaid waiting day for sick pay — replaced by karensavdrag 2019',
    },
    {
      id: 'saklig-grund',
      monster: /\bsaklig grund\b|\bjust cause\b/i,
      vad: '"saklig grund"/"just cause" — the law says "sakliga skäl" (objective grounds) since 2022',
    },
    {
      id: 'avvecklat-stod',
      monster: /(?:apply for|you can get|can you get|offers)[^.]{0,60}(?:extratjänst|studiestartsstöd|study start(?:-up)? (?:support|grant))/i,
      gammal: /\bnot?\b|stopped|discontinued|previous|former|happened to/i,
      vad: 'extra services / study start support — discontinued',
    },
  ],
}

function delar(text, stycke) {
  const t = String(text ?? '').replace(/\r\n/g, '\n')
  return t
    .split(stycke ? /\n\s*\n/ : /(?<=[.!?])\s+|\n+/)
    .map((m) => m.trim())
    .filter(Boolean)
}

/** @returns {{id: string, vad: string, citat: string}[]} */
function hittaAvskaffatDetalj(text, sprak = 'sv') {
  const standard = sprak === 'en' ? GAMMAL_EN : GAMMAL_SV
  const fynd = []
  for (const { id, monster, vad, stycke, gammal } of REGLER[sprak]) {
    for (const del of delar(text, stycke)) {
      // En rubrik som ställer frågan påstår ingenting.
      if (/^#{1,6} [^\n]*\?$/.test(del)) continue
      if (monster.test(del) && !(gammal ?? standard).test(del)) {
        fynd.push({ id, vad, citat: del.slice(0, 140) })
      }
    }
  }
  return fynd
}

/** Alla textfält i en artikelrad: brödtext, ingress, titel, checklista, knappar. */
function falten(artikel, sprak) {
  if (sprak === 'en') {
    return { title_en: artikel.title_en, summary_en: artikel.summary_en, content_en: artikel.content_en }
  }
  const lista = (v, nyckel) => (Array.isArray(v) ? v.map((p) => p?.[nyckel] ?? '').join('\n\n') : '')
  return {
    title: artikel.title,
    summary: artikel.summary,
    content: artikel.content,
    checklist: lista(artikel.checklist, 'text'),
    actions: lista(artikel.actions, 'label'),
  }
}

module.exports = { REGLER, hittaAvskaffatDetalj, falten }
