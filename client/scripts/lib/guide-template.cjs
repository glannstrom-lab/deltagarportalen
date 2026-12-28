/**
 * HTML-mallen för guidesidorna.  (spår K2, 2026-08-05)
 *
 * Sidorna är INGÅNGSPORTAR till Jobin, inte artikelkopior (beslut Mikael
 * 2026-08-05). Strukturen är därför byggd för att leda vidare:
 *   topbar-CTA → hero med löfte → tidig verktygsruta → innehållet →
 *   verktygskort → avslutande CTA → relaterade guider
 *
 * Två saker den medvetet INTE gör:
 *   - Ingen påhittad statistik, inga uppdiktade omdömen. Innehållet vänder
 *     sig till människor i utsatt läge; falska siffror vore både fel och en
 *     Helpful-Content-risk.
 *   - Ingen skrikig reklamröst. DESIGN.md §2 slår fast "lugn vän", aldrig
 *     prestationsspråk mot deltagare. Säljande STRUKTUR, portalens RÖST.
 *
 * Tekniskt: självbärande HTML, ingen JS, inga externa anrop (CSP:n tillåter
 * dem inte ändå). Ljust och mörkt läge via prefers-color-scheme, tokens
 * hämtade ur src/styles/tokens.css (info/sky = Resurser-hubben).
 */

const { markdownToHtml, markdownToPlain, renderInline, escapeHtml } = require('./markdown.cjs')
const { hittaKlipp } = require('./upplasning.cjs')
// KG3: en delningsbild per kategori/sidtyp i stället för samma på alla sidor.
const { ogBildFor } = require('./og-bild.cjs')
const { guidebildHtml, GUIDEBILD_CSS } = require('./guidebild.cjs')
const { SITE, TOOLS, KATEGORI_NAMN, KATEGORIER, kategoriUrl, appUrl, verktygFor, guideUrl } =
  require('./guides.cjs')
// FN19: samma lista som appen (src/i18n/skyddadeNamn.ts) — datan bor i JSON.
const SKYDDADE = require('../../src/i18n/skyddadeNamn.json')

const CSS = `
:root{
  --bg:#fff;--fg:#2C2C2A;--muted:#6A6864;--line:#DDD9D0;--soft:#F5F4F0;
  --c-bg:#ECF4FA;--c-accent:#C8DEEF;--c-solid:#266DA0;--c-text:#1F5985;
}
@media (prefers-color-scheme:dark){
  :root{--bg:#1a1917;--fg:#EDEBE6;--muted:#A9A69F;--line:#3A3833;--soft:#232220;
    --c-bg:#112536;--c-accent:#2A4F70;--c-solid:#6EB1E0;--c-text:#B5D8F0;}
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);
  font:400 1.0625rem/1.7 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;}
.wrap{max-width:44rem;margin:0 auto;padding:0 1.25rem}
a{color:var(--c-solid)}
img{max-width:100%;height:auto}

.topbar{border-bottom:1px solid var(--line);background:var(--bg);position:sticky;top:0;z-index:5}
.topbar .wrap{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding-block:.75rem}
.brand{font-weight:700;font-size:1.1rem;color:var(--fg);text-decoration:none;letter-spacing:-.01em}
.btn{display:inline-block;background:var(--c-solid);color:#fff;text-decoration:none;
  padding:.7rem 1.15rem;border-radius:.6rem;font-weight:600;font-size:.95rem;line-height:1.2;
  border:2px solid transparent}
.btn:hover{filter:brightness(1.08)}
.btn:focus-visible,a:focus-visible{outline:3px solid var(--c-solid);outline-offset:2px}
.btn-ghost{background:transparent;color:var(--c-solid);border-color:var(--c-accent)}
.btn-sm{padding:.5rem .9rem;font-size:.875rem}

/* K18: femsekundersfrågan. Dämpad — den ska svara, inte konkurrera med h1. */
.vadardethar{background:var(--soft);border-bottom:1px solid var(--line)}
.vadardethar p{margin:0;padding-block:.7rem;font-size:.9rem;color:var(--muted);line-height:1.55}
.vadardethar a{color:var(--c-solid);white-space:nowrap}

/* BF1: krisstöd. Dämpat med flit — de allra flesta som läser en CV-guide är
   inte i kris, och en larmande röd banderoll på 165 sidor hade varit fel ton
   enligt DESIGN.md §2. Men numren står ALLTID synliga, aldrig bakom en
   utfällning: den som behöver dem ska inte behöva klicka. */
.krisstod{border-top:1px solid var(--line);background:var(--soft)}
.krisstod .wrap{padding-block:1.1rem}
.krisstod p{margin:0;font-size:.9rem;line-height:1.7;color:var(--muted)}
.krisstod strong{color:var(--fg)}
.krisstod a{color:var(--c-solid);white-space:nowrap;font-weight:600}
.krisstod .num{font-variant-numeric:tabular-nums}

/* K17: uppläsning. Ligger hidden tills skriptet sett att API:et finns. */
.lyssna{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem;margin:0 0 1.75rem}
.lyssna-status{margin:0;font-size:.875rem;color:var(--muted);flex-basis:100%}
.lyssna-status:empty{display:none}

.hero{background:var(--c-bg);border-bottom:1px solid var(--c-accent);padding:2.5rem 0 2.25rem}${GUIDEBILD_CSS}
.crumb{font-size:.85rem;color:var(--c-text);margin-bottom:.9rem}
.crumb a{color:var(--c-text)}
h1{font-size:clamp(1.75rem,5vw,2.4rem);line-height:1.2;margin:0 0 .75rem;letter-spacing:-.02em}
.lead{font-size:1.15rem;color:var(--fg);margin:0 0 1.25rem;opacity:.9}
.facts{display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:1.5rem;font-size:.85rem}
.chip{background:var(--bg);border:1px solid var(--c-accent);color:var(--c-text);
  padding:.25rem .7rem;border-radius:999px}

main{padding:2.25rem 0 1rem}
h2{font-size:1.45rem;line-height:1.3;margin:2.25rem 0 .75rem;letter-spacing:-.01em}
h3{font-size:1.15rem;margin:1.75rem 0 .5rem}
h4{font-size:1.02rem;margin:1.25rem 0 .5rem}
p{margin:0 0 1.1rem}
ul,ol{margin:0 0 1.2rem;padding-left:1.4rem}
li{margin-bottom:.45rem}
blockquote{margin:1.5rem 0;padding:.25rem 0 .25rem 1.1rem;border-left:4px solid var(--c-solid);
  color:var(--muted);font-style:italic}
code{background:var(--soft);padding:.1rem .35rem;border-radius:.25rem;font-size:.9em}
pre{background:var(--soft);padding:1rem;border-radius:.6rem;overflow-x:auto}
pre code{background:none;padding:0}
.table-wrap{overflow-x:auto;margin:0 0 1.4rem;border:1px solid var(--line);border-radius:.6rem}
table{border-collapse:collapse;width:100%;font-size:.95rem}
th,td{padding:.6rem .8rem;text-align:left;border-bottom:1px solid var(--line)}
th{background:var(--soft);font-weight:600}
tr:last-child td{border-bottom:none}

.cta{background:var(--c-bg);border:1px solid var(--c-accent);border-radius:.9rem;
  padding:1.4rem 1.35rem;margin:2rem 0}
.cta h2,.cta h3{margin-top:0}
.cta p{margin-bottom:1rem;color:var(--fg)}
.cta-early{margin:0 0 2rem}
.tools{display:grid;gap:.85rem;margin:1.25rem 0 0}
@media(min-width:34rem){.tools{grid-template-columns:1fr 1fr}}
.tool{display:block;background:var(--bg);border:1px solid var(--c-accent);border-radius:.7rem;
  padding:1rem 1.1rem;text-decoration:none;color:var(--fg)}
.tool:hover{border-color:var(--c-solid)}
.tool strong{display:block;color:var(--c-solid);margin-bottom:.25rem;font-size:1rem}
.tool span{font-size:.9rem;color:var(--muted);line-height:1.5}

.checklist{list-style:none;padding:0}
.checklist li{padding-left:1.9rem;position:relative}
.checklist li::before{content:"";position:absolute;left:0;top:.45rem;width:1.05rem;height:1.05rem;
  border:2px solid var(--c-solid);border-radius:.25rem}

/* B2B-invit på en guidesida. Dämpad, aldrig en knapp: raden står i en text
   som någon läser för att hon är arbetslös, och den är riktad till någon
   annan. Den ska gå att hoppa över utan ansträngning och vara omöjlig att
   missa för den som den faktiskt gäller. */
.b2binvit{margin:2rem 0 0;padding:.85rem 1.05rem;background:var(--soft);
  border-left:3px solid var(--c-accent);border-radius:0 .5rem .5rem 0;
  font-size:.95rem;line-height:1.55;color:var(--muted)}
.b2binvit a{font-weight:600}

.related{border-top:1px solid var(--line);margin-top:2.5rem;padding-top:1.75rem}
.related ul{list-style:none;padding:0;margin:0}
.related li{margin-bottom:1rem}
.related a{font-weight:600;text-decoration-thickness:1px;text-underline-offset:2px}
.related .meta{display:block;color:var(--muted);font-size:.9rem;line-height:1.5;margin-top:.15rem}
.related .intro{color:var(--muted);font-size:.95rem;margin:-.25rem 0 1.1rem}

footer{border-top:1px solid var(--line);margin-top:3rem;padding:1.75rem 0 2.5rem;
  font-size:.9rem;color:var(--muted)}
footer a{color:var(--muted)}
.footer-projects{margin-top:1.25rem;padding-top:1.25rem;border-top:1px solid var(--line)}
.footer-projects h2{font-size:.95rem;margin:0 0 .6rem;color:var(--fg)}
.footer-projects ul{list-style:none;padding:0;margin:0;display:grid;gap:.35rem}
.fp-d{color:var(--muted)}
.datum,.kontonot{font-size:.9rem;color:var(--muted);margin:.5rem 0 0}
.datum{margin:0 0 1.25rem}
.fler ul{display:grid;gap:.5rem}
.fler li{margin:0}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
  clip:rect(0 0 0 0);white-space:nowrap;border:0}
/* F18 (2026-08-09): skip-länken fanns men blev ALDRIG synlig — .sr-only saknade
   :focus-regel, så clip:rect(0 0 0 0) satt kvar även med fokus. Samma bugg som i
   appens accessibility.css, andra instansen. WCAG 2.4.1 kräver att bypass-länken
   går att se när den fokuseras; en osynlig skip-länk hjälper bara skärmläsare. */
.sr-only:focus{position:fixed;top:0;left:0;z-index:9999;width:auto;height:auto;
  margin:0;padding:12px 20px;overflow:visible;clip:auto;white-space:normal;
  background:var(--c-solid,#266DA0);color:#fff;font-weight:600;
  border-radius:0 0 8px 0;outline:2px solid #fff;outline-offset:-4px}
`

const SVARIGHET = {
  'easy-swedish': 'Lätt svenska',
  easy: 'Lätt att läsa',
  medium: 'Normal',
  detailed: 'Fördjupning',
}

function verktygskort(routes) {
  return routes
    .map((r) => {
      const t = TOOLS[r]
      return `<a class="tool" href="${verktygsLank(r)}"><strong>${escapeHtml(t.namn)}</strong><span>${escapeHtml(t.text)}</span></a>`
    })
    .join('')
}

/**
 * "Vad är det här?" överst på guidesidorna.  (spår K18, 2026-08-12)
 *
 * En besökare landar mitt i en ATS-guide från en sökning och vet inte vad
 * Jobin är. Sidhuvudet säger "Jobin" men aldrig vad det betyder — och
 * femsekundersfrågan ställs här, inte på startsidan hon aldrig ser.
 *
 * Varje påstående är kontrollerat: verktygen är kostnadsfria (content/tools.json,
 * verifierat mot koden i K6), registreringen är öppen utan inbjudningskod
 * (Register.tsx), och guiderna går att läsa utan konto (de här sidorna är
 * statiska och publika). Inga användarsiffror, inga omdömen.
 */
function vadArDetHar({ lattlast = false } = {}) {
  // På en lättläst sida måste ÄVEN den här raden vara lättläst — annars
  // motsäger banderollen texten den sitter ovanför. Korta meningar, en tanke
  // per mening, inga inskjutna bisatser.
  const text = lattlast
    ? `Det här är <strong>Jobin</strong>. Jobin är en gratis sida för dig som söker jobb.
    Du kan läsa alla texter utan att skapa konto. <a href="/verktyg/">Se vad du kan göra här</a>`
    : // Formuleras så att den stämmer på ALLA sidtyper. "Det här är en guide
      // från Jobin" var fel på ämnessidorna, som inte är guider.
      `<strong>Jobin</strong> är en kostnadsfri portal för dig som söker jobb i Sverige.
    Du kan läsa alla guider utan konto. <a href="/verktyg/">Se vad portalen gör</a>`

  return `<div class="vadardethar">
  <div class="wrap">
    <p>${text}</p>
  </div>
</div>`
}

/**
 * Krisstöd.  (BF1, genomgången 2026-08-17)
 *
 * Portalen visar `CrisisSupport` i TopBar, BottomBar och Layout — alltså på
 * varje inloggad sida — och kommentaren där säger uttryckligen att den behålls
 * i fokusläge när allt annat döljs, "för tillgänglighet". De 165 publika
 * sidorna hade den inte: 10 av 162 nämnde ett kristelefonnummer, och bara för
 * att just den artikelns brödtext råkade göra det.
 *
 * Det är fel väg runt. De publika sidorna är de som en person i djup
 * arbetslöshetsstress hittar via Google *innan* hon någonsin loggar in — alltså
 * innan komponenten ovan har laddats en enda gång.
 *
 * Tre val värda att motivera:
 *
 * 1. **Numren står synliga, inte bakom en `<details>`.** En utfällning hade
 *    varit prydligare, men den som behöver numret ska inte behöva klicka. Det
 *    kostar en rad på 165 sidor; det är billigt.
 * 2. **Tonen är dämpad, inte larmande.** De allra flesta som läser en CV-guide
 *    är inte i kris. En röd banderoll överst hade brutit mot DESIGN.md §2 och
 *    gjort att den som *är* i kris slutar se den. Den ligger sist på sidan,
 *    i fotens grå, som en självklarhet snarare än ett larm.
 * 3. **Källan är `CrisisSupport.tsx`.** Numren nedan är samma som komponentens
 *    `crisisResourceDefs` (901 01 urgent, 1177 vård, 112 akut). De kan glida
 *    isär — därför står det utskrivet här var förlagan finns, och `guides.test`
 *    asserterar att blocket finns på varje sidtyp.
 *
 * Lättläst-varianten följer samma regel som `vadArDetHar`: en tanke per mening,
 * inga inskjutna bisatser. Att beskriva krishjälp i krånglig text vore en
 * motsägelse just för den grupp som behöver den mest.
 */
const PROJEKT_BLOCK = '<nav class="footer-projects" aria-label="Andra projekt av Glänne &amp; Söner"><h2>Andra projekt av Glänne &amp; Söner</h2><ul><li><a href="https://glannstrom.se">Glänne &amp; Söner</a> <span class="fp-d">föreläsningar, coachning och AI-konsultation</span></li><li><a href="https://coachonline.se">CoachOnline</a> <span class="fp-d">guider om psykisk hälsa och coaching</span></li><li><a href="https://nyheterai.se">Nyheter AI</a> <span class="fp-d">AI-nyheter och verktygsjämförelser på svenska</span></li><li><a href="https://teorikollen.se">Teorikollen</a> <span class="fp-d">öva körkortsteori gratis</span></li><li><a href="https://minstart.se">Minstart</a> <span class="fp-d">personlig startsida, likadan på alla enheter</span></li><li><a href="https://livsteam.se">Livsteam</a> <span class="fp-d">ditt eget team av AI-coacher</span></li><li><a href="https://mittaiteam.se">Mitt AI-team</a> <span class="fp-d">ett AI-team för ditt företag</span></li><li><a href="https://comdira.com">Comdira</a> <span class="fp-d">personlig utveckling</span></li><li><a href="https://zenmanus.com">Bläck</a> <span class="fp-d">skrivassistent</span></li><li><a href="https://travsim.se">Travsim</a> <span class="fp-d">driv ett travstall genom travåret</span></li></ul></nav>'

function krisstod({ lattlast = false } = {}) {
  const text = lattlast
    ? `<strong>Mår du dåligt?</strong> Du kan alltid ringa och prata med någon.
    Det är gratis. Du behöver inte säga vem du är.
    Självmordslinjen: <a class="num" href="tel:90101">901 01</a>, dygnet runt.
    Sjukvården: <a class="num" href="tel:1177">1177</a>.
    Vid fara: ring <a class="num" href="tel:112">112</a>.`
    : `<strong>Mår du dåligt?</strong> Du behöver inte vara i akut kris för att ringa,
    och du kan vara anonym.
    Självmordslinjen <a class="num" href="tel:90101">901 01</a> svarar dygnet runt.
    Sjukvårdsrådgivningen når du på <a class="num" href="tel:1177">1177</a>.
    Är det fara för liv — ring <a class="num" href="tel:112">112</a>.`

  return `<aside class="krisstod" aria-label="Stöd om du mår dåligt">
  <div class="wrap">
    <p>${text}</p>
  </div>
</aside>`
}

/**
 * Uppläsningsknapp.  (spår K17, 2026-08-12)
 *
 * För lättläst-nischen är uppläsning inte en extrafunktion utan poängen, och
 * `SpeechSynthesis` finns i webbläsaren — noll bandbredd, noll beroenden, och
 * inget som bryter mot sidornas "fungerar utan externa resurser".
 *
 * Progressiv förbättring: knappen ligger `hidden` i HTML:en och visas först
 * när skriptet konstaterat att API:et finns. Utan JS ser besökaren inte en
 * knapp som ändå inte hade gjort något.
 *
 * Skriptet är inline. Det fungerar eftersom CSP:n innehåller 'unsafe-inline'
 * (kontrollerat i prod-headern 2026-08-12) — hade den haft nonce eller hash
 * krävts, hade knappen varit död utan att något larmat.
 *
 * Röstinställningarna matchar appens egen uppläsning (TextToSpeech.tsx):
 * sv-SE, rate 0.9.
 */
function lyssnaKnapp(a) {
  // AIX30: finns ett förinspelat klipp för exakt den här texten spelas det.
  const klipp = a && hittaKlipp(a.slug, a.content)
  return `<div class="lyssna" id="lyssna"${klipp ? ` data-klipp="${klipp.fil}"` : ''} hidden>
  <button type="button" id="lyssna-knapp" class="btn btn-sm">Lyssna på texten</button>
  <button type="button" id="lyssna-stopp" class="btn btn-sm btn-ghost" hidden>Stoppa</button>
  <p class="lyssna-status" role="status" aria-live="polite"></p>
</div>
<script src="/guider/${klipp ? 'lyssna-klipp' : 'lyssna'}.js" defer></script>`
}

/**
 * Sidtitel med varumärkessuffix — men bara när det får plats.  (SE3, 2026-08-17)
 *
 * Mätt före fixen: **48 av 162 guidetitlar passerade 60 tecken**, längst 80
 * ("Jobbsökning med funktionsnedsättning – rättigheter och strategier — Jobin").
 * Mallen la på `" — Jobin"` utan någon längdkontroll.
 *
 * Google klipper SERP-titeln runt den bredden. Det som föll bort var alltså
 * slutet — ofta just det ord som skiljer artikeln från sitt syskon (se SE1 och
 * SE2, där två sidor skiljs åt av "strategier" mot "stöd") — plus varumärket.
 * Resultatet blev det sämsta av två: sidan tappade både sin särskiljande del
 * OCH sitt namn.
 *
 * **Varför inte trunkera med `korta()`.** En titel som slutar på "…" ser trasig
 * ut i sökresultatet och hjälper ingen. Suffixet är i stället det som får stryka
 * på foten: "Jobin" är den minst informativa delen av titeln för någon som
 * söker på "a-kassa villkor", och en 62-teckenstitel utan varumärke slår en
 * 70-teckens som kapas mitt i ordet.
 *
 * Titlar som är för långa **även utan suffix** kan bara lösas redaktionellt.
 * Dem rapporterar bygget i stället för att tysta — se `prerender-guides.cjs`.
 */
const TITEL_MAX = 60
const VARUMARKE = ' — Jobin'

function sidtitel(titel) {
  const t = String(titel || '').trim()
  return t.length + VARUMARKE.length <= TITEL_MAX ? `${t}${VARUMARKE}` : t
}

/** Sant när titeln är för lång även utan varumärkessuffix — kräver omskrivning. */
function titelForLang(titel) {
  return String(titel || '').trim().length > TITEL_MAX
}

/** TT3: verktygen kräver konto, utom de i GAST nedan. Säg det vid knappen. */
const KONTO_NOT = '<p class="kontonot">Kräver gratis konto.</p>'

/**
 * TT3 (2026-12-28): verktyg som går att pröva utan konto har en egen ingång.
 * Uppgifterna bor i tools.json (gastRoute, gastNot), så att guidesidorna och
 * verktygssidan aldrig säger olika saker.
 */
const GAST = new Map(require('../../content/tools.json').verktyg.filter((t) => t.gastRoute).map((t) => [t.route, t]))
const verktygsLank = (route) => appUrl(GAST.get(route)?.gastRoute || route)
const kontoNotFor = (route) => (GAST.get(route)?.gastNot ? `<p class="kontonot">${escapeHtml(GAST.get(route).gastNot)}</p>` : KONTO_NOT)

const MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti',
  'september', 'oktober', 'november', 'december']

/** IH3: "17 december 2026" ur en tidsstämpel. Tom sträng utan underlag. */
function svensktDatum(stampel) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(stampel || ''))
  return m ? `${Number(m[3])} ${MANADER[Number(m[2]) - 1]} ${m[1]}` : ''
}

/** Kortar en text vid ordgräns, så att raden inte slutar mitt i ett ord. */
function korta(text, max) {
  const t = String(text || '').trim()
  if (t.length <= max) return t
  const kap = t.slice(0, max)
  const brytpunkt = kap.lastIndexOf(' ')
  return `${(brytpunkt > max * 0.6 ? kap.slice(0, brytpunkt) : kap).replace(/[\s,.;:–—-]+$/, '')}…`
}

/**
 * En post under "Läs vidare".
 *
 * Länktexten är ALLTID artikelns titel — aldrig "läs mer". Dels för att en
 * skärmläsare läser upp länklistan utan omgivande text, dels för att titeln är
 * den enda information som säger om det är värt orken att klicka. Sammanfattning
 * och lästid ligger utanför länken: de hjälper valet, men ska inte läsas upp som
 * en del av länknamnet.
 */
function relateradPost(r) {
  const detaljer = [
    r.summary ? escapeHtml(korta(r.summary, 105)) : '',
    r.reading_time ? `${r.reading_time} min` : '',
  ].filter(Boolean)

  return (
    `<li><a href="${guideUrl(r.slug)}">${escapeHtml(r.title)}</a>` +
    (detaljer.length ? `<span class="meta">${detaljer.join(' · ')}</span>` : '') +
    `</li>`
  )
}

/**
 * Brödtextens interna länkar skrivs som `/knowledge-base/article/<slug>` — det
 * är portalens rutt, och den fungerar bara bakom HashRouter. På en publik sida
 * landade samma länk på startsidan (rewrite → index.html utan hash): 73 av 272
 * guider tappade sin läsare så, och Google såg ingen länk mellan guiderna
 * (mätt 2026-09-21). En publicerad slug pekas om till sin guidesida; en
 * opublicerad förlorar länken men behåller texten — en länk till ingenstans är
 * värre än ingen länk.
 */
function publikaArtikellankar(html, publiceradeSlugs) {
  return html.replace(
    /<a href="\/knowledge-base\/article\/([a-z0-9-]+)\/?"[^>]*>([\s\S]*?)<\/a>/g,
    (_, slug, text) =>
      publiceradeSlugs.has(slug) ? `<a href="${guideUrl(slug)}">${text}</a>` : text
  )
}

/**
 * Brödtextens länkar till portalens verktyg (`/cv`, `/interview-simulator`) fungerar
 * inne i appen, men på en publik sida svarar servern med index.html och läsaren landar
 * på startsidan. Mätt 2026-11-04: 33 länkar i publicerade guider. Peka om dem till den
 * prerenderade verktygssidan. Rutten står i content/tools.json, så listan kan inte glida.
 */
const VERKTYGSRUTTER = new Map(
  require('../../content/tools.json').verktyg.map((v) => [v.route, `/verktyg/${v.slug}/`])
)

function publikaVerktygslankar(html) {
  return html.replace(/<a href="(\/[^"#?]*)"/g, (hel, rutt) => {
    let avkodad = rutt
    try { avkodad = decodeURI(rutt) } catch { /* behåll råvärdet */ }
    const mal = VERKTYGSRUTTER.get(avkodad)
    return mal ? `<a href="${mal}"` : hel
  })
}

/**
 * Markerar myndighetsnamn `translate="no"` så Chromes och Googles översättning
 * lämnar dem (FN19). Bara textnoder: allt mellan `<` och `>` rörs inte, och
 * innehållet i <code>, <script> och <style> hoppas över. Regeln är densamma som
 * `skyddadeNamnRegex()` i src/i18n/skyddadeNamn.ts; skyddadeNamn.test.ts håller
 * de två lika.
 */
const _escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const SKYDDAD_RE = new RegExp(
  '(?<![\\p{L}\\p{N}])(?:' +
    [
      ...SKYDDADE.namn.map((n) => `${_escRe(n)}(?:s|n|ns|en|ens|et|ets)?`),
      ...SKYDDADE.bojningar.map(_escRe),
    ].join('|') +
    ')(?![\\p{L}\\p{N}])',
  'giu'
)
function skyddaNamn(html) {
  let hoppa = 0
  return html
    .split(/(<[^>]*>)/)
    .map((del) => {
      if (del.startsWith('<')) {
        const m = /^<(\/?)(code|script|style)\b/i.exec(del)
        if (m) hoppa += m[1] ? -1 : 1
        return del
      }
      if (hoppa > 0) return del
      return del.replace(SKYDDAD_RE, (n) => `<span translate="no" class="notranslate">${n}</span>`)
    })
    .join('')
}

/**
 * @param {object} a artikel ur snapshoten
 * @param {object[]} relaterade artiklar som också är publicerade
 * @param {{slug:string,guideInvit:string,guideInvitLank:string}[]} [b2b]
 *   B2B-sidor som pekar på just den här guiden. Se b2bInviter() i
 *   prerender-guides.cjs — listan HÄRLEDS ur content/b2b.json, så en ny
 *   B2B-sida får sin invit utan att någon rör den här filen.
 * @param {Set<string>} [publiceradeSlugs] alla publicerade slugs — styr vilka
 *   artikellänkar i brödtexten som får en publik adress.
 * @param {object[]} [fler] IH1: fler guider i ämnet, se byggAmneslankar() i related.cjs.
 */
function renderGuide(a, relaterade, b2b = [], publiceradeSlugs = new Set(), fler = []) {
  const url = `${SITE}${guideUrl(a.slug)}`
  const kategori = KATEGORI_NAMN[a.category_key] || 'Guide'
  const verktyg = verktygFor(a)
  const primart = verktyg[0]
  const body = skyddaNamn(
    publikaVerktygslankar(publikaArtikellankar(markdownToHtml(a.content), publiceradeSlugs))
  )
  // Beskrivningen tas ur summary; faller tillbaka på inledningen om den saknas.
  const beskrivning = (a.summary || markdownToPlain(a.content).slice(0, 160)).trim().slice(0, 160)
  // Används av både vadArDetHar och krisstod — samma sida ska inte kunna få
  // lättläst banderoll och krånglig krisrad, eller tvärtom.
  const arLattlastSida = a.difficulty === 'easy-swedish' || a.category_key === 'easy-swedish'

  /**
   * B2B-inviten. Tre val värda att motivera:
   *
   * 1. **Aldrig på en lättläst sida.** Den läsaren är nyanländ eller läser med
   *    möda; en mening riktad till en upphandlare är brus i just den texten.
   * 2. **Texten kommer ur content/b2b.json**, inte härledd ur `malgrupp`.
   *    "För dig som är Kommunal arbetsmarknadsenhet" hade låtit som en annons.
   * 3. **En länk, inte en knapp.** Knappar i en guidetext är deltagarens
   *    handling — CTA:n ovanför. Den här raden vänder sig till någon annan
   *    och ska se ut som en hänvisning, inte som nästa steg.
   */
  const b2bInvitHtml = arLattlastSida
    ? ''
    : b2b
        .filter((b) => b.guideInvit && b.guideInvitLank)
        .map(
          (b) =>
            `<p class="b2binvit">${escapeHtml(b.guideInvit)} ` +
            `<a href="/${b.slug}/">${escapeHtml(b.guideInvitLank)}</a></p>`
        )
        .join('')

  const checklista =
    Array.isArray(a.checklist) && a.checklist.length
      ? `<h2>Checklista</h2><ul class="checklist">${a.checklist
          .map((c) => `<li>${escapeHtml(typeof c === 'string' ? c : c.text || '')}</li>`)
          .join('')}</ul>`
      : ''

  const relateradeHtml = relaterade.length
    ? `<nav class="related" aria-labelledby="rel"><h2 id="rel">Läs vidare</h2>` +
      `<p class="intro">Guider som hör ihop med den här — välj den som känns närmast där du är nu.</p>` +
      `<ul>${relaterade.map(relateradPost).join('')}</ul></nav>`
    : ''

  const flerRubrik = fler.every((f) => f.category_key === a.category_key)
    ? 'Fler guider i samma ämne'
    : 'Fler guider'
  const flerHtml = fler.length
    ? `<nav class="related fler" aria-labelledby="fler"><h2 id="fler">${flerRubrik}</h2>` +
      `<ul>${fler.map((f) => `<li><a href="${guideUrl(f.slug)}">${escapeHtml(f.title)}</a></li>`).join('')}</ul></nav>`
    : ''
  const uppdaterad = svensktDatum(a.updated_at)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: a.title,
        description: beskrivning,
        inLanguage: 'sv-SE',
        mainEntityOfPage: url,
        // IH3: publiceringsdagen är created_at. Saknas den påstås ingen dag —
        // updated_at flyttas vid varje slipning.
        datePublished: (a.created_at || '').slice(0, 10) || undefined,
        dateModified: (a.updated_at || '').slice(0, 10) || undefined,
        // Författaren är en PERSON, utgivaren är organisationen. Fram till
        // 2026-08-22 stod Jobin som båda — vilket var rätt så länge
        // alternativet var de 36 påhittade namnen i `articles.author`, men
        // fel nu när en verklig person står bakom texterna. Portalen och den
        // publika guidesidan visar samma byline.
        author: {
          '@type': 'Person',
          name: a.author || 'Jobin',
          ...(a.author_title ? { jobTitle: a.author_title } : {}),
        },
        publisher: { '@type': 'Organization', name: 'Jobin', url: SITE },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Jobin', item: SITE },
          { '@type': 'ListItem', position: 2, name: 'Guider', item: `${SITE}/guider/` },
          { '@type': 'ListItem', position: 3, name: a.title, item: url },
        ],
      },
    ],
  }

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel(a.title))}</title>
<meta name="description" content="${escapeHtml(beskrivning)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Jobin">
<meta property="og:locale" content="sv_SE">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(a.title)}">
<meta property="og:description" content="${escapeHtml(beskrivning)}">
<meta property="og:image" content="${ogBildFor({ typ: 'guide', category_key: a.category_key })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>

<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="${appUrl('/oversikt')}">Öppna Jobin</a>
  </div>
</header>

${vadArDetHar({ lattlast: arLattlastSida })}

<div class="hero">
  <div class="wrap">
    <nav class="crumb" aria-label="Brödsmulor">
      <a href="/">Jobin</a> › <a href="/guider/">Guider</a> › ${escapeHtml(kategori)}
    </nav>
    <h1>${skyddaNamn(escapeHtml(a.title))}</h1>
    ${a.summary ? `<p class="lead">${skyddaNamn(escapeHtml(a.summary))}</p>` : ''}
    <div class="facts">
      ${a.reading_time ? `<span class="chip">${a.reading_time} min läsning</span>` : ''}
      ${a.difficulty && SVARIGHET[a.difficulty] ? `<span class="chip">${SVARIGHET[a.difficulty]}</span>` : ''}
      <span class="chip">Gratis</span>
    </div>
    ${uppdaterad ? `<p class="datum">Senast uppdaterad <time datetime="${a.updated_at.slice(0, 10)}">${uppdaterad}</time></p>` : ''}
    <a class="btn" href="${verktygsLank(primart)}">${escapeHtml(TOOLS[primart].namn)} — kom igång</a>
    ${kontoNotFor(primart)}
    ${guidebildHtml(a.slug)}
  </div>
</div>

<main id="innehall">
  <div class="wrap">

    <aside class="cta cta-early">
      <h2>Du behöver inte göra det här ensam</h2>
      <p>Jobin är en kostnadsfri portal där du får hjälp hela vägen — från att sätta ord på vad du kan, till att skicka ansökan. Läs guiden här, och gör det skarpt i portalen.</p>
      <a class="btn" href="${verktygsLank(primart)}">${escapeHtml(TOOLS[primart].namn)}</a>
      <a class="btn btn-ghost" href="${appUrl('/oversikt')}">Se allt som ingår</a>
      ${kontoNotFor(primart)}
    </aside>

    ${lyssnaKnapp(a)}

    <div id="artikeltext">
${body}
    </div>

    ${checklista}

    <section class="cta">
      <h2>Gör det här i Jobin</h2>
      <p>Verktygen nedan hör ihop med den här guiden. De är gratis. ${verktyg.some((v) => GAST.has(v)) || GAST.has(primart) ? 'Yrkestestet kan du göra utan konto. Till resten behöver du ett.' : 'Du behöver ett konto för att använda dem.'}</p>
      <div class="tools">${verktygskort(verktyg.length > 1 ? verktyg : [primart, '/knowledge-base'].filter((v, i, arr) => arr.indexOf(v) === i).slice(0, 2))}</div>
    </section>

    ${b2bInvitHtml}

    ${relateradeHtml}

    ${flerHtml}
  </div>
</main>

${krisstod({ lattlast: arLattlastSida })}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — stöd och verktyg för dig som söker jobb.
    <a href="${appUrl('/oversikt')}">Öppna portalen</a> · <a href="/guider/">Alla guider</a></p>
    <p><a href="/#/privacy">Integritet</a> · <a href="/#/tillganglighet">Tillgänglighet</a> · <a href="/om-oss/">Om oss</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

/** Ingångssidan /guider/ — samlar guiderna och ger crawlern en väg in. */
function renderIndex(artiklar) {
  const url = `${SITE}/guider/`
  const grupper = {}
  artiklar.forEach((a) => {
    const k = KATEGORI_NAMN[a.category_key] || 'Övrigt'
    ;(grupper[k] = grupper[k] || []).push(a)
  })

  // Rubriken länkar till ämnessidan (K15). Ordningen följer KATEGORIER så att
  // index och ämnessidor presenterar samma värld i samma följd; kategorier
  // utan egen sida (lättläst har /guider/lattlast/) hamnar sist utan länk.
  const kategoriPerNamn = new Map(KATEGORIER.map((k) => [KATEGORI_NAMN[k.key] || k.rubrik, k]))
  const ordnade = [
    ...KATEGORIER.map((k) => KATEGORI_NAMN[k.key] || k.rubrik).filter((n) => grupper[n]),
    ...Object.keys(grupper).filter((n) => !kategoriPerNamn.has(n)),
  ]

  const amnesnav =
    `<nav aria-label="Ämnen"><p>Hoppa till ett ämne: ` +
    KATEGORIER.filter((k) => grupper[KATEGORI_NAMN[k.key] || k.rubrik])
      .map((k) => `<a href="${kategoriUrl(k.slug)}">${escapeHtml(k.rubrik)}</a>`)
      .join(' · ') +
    ` · <a href="/guider/lattlast/">Lätt svenska</a></p></nav>`

  const sektioner = ordnade
    .map((namn) => {
      const list = grupper[namn]
      const kat = kategoriPerNamn.get(namn)
      const rubrik = kat
        ? `<h2><a href="${kategoriUrl(kat.slug)}">${escapeHtml(kat.rubrik)}</a></h2>`
        : `<h2>${escapeHtml(namn)}</h2>`
      return `${rubrik}<ul>${list
        .map(
          (a) =>
            `<li><a href="${guideUrl(a.slug)}">${escapeHtml(a.title)}</a>${
              a.summary ? ` — <span style="color:var(--muted)">${escapeHtml(a.summary.slice(0, 110))}</span>` : ''
            }</li>`
        )
        .join('')}</ul>`
    })
    .join('')

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Guider för dig som söker jobb',
    inLanguage: 'sv-SE',
    url,
  }

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel("Guider för dig som söker jobb"))}</title>
<meta name="description" content="Konkreta guider om CV, personligt brev, intervju och att orka söka jobb. Gratis, på svenska — flera även i lätt svenska.">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="Guider för dig som söker jobb — Jobin">
<meta property="og:description" content="Konkreta guider om CV, personligt brev, intervju och att orka söka jobb.">
<meta property="og:image" content="${ogBildFor({ typ: 'index' })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>
<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="${appUrl('/oversikt')}">Öppna Jobin</a>
  </div>
</header>

<div class="hero">
  <div class="wrap">
    <h1>Guider för dig som söker jobb</h1>
    <p class="lead">Konkret hjälp, skriven för att vara lätt att ta till sig — även en dag när orken är låg. Allt är gratis.</p>
    <a class="btn" href="${appUrl('/oversikt')}">Kom igång i Jobin</a>
  </div>
</div>

<main>
  <div class="wrap">
    ${amnesnav}
    ${sektioner}
    <section class="cta">
      <h2>Vill du göra det på riktigt?</h2>
      <p>I Jobin bygger du CV, skriver personligt brev och övar inför intervjun — med stöd hela vägen.</p>
      <div class="tools">${verktygskort(['/cv', '/cover-letter'])}</div>
      ${KONTO_NOT}
    </section>
  </div>
</main>

${krisstod()}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — stöd och verktyg för dig som söker jobb. <a href="${appUrl('/oversikt')}">Öppna portalen</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

/**
 * /guider/lattlast/ — egen ingång för lättläst svenska.  (spår K5)
 *
 * Texten på den här sidan är själv skriven på lättläst: korta meningar, en
 * tanke per rad, inga inskjutna bisatser. Det vore motsägelsefullt att
 * beskriva lättläst material i krånglig text.
 */
function renderLattlast(artiklar) {
  const url = `${SITE}/guider/lattlast/`

  const lista = artiklar
    .map(
      (a) =>
        `<li><a href="${guideUrl(a.slug)}">${escapeHtml(a.title)}</a>${
          a.reading_time ? ` <span style="color:var(--muted)">(${a.reading_time} min)</span>` : ''
        }</li>`
    )
    .join('')

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Söka jobb — på lätt svenska',
    inLanguage: 'sv-SE',
    url,
  }

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel("Söka jobb på lätt svenska"))}</title>
<meta name="description" content="Guider om CV, jobb och intervju på lätt svenska. Korta texter med enkla ord. Gratis att läsa.">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="Söka jobb på lätt svenska — Jobin">
<meta property="og:description" content="Guider om CV, jobb och intervju på lätt svenska. Korta texter med enkla ord.">
<meta property="og:image" content="${ogBildFor({ typ: 'lattlast' })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>
<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="${appUrl('/oversikt')}">Öppna Jobin</a>
  </div>
</header>

${vadArDetHar({ lattlast: true })}

<div class="hero">
  <div class="wrap">
    <nav class="crumb" aria-label="Brödsmulor">
      <a href="/">Jobin</a> › <a href="/guider/">Guider</a> › Lätt svenska
    </nav>
    <h1>Söka jobb — på lätt svenska</h1>
    <p class="lead">Här är texter med enkla ord och korta meningar.
    De handlar om CV, jobb och intervju. Allt är gratis.</p>
    <a class="btn" href="${appUrl('/cv')}">Börja med ditt CV</a>
    <p class="kontonot">Du behöver ett konto. Det är gratis.</p>
  </div>
</div>

<main>
  <div class="wrap">
    <h2>Texter på lätt svenska</h2>
    <ul>${lista}</ul>

    <section class="cta">
      <h2>Du kan få hjälp</h2>
      <p>I Jobin gör du ditt CV steg för steg.
      Du får hjälp med orden. Det kostar ingenting.</p>
      <div class="tools">${verktygskort(['/cv', '/interview-simulator'])}</div>
      <p class="kontonot">Du behöver ett konto. Det är gratis.</p>
    </section>

    <p><a href="/guider/">Se alla guider</a></p>
  </div>
</main>

${krisstod({ lattlast: true })}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — hjälp för dig som söker jobb. <a href="${appUrl('/oversikt')}">Öppna Jobin</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

/**
 * /guider/kategori/<slug>/ — ämnessida.  (spår K15, 2026-08-12)
 *
 * Varför de finns: guideindexet var en enda lista på 161 rader. Den som söker
 * på ett ämne fick skrolla igenom allt annat, och Google fick en enda sida att
 * förstå ett helt ämnesområde ifrån. Elva ämnessidor ger både navigering och
 * elva nya indexerbara sidor — datat (`category_key`) fanns redan.
 *
 * Två saker den medvetet INTE gör:
 *   - Ingen sida för `easy-swedish`. Den har /guider/lattlast/ sedan K5, och
 *     en andra sida över samma artiklar hade konkurrerat med den (K14).
 *   - Ingen primär CTA in i appen. Appens routes är skyddade och en gäst
 *     dumpas tyst på startsidan (K11), så vägen vidare går till en publik
 *     /verktyg/-sida i stället.
 *
 * Sorteringen sätter längre texter först inom varje svårighetsnivå — den som
 * landar på ämnessidan vill oftast ha genomgången, inte checklistan.
 */
function renderKategori(kat, artiklar, syskon) {
  const url = `${SITE}${kategoriUrl(kat.slug)}`

  const ordning = { detailed: 0, medium: 1, easy: 2, 'easy-swedish': 3 }
  const sorterade = [...artiklar].sort(
    (a, b) =>
      (ordning[a.difficulty] ?? 9) - (ordning[b.difficulty] ?? 9) ||
      (b.content || '').length - (a.content || '').length
  )

  const lista = sorterade
    .map(
      (a) =>
        `<li><a href="${guideUrl(a.slug)}">${escapeHtml(a.title)}</a>${
          a.reading_time ? ` <span style="color:var(--muted)">(${a.reading_time} min)</span>` : ''
        }${a.summary ? `<br><span style="color:var(--muted)">${escapeHtml(korta(a.summary, 120))}</span>` : ''}</li>`
    )
    .join('')

  const andraAmnen = syskon
    .filter((k) => k.slug !== kat.slug)
    .map((k) => `<li><a href="${kategoriUrl(k.slug)}">${escapeHtml(k.rubrik)}</a></li>`)
    .join('')

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: kat.rubrik,
    description: kat.lead,
    inLanguage: 'sv-SE',
    url,
    hasPart: sorterade.map((a) => ({
      '@type': 'Article',
      headline: a.title,
      url: `${SITE}${guideUrl(a.slug)}`,
    })),
  }
  const brodsmula = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Jobin', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Guider', item: `${SITE}/guider/` },
      { '@type': 'ListItem', position: 3, name: kat.rubrik, item: url },
    ],
  }

  const beskrivning = korta(`${kat.lead} ${artiklar.length} guider, gratis att läsa.`, 155)

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel(`${kat.rubrik} — guider`))}</title>
<meta name="description" content="${escapeHtml(beskrivning)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(kat.rubrik)} — guider — Jobin">
<meta property="og:description" content="${escapeHtml(beskrivning)}">
<meta property="og:image" content="${ogBildFor({ typ: 'kategori', category_key: kat.key })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
<script type="application/ld+json">${JSON.stringify(brodsmula)}</script>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>
<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="/verktyg/">Se verktygen</a>
  </div>
</header>

${vadArDetHar()}

<div class="hero">
  <div class="wrap">
    <nav class="crumb" aria-label="Brödsmulor">
      <a href="/">Jobin</a> › <a href="/guider/">Guider</a> › ${escapeHtml(kat.rubrik)}
    </nav>
    <h1>${escapeHtml(kat.rubrik)}</h1>
    <p class="lead">${escapeHtml(kat.lead)}</p>
    <a class="btn" href="${kat.verktygssida}">Se vad du kan få hjälp med</a>
  </div>
</div>

<main id="innehall">
  <div class="wrap">
    <h2>${artiklar.length} guider om ${escapeHtml(kat.rubrik.toLowerCase())}</h2>
    <ul>${lista}</ul>

    <h2>Andra ämnen</h2>
    <ul>${andraAmnen}
      <li><a href="/guider/lattlast/">Lätt svenska</a></li>
    </ul>

    <p><a href="/guider/">Alla guider</a></p>
  </div>
</main>

${krisstod()}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — hjälp för dig som söker jobb. <a href="${appUrl('/oversikt')}">Öppna Jobin</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

/**
 * /verktyg/<slug>/ — publik landningssida för ett verktyg.  (spår K6)
 *
 * Skillnaden mot en guidesida: den här ska konvertera. Strukturen är
 * hero → så funkar det → vad du får → för vem → FAQ → relaterade guider →
 * avslutande CTA, med FAQPage-JSON-LD eftersom frågorna är verkliga frågor
 * och inte utfyllnad.
 *
 * Vad den INTE gör: hittar på social bevisning. Inga användarsiffror, inga
 * omdömen, inga betyg. Varje påstående om vad verktyget kan är kontrollerat
 * mot koden — se kommentaren i content/tools.json.
 */
function renderTool(t, guider) {
  const url = `${SITE}/verktyg/${t.slug}/`
  const appLank = verktygsLank(t.route)
  const kontoNot = kontoNotFor(t.route)

  const steg = t.steg
    .map(
      ([rubrik, text], i) =>
        `<h2><span aria-hidden="true">${i + 1}. </span>${escapeHtml(rubrik)}</h2><p>${escapeHtml(text)}</p>`
    )
    .join('')

  const punkter = t.punkter.map((p) => `<li>${escapeHtml(p)}</li>`).join('')

  const faq = t.faq
    .map(([f, s]) => `<h3>${escapeHtml(f)}</h3><p>${escapeHtml(s)}</p>`)
    .join('')

  const relaterade = guider.length
    ? `<nav class="related" aria-labelledby="rel"><h2 id="rel">Läs mer först</h2><ul>${guider
        .map(relateradPost)
        .join('')}</ul></nav>`
    : ''

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `Jobin — ${t.h1}`,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        inLanguage: 'sv-SE',
        url,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'SEK' },
      },
      {
        '@type': 'FAQPage',
        mainEntity: t.faq.map(([f, s]) => ({
          '@type': 'Question',
          name: f,
          acceptedAnswer: { '@type': 'Answer', text: s },
        })),
      },
    ],
  }

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel(t.title))}</title>
<meta name="description" content="${escapeHtml(t.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Jobin">
<meta property="og:locale" content="sv_SE">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(t.title)}">
<meta property="og:description" content="${escapeHtml(t.description)}">
<meta property="og:image" content="${ogBildFor({ typ: 'tool' })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>

<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="${appLank}">Öppna verktyget</a>
  </div>
</header>

<div class="hero">
  <div class="wrap">
    <nav class="crumb" aria-label="Brödsmulor">
      <a href="/">Jobin</a> › <a href="/verktyg/">Verktyg</a>
    </nav>
    <h1>${escapeHtml(t.h1)}</h1>
    <p class="lead">${escapeHtml(t.lead)}</p>
    <div class="facts">
      <span class="chip">Gratis</span>
      <span class="chip">På svenska</span>
      <span class="chip">Inget att installera</span>
    </div>
    <a class="btn" href="${appLank}">Kom igång</a>
    ${kontoNot}
    ${guidebildHtml(`verktyg--${t.slug}`)}
  </div>
</div>

<main id="innehall">
  <div class="wrap">
    ${steg}

    <section class="cta">
      <h2>Det här ingår</h2>
      <ul>${punkter}</ul>
      <a class="btn" href="${appLank}">Öppna verktyget</a>
      ${kontoNot}
    </section>

    <h2>Vem passar det för?</h2>
    <p>${escapeHtml(t.for)}</p>

    <h2>Vanliga frågor</h2>
    ${faq}

    ${relaterade}

    <section class="cta">
      <h2>Redo att börja?</h2>
      <p>Jobin är kostnadsfritt. ${t.gastNot ? 'Du kan börja utan konto.' : 'Du skapar ett konto med din e-post.'} Det du gör sparas så att du kan fortsätta när du orkar.</p>
      <a class="btn" href="${appLank}">Kom igång nu</a>
      <a class="btn btn-ghost" href="${appUrl('/oversikt')}">Se allt som ingår</a>
      ${kontoNot}
    </section>
  </div>
</main>

${krisstod()}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — stöd och verktyg för dig som söker jobb.
    <a href="/guider/">Alla guider</a> · <a href="/verktyg/">Alla verktyg</a></p>
    <p><a href="/#/privacy">Integritet</a> · <a href="/#/tillganglighet">Tillgänglighet</a> · <a href="/om-oss/">Om oss</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

/** /verktyg/ — samlingssida. */
function renderToolIndex(verktyg) {
  const url = `${SITE}/verktyg/`
  const kort = verktyg
    .map(
      (t) =>
        `<a class="tool" href="/verktyg/${t.slug}/"><strong>${escapeHtml(t.h1)}</strong><span>${escapeHtml(t.description)}</span></a>`
    )
    .join('')

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel("Gratis verktyg för dig som söker jobb"))}</title>
<meta name="description" content="CV-byggare, personligt brev, intervjuträning och kompetensanalys. Kostnadsfritt, på svenska, utan att du behöver installera något.">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="Gratis verktyg för dig som söker jobb — Jobin">
<meta property="og:description" content="CV-byggare, personligt brev, intervjuträning och kompetensanalys. Kostnadsfritt och på svenska.">
<meta property="og:image" content="${ogBildFor({ typ: 'tool-index' })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>
<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="${appUrl('/oversikt')}">Öppna Jobin</a>
  </div>
</header>

<div class="hero">
  <div class="wrap">
    <h1>Verktyg för dig som söker jobb</h1>
    <p class="lead">Allt är kostnadsfritt och på svenska. Du behöver inte installera något — och du kan spara och fortsätta när du orkar.</p>
    <a class="btn" href="${appUrl('/oversikt')}">Kom igång</a>
    ${KONTO_NOT}
  </div>
</div>

<main>
  <div class="wrap">
    <div class="tools">${kort}</div>
    <p style="margin-top:2rem"><a href="/guider/">Se även våra guider</a> — konkret hjälp om CV, intervju och att orka söka.</p>
  </div>
</main>

${krisstod()}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — stöd och verktyg för dig som söker jobb. <a href="${appUrl('/oversikt')}">Öppna portalen</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

/**
 * B2B-landningssidorna: /for-arbetsmarknadsenheter/ och /for-rusta-och-matcha/.
 * (spår K7/K16, 2026-09-06)
 *
 * Köparen här är en kommunal arbetsmarknadsenhet eller en Rusta-och-matcha-
 * leverantör, inte deltagaren — DESIGN.md §2 tillåter uttryckligen en annan,
 * mer datadriven ton på just konsulent-/inköpsytor. Innehållet ligger som DATA
 * i content/b2b.json, inte hårdkodat här, av samma skäl som tools.json: en
 * felaktig siffra ska gå att rätta utan att röra mallen.
 *
 * Tre gränser som hölls med flit, se uppdragets krav:
 *   - Inga kundreferenser, kundantal eller ROI-siffror — portalen har få
 *     användare och konsulentvyn är i praktiken oprövad i skarp drift.
 *     Sidan beskriver vad verktyget KAN, aldrig hur mycket det används.
 *   - Inga priser. CTA:n är alltid ett mejl (`mailto:demo@jobin.se`), aldrig
 *     en knapp som låtsas vara en offert.
 *   - GDPR/AI-avsnittet är ärligt om vad som är klart och vad som pågår —
 *     inklusive att Perplexity (nådd via OpenRouter i fem AI-funktioner) i
 *     dagsläget INTE står i integritetspolicyn eller Art. 30-registret.
 *     Se b2b.json:s egen kommentar för vad varje påstående är verifierat mot.
 *
 * Samma mall för båda sidorna — skillnaden är helt datadriven. `leverantorsvardag`
 * finns bara i rusta-och-matcha-posten, så det avsnittet renderas villkorligt.
 */
function renderB2B(b, guider) {
  const url = `${SITE}/${b.slug}/`
  const demoHref = (amne) => `mailto:demo@jobin.se?subject=${amne}`

  const punktlista = (arr) => `<ul class="checklist">${arr.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>`
  const enkelLista = (arr) => `<ul>${arr.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>`

  const leverantorsvardag = b.leverantorsvardag
    ? `<h2>${escapeHtml(b.leverantorsvardag.rubrik)}</h2>
    <p>${escapeHtml(b.leverantorsvardag.text)}</p>
    ${punktlista(b.leverantorsvardag.punkter)}
    <p><a href="${b.leverantorsvardag.guideHref}">${escapeHtml(b.leverantorsvardag.guideText)}</a></p>`
    : ''

  const faqHtml = b.faq.map(([f, s]) => `<h3>${escapeHtml(f)}</h3><p>${escapeHtml(s)}</p>`).join('')

  const factsHtml = (b.facts || []).map((f) => `<span class="chip">${escapeHtml(f)}</span>`).join('')

  // PG27/F16 (2026-09-12): "Så kommer ni igång" — fem steg med ungefärlig tid, före FAQ.
  const igangHtml = b.saKommerNiIgang
    ? `<h2 id="igang">${escapeHtml(b.saKommerNiIgang.rubrik)}</h2>
    <p>${escapeHtml(b.saKommerNiIgang.intro)}</p>
    <ol class="steg">${b.saKommerNiIgang.steg
      .map((st) => `<li><h3>${escapeHtml(st.rubrik)} <span class="steg-tid">${escapeHtml(st.tid)}</span></h3><p>${escapeHtml(st.text)}</p></li>`)
      .join('')}</ol>`
    : ''

  // BL1 (2026-09-20): demouppgifterna ligger INTE här längre. Sidan är märkt
  // `index, follow` med flit — den ska hittas — och ett fungerande lösenord mot
  // portalens riktiga auth stod därför i klartext på en yta Google, Wayback och
  // automatiska secret-scanners läser permanent. Uppgifterna bor numera på
  // /demo/, som är noindex. Säljflödet är oförändrat: fortfarande ingen bokning,
  // bara ett klick till.
  const demoKontonHtml = b.demoHanvisning
    ? `<section class="cta demokonton" id="demokonton">
      <h2>${escapeHtml(b.demoHanvisning.rubrik)}</h2>
      <p>${escapeHtml(b.demoHanvisning.text)}</p>
      <p><a class="btn" href="${escapeHtml(b.demoHanvisning.lankHref)}">${escapeHtml(b.demoHanvisning.lankText)}</a></p>
    </section>`
    : ''
  const demoKontonScript = ''
  const demoKontonCss = b.demoHanvisning || b.saKommerNiIgang
    ? `<style>
.steg{padding-left:1.25rem}.steg li{margin:0 0 1rem}.steg h3{margin:0 0 .25rem}.steg-tid{font-weight:400;font-size:.9em;opacity:.8}
.demokonto{margin:1rem 0 0;padding:.75rem 0 0;border-top:1px solid rgba(0,0,0,.12)}.demokonto h3{margin:0 0 .35rem;font-size:1rem}.demokonto p{margin:.25rem 0}
.demokonto code{font-size:1rem;padding:.15rem .4rem;border-radius:.3rem;background:rgba(0,0,0,.06);user-select:all}.demokonto .etikett{display:inline-block;min-width:5.5rem;opacity:.75}
</style>`
    : ''

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Service',
        name: `Jobin — ${b.h1}`,
        serviceType: 'Digital plattform för jobbsökande och arbetskonsulenter',
        provider: { '@type': 'Organization', name: 'Jobin', url: SITE },
        areaServed: 'SE',
        audience: { '@type': 'Audience', audienceType: b.malgrupp },
        url,
      },
      {
        '@type': 'FAQPage',
        mainEntity: b.faq.map(([f, s]) => ({
          '@type': 'Question',
          name: f,
          acceptedAnswer: { '@type': 'Answer', text: s },
        })),
      },
    ],
  }

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel(b.title))}</title>
<meta name="description" content="${escapeHtml(b.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Jobin">
<meta property="og:locale" content="sv_SE">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(b.title)}">
<meta property="og:description" content="${escapeHtml(b.description)}">
<meta property="og:image" content="${ogBildFor({ typ: 'b2b' })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>${demoKontonCss}
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>

<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="${demoHref(b.ctaAmne)}">${escapeHtml(b.ctaLabel)}</a>
  </div>
</header>

<div class="hero">
  <div class="wrap">
    <nav class="crumb" aria-label="Brödsmulor"><a href="/">Jobin</a></nav>
    <h1>${escapeHtml(b.h1)}</h1>
    <p class="lead">${escapeHtml(b.lead)}</p>
    <div class="facts">${factsHtml}</div>
    <a class="btn" href="${demoHref(b.ctaAmne)}">${escapeHtml(b.ctaLabel)}</a>
    ${guidebildHtml(`b2b--${b.slug}`)}
  </div>
</div>

<main id="innehall">
  <div class="wrap">
    <h2>${escapeHtml(b.forDeltagaren.rubrik)}</h2>
    <p>${escapeHtml(b.forDeltagaren.text)}</p>
    ${punktlista(b.forDeltagaren.punkter)}
    <p><a href="${b.forDeltagaren.lankHref}">${escapeHtml(b.forDeltagaren.lankText)}</a></p>

    <h2>${escapeHtml(b.forKonsulenten.rubrik)}</h2>
    <p>${escapeHtml(b.forKonsulenten.text)}</p>
    ${punktlista(b.forKonsulenten.punkter)}
    ${b.forKonsulenten.obs ? `<p>${escapeHtml(b.forKonsulenten.obs)}</p>` : ''}

    ${leverantorsvardag}

    <section class="cta">
      <h2>${escapeHtml(b.gdprAi.rubrik)}</h2>
      <p>${escapeHtml(b.gdprAi.intro)}</p>
      <h3>Klart i dag</h3>
      ${enkelLista(b.gdprAi.klart)}
      <h3>Pågår</h3>
      ${enkelLista(b.gdprAi.pagar)}
      <p><a href="${b.gdprAi.lankHref}">${escapeHtml(b.gdprAi.lankText)}</a></p>
    </section>

    <h2>${escapeHtml(b.tillganglighet.rubrik)}</h2>
    <p>${escapeHtml(b.tillganglighet.text)}</p>
    <p><a href="${b.tillganglighet.lankHref}">${escapeHtml(b.tillganglighet.lankText)}</a></p>

    ${demoKontonHtml}

    ${igangHtml}

    <h2>Vanliga frågor</h2>
    ${faqHtml}

    ${
      guider && guider.length
        ? `<nav class="related" aria-labelledby="rel"><h2 id="rel">Läs mer</h2><ul>${guider
            .map(relateradPost)
            .join('')}</ul></nav>`
        : ''
    }

    <section class="cta" id="demo">
      <h2>${escapeHtml(b.slutCta.rubrik)}</h2>
      <p>${escapeHtml(b.slutCta.text)}</p>
      ${b.slutCta.demoLank
        ? `<a class="btn" href="${escapeHtml(b.slutCta.demoLank)}">${escapeHtml(b.slutCta.demoLabel || 'Prova demokontot')}</a> `
        : ''}<a class="btn${b.slutCta.demoLank ? ' btn-sm' : ''}" href="${demoHref(b.slutCta.ctaAmne)}">${escapeHtml(b.slutCta.ctaLabel)}</a>
    </section>
  </div>
</main>
${demoKontonScript}

${krisstod()}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — stöd och verktyg för dig som söker jobb.
    <a href="/guider/">Alla guider</a> · <a href="/verktyg/">Alla verktyg</a></p>
    <p><a href="/#/privacy">Integritet</a> · <a href="/#/tillganglighet">Tillgänglighet</a> · <a href="/om-oss/">Om oss</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}


/**
 * Situationssidorna under /for-dig-som/<slug>/.  (spår K, omgång 7, 2026-09-15)
 *
 * Varför en egen sidtyp och inte ännu en verktygssida: verktygssidan svarar på
 * "vad gör den här funktionen", och den frågan ställer bara den som redan vet
 * att funktionen finns. Situationssidan svarar på det folk faktiskt söker på —
 * "jobb efter lång sjukskrivning", "söka jobb när man är över 50" — och leder
 * därifrån in i både guiderna och verktygen.
 *
 * Tre val värda att motivera:
 *
 * 1. **`igenkanning` står före `steg`.** Läsaren ska känna igen sitt eget läge
 *    innan hon får råd. Ordningen är inte kosmetisk: ett råd som kommer före
 *    igenkänningen läses som en tillrättavisning, vilket är precis den ton
 *    DESIGN.md §2 förbjuder mot deltagare.
 * 2. **Korslänkar åt två håll** — till `/verktyg/<slug>/` och `/guider/<slug>/`.
 *    Sidorna är inga återvändsgränder, och den interna länkningen är det enda
 *    som gör en ny sida hittbar innan den rankar.
 * 3. **Inga påståenden om hur vanligt något är.** Sidorna handlar om människor
 *    i utsatta lägen; "många arbetsgivare tvekar inför ett uppehåll" hade varit
 *    en obelagd generalisering om en läsares livssituation. Se BRIEF.md.
 */
const SITUATION_BAS = '/for-dig-som'

/** Kort ur content/tools.json → länk till den prerenderade verktygssidan. */
function situationVerktygskort(verktyg) {
  return verktyg
    .map(
      (t) =>
        `<a class="tool" href="/verktyg/${t.slug}/"><strong>${escapeHtml(t.h1)}</strong>` +
        `<span>${escapeHtml(korta(t.lead, 105))}</span></a>`
    )
    .join('')
}

/**
 * @param {object} s posten ur content/situationer.json
 * @param {object[]} verktyg matchande poster ur content/tools.json
 * @param {object[]} guider publicerade artiklar ur snapshoten
 */
function renderSituation(s, verktyg, guider) {
  const url = `${SITE}${SITUATION_BAS}/${s.slug}/`

  const igenkanning = s.igenkanning
    ? `<h2>${escapeHtml(s.igenkanning.rubrik)}</h2>
    <ul class="checklist">${s.igenkanning.punkter.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>`
    : ''

  const steg = `<ol class="steg">${s.steg
    .map(([rubrik, text]) => `<li><h3>${escapeHtml(rubrik)}</h3><p>${renderInline(text)}</p></li>`)
    .join('')}</ol>`

  const verktygsblock = verktyg.length
    ? `<section class="cta">
      <h2>Verktyg som hjälper dig med just det här</h2>
      <p>Allt är kostnadsfritt. Du kan läsa om varje verktyg innan du skapar konto.</p>
      <div class="tools">${situationVerktygskort(verktyg)}</div>
    </section>`
    : ''

  const relaterade = guider.length
    ? `<nav class="related" aria-labelledby="rel"><h2 id="rel">Läs vidare</h2>
      <p class="intro">Guider som hör ihop med det här. De går att läsa utan konto.</p>
      <ul>${guider.map(relateradPost).join('')}</ul></nav>`
    : ''

  const faq = s.faq
    .map(([f, sv]) => `<h3>${escapeHtml(f)}</h3><p>${renderInline(sv)}</p>`)
    .join('')

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        name: s.title,
        description: s.description,
        inLanguage: 'sv-SE',
        url,
        isPartOf: { '@type': 'WebSite', name: 'Jobin', url: SITE },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Jobin', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'För dig som', item: `${SITE}${SITUATION_BAS}/` },
          { '@type': 'ListItem', position: 3, name: s.h1, item: url },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: s.faq.map(([f, sv]) => ({
          '@type': 'Question',
          name: f,
          acceptedAnswer: { '@type': 'Answer', text: markdownToPlain(sv) },
        })),
      },
    ],
  }

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel(s.title))}</title>
<meta name="description" content="${escapeHtml(s.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Jobin">
<meta property="og:locale" content="sv_SE">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(s.title)}">
<meta property="og:description" content="${escapeHtml(s.description)}">
<meta property="og:image" content="${ogBildFor({ typ: 'situation' })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
<style>.steg{padding-left:1.25rem}.steg li{margin:0 0 1.15rem}.steg h3{margin:0 0 .25rem}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>

<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="${appUrl('/oversikt')}">Öppna Jobin</a>
  </div>
</header>

${vadArDetHar()}

<div class="hero">
  <div class="wrap">
    <nav class="crumb" aria-label="Brödsmulor">
      <a href="/">Jobin</a> › <a href="${SITUATION_BAS}/">För dig som</a>
    </nav>
    <h1>${escapeHtml(s.h1)}</h1>
    <p class="lead">${escapeHtml(s.lead)}</p>
    <div class="facts">
      <span class="chip">Kostnadsfritt</span>
      <span class="chip">På svenska</span>
      <span class="chip">Inget att installera</span>
    </div>
    <a class="btn" href="${appUrl('/oversikt')}">${escapeHtml(s.ctaLabel)}</a>
    ${KONTO_NOT}
    ${guidebildHtml(`for-dig-som--${s.slug}`)}
  </div>
</div>

<main id="innehall">
  <div class="wrap">
    ${igenkanning}

    <h2>Tre steg som brukar hjälpa</h2>
    ${steg}

    ${verktygsblock}

    <h2>Vanliga frågor</h2>
    ${faq}

    ${relaterade}

    <section class="cta">
      <h2>Redo att börja?</h2>
      <p>Jobin är kostnadsfritt för dig som söker jobb. Du skapar ett konto med din e-post, och allt du gör sparas så att du kan fortsätta när du orkar.</p>
      <a class="btn" href="${appUrl('/oversikt')}">${escapeHtml(s.ctaLabel)}</a>
      ${KONTO_NOT}
      <a class="btn btn-ghost" href="/verktyg/">Se alla verktyg</a>
    </section>
  </div>
</main>

${krisstod()}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — stöd och verktyg för dig som söker jobb.
    <a href="${SITUATION_BAS}/">Alla situationer</a> · <a href="/guider/">Alla guider</a> · <a href="/verktyg/">Alla verktyg</a></p>
    <p><a href="/#/privacy">Integritet</a> · <a href="/#/tillganglighet">Tillgänglighet</a> · <a href="/om-oss/">Om oss</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

/** /for-dig-som/ — samlingssidan. */
function renderSituationIndex(sidor) {
  const url = `${SITE}${SITUATION_BAS}/`

  const kort = sidor
    .map(
      (s) =>
        `<a class="tool" href="${SITUATION_BAS}/${s.slug}/"><strong>${escapeHtml(s.h1)}</strong>` +
        `<span>${escapeHtml(korta(s.lead, 130))}</span></a>`
    )
    .join('')

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'För dig som — Jobin',
    description: 'Ingångar till Jobin utifrån din situation.',
    inLanguage: 'sv-SE',
    url,
    hasPart: sidor.map((s) => ({
      '@type': 'WebPage',
      name: s.h1,
      url: `${SITE}${SITUATION_BAS}/${s.slug}/`,
    })),
  }

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel('För dig som söker jobb i en särskild situation'))}</title>
<meta name="description" content="Ingångar till Jobin utifrån var du står just nu: lång tid utan jobb, ny i Sverige, tillbaka efter sjukskrivning, första jobbet och mer.">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Jobin">
<meta property="og:locale" content="sv_SE">
<meta property="og:url" content="${url}">
<meta property="og:title" content="För dig som söker jobb i en särskild situation">
<meta property="og:description" content="Ingångar till Jobin utifrån var du står just nu.">
<meta property="og:image" content="${ogBildFor({ typ: 'situation' })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>

<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="${appUrl('/oversikt')}">Öppna Jobin</a>
  </div>
</header>

${vadArDetHar()}

<div class="hero">
  <div class="wrap">
    <nav class="crumb" aria-label="Brödsmulor"><a href="/">Jobin</a></nav>
    <h1>För dig som</h1>
    <p class="lead">Var du står just nu avgör vad som är nästa steg. Välj det som liknar ditt läge — varje sida leder vidare till guider och verktyg som hör dit.</p>
  </div>
</div>

<main id="innehall">
  <div class="wrap">
    <div class="tools">${kort}</div>

    <section class="cta">
      <h2>Hittar du inte ditt läge?</h2>
      <p>Guiderna täcker mer än de här sidorna gör. De går att läsa utan konto.</p>
      <a class="btn" href="/guider/">Alla guider</a>
      <a class="btn btn-ghost" href="/verktyg/">Alla verktyg</a>
    </section>
  </div>
</main>

${krisstod()}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — stöd och verktyg för dig som söker jobb.
    <a href="/guider/">Alla guider</a> · <a href="/verktyg/">Alla verktyg</a></p>
    <p><a href="/#/privacy">Integritet</a> · <a href="/#/tillganglighet">Tillgänglighet</a> · <a href="/om-oss/">Om oss</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

/**
 * Om oss-sidan (/om-oss/), KM12 (9) 2026-09-12. Data ur content/om-oss.json.
 * Ingen demo-CTA i toppen — det här är sidan som säger vem som står bakom,
 * inte en säljsida. Krisstödsblocket följer med som på alla publika sidtyper.
 */
function renderOmOss(o) {
  const url = `${SITE}/${o.slug}/`
  const stycken = (arr) => arr.map((p) => `<p>${escapeHtml(p)}</p>`).join('')
  const forVem = o.forVem.punkter
    .map(
      (p) => `<h3>${escapeHtml(p.rubrik)}</h3><p>${escapeHtml(p.text)} <a href="${p.lankHref}">${escapeHtml(p.lankText)}</a></p>`
    )
    .join('')
  const saArbetarVi = `<ul class="checklist">${o.saArbetarVi.punkter.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>
    <p>${o.saArbetarVi.lankar.map((l) => `<a href="${l.href}">${escapeHtml(l.text)}</a>`).join(' · ')}</p>`
  const kontakt = `<ul>${o.kontakt.rader
    .map((r) => `<li>${escapeHtml(r.etikett)}: <a href="mailto:${r.epost}">${r.epost}</a></li>`)
    .join('')}</ul>`

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    url,
    name: o.title,
    description: o.description,
    mainEntity: {
      '@type': 'Organization',
      name: 'Jobin',
      legalName: 'Glänne & Söner',
      url: SITE,
      founder: { '@type': 'Person', name: 'Mikael Glännström', jobTitle: 'Arbetskonsulent' },
      email: 'support@jobin.se',
      areaServed: 'SE',
    },
  }

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel(o.title))}</title>
<meta name="description" content="${escapeHtml(o.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Jobin">
<meta property="og:locale" content="sv_SE">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(o.title)}">
<meta property="og:description" content="${escapeHtml(o.description)}">
<meta property="og:image" content="${ogBildFor({ typ: 'b2b' })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>

<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="/#/login">Logga in</a>
  </div>
</header>

<div class="hero">
  <div class="wrap">
    <nav class="crumb" aria-label="Brödsmulor"><a href="/">Jobin</a></nav>
    <h1>${escapeHtml(o.h1)}</h1>
    <p class="lead">${escapeHtml(o.lead)}</p>
  </div>
</div>

<main id="innehall">
  <div class="wrap">
    <h2>${escapeHtml(o.vem.rubrik)}</h2>
    ${stycken(o.vem.stycken)}

    <h2>${escapeHtml(o.forVem.rubrik)}</h2>
    ${forVem}

    <h2>${escapeHtml(o.saArbetarVi.rubrik)}</h2>
    ${saArbetarVi}

    <section class="cta">
      <h2>${escapeHtml(o.kontakt.rubrik)}</h2>
      <p>${escapeHtml(o.kontakt.text)}</p>
      ${kontakt}
    </section>
  </div>
</main>

${krisstod()}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — stöd och verktyg för dig som söker jobb.
    <a href="/guider/">Alla guider</a> · <a href="/verktyg/">Alla verktyg</a></p>
    <p><a href="/#/privacy">Integritet</a> · <a href="/#/tillganglighet">Tillgänglighet</a> · <a href="/om-oss/">Om oss</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

/**
 * BL1 (2026-09-20) — /demo/: inloggningsuppgifterna till demokontona.
 *
 * Egen sida just för att den ska kunna vara `noindex, nofollow`. B2B-sidorna
 * är avsiktligt sökbara, och ett fungerande lösenord mot portalens riktiga
 * auth-system hörde inte hemma på en yta som Google, Wayback Machine och
 * automatiska secret-scanners läser och behåller. Datan är sandboxad och
 * återställs varje natt, men lösenordet byts aldrig — och målgruppen är
 * GDPR-medvetna kommuner.
 *
 * Sidan ligger utanför sitemap.xml (generate-sitemap.cjs läser `sidor`, inte
 * `demoSida`) och länkas bara från B2B-sidorna. Det är ingen säkerhetsgräns —
 * det är att sluta publicera uppgifterna till indexen.
 */
function renderDemo(d) {
  const url = `${SITE}/${d.slug}/`
  const kontonHtml = (d.konton || [])
    .map(
      (k) => `<div class="demokonto">
        <h3>${escapeHtml(k.roll)}</h3>
        <p><span class="etikett">E-post</span> <code>${escapeHtml(k.epost)}</code> <button type="button" class="btn btn-sm btn-ghost kopiera" data-kopiera="${escapeHtml(k.epost)}">Kopiera</button></p>
        <p><span class="etikett">Lösenord</span> <code>${escapeHtml(k.losenord)}</code> <button type="button" class="btn btn-sm btn-ghost kopiera" data-kopiera="${escapeHtml(k.losenord)}">Kopiera</button></p>
        <p><a class="btn btn-sm" href="${escapeHtml(k.lank)}">${escapeHtml(k.lankText)}</a></p>
      </div>`,
    )
    .join('')

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel(d.title))}</title>
<meta name="description" content="${escapeHtml(d.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
<style>
.demokonto{margin:1rem 0 0;padding:.75rem 0 0;border-top:1px solid rgba(0,0,0,.12)}.demokonto h3{margin:0 0 .35rem;font-size:1rem}.demokonto p{margin:.25rem 0}
.demokonto code{font-size:1rem;padding:.15rem .4rem;border-radius:.3rem;background:rgba(0,0,0,.06);user-select:all}.demokonto .etikett{display:inline-block;min-width:5.5rem;opacity:.75}
</style>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>

<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="mailto:demo@jobin.se?subject=Visning av Jobin">Boka en visning</a>
  </div>
</header>

<div class="hero">
  <div class="wrap">
    <nav class="crumb" aria-label="Brödsmulor"><a href="/">Jobin</a></nav>
    <h1>${escapeHtml(d.h1)}</h1>
    <p class="lead">${escapeHtml(d.lead)}</p>
  </div>
</div>

<main id="innehall">
  <div class="wrap">
    <p>${escapeHtml(d.noindexNot)}</p>
    <section class="cta" id="demokonton">
      ${kontonHtml}
      <p class="sr-only" aria-live="polite" id="kopiera-status"></p>
    </section>
  </div>
</main>
<script>
(function () {
  var status = document.getElementById('kopiera-status');
  document.querySelectorAll('button.kopiera').forEach(function (b) {
    b.addEventListener('click', function () {
      var text = b.getAttribute('data-kopiera');
      var klar = function () { b.textContent = 'Kopierat'; if (status) status.textContent = 'Kopierat till urklipp'; setTimeout(function () { b.textContent = 'Kopiera'; }, 2000); };
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(klar, function () { valj(b); }); } else { valj(b); }
    });
  });
  function valj(b) { var kod = b.previousElementSibling; if (kod && window.getSelection) { var r = document.createRange(); r.selectNodeContents(kod); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); } }
})();
</script>

${krisstod()}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — stöd och verktyg för dig som söker jobb.
    <a href="/guider/">Alla guider</a> · <a href="/verktyg/">Alla verktyg</a></p>
    <p><a href="/#/privacy">Integritet</a> · <a href="/#/tillganglighet">Tillgänglighet</a> · <a href="/om-oss/">Om oss</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

/**
 * FN9 (2026-10-27) — /sakerhet-och-avtal/: svaren på det kommunens IT och
 * dataskyddsombud frågar om varje gång. Data ur content/sakerhet-och-avtal.json.
 *
 * Samma yttre skal som B2B-sidorna, men innehållet är sektioner (stycken,
 * punkter, tabell) i stället för en marknadsföringsstruktur. Två val att
 * behålla: `luckor` renderas som en egen, synlig ruta efter sektionerna — den
 * ska inte kunna glömmas bort när någon lägger till en sektion — och sidan har
 * ingen pris- eller SLA-rad, för det finns inget att belägga.
 */
function renderSakerhet(o) {
  const url = `${SITE}/${o.slug}/`
  const mailto = (amne) => `mailto:dpo@jobin.se?subject=${amne}`
  const lista = (arr) => `<ul>${arr.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>`
  const stycken = (arr) => (arr || []).map((p) => `<p>${escapeHtml(p)}</p>`).join('')
  const tabell = (t) =>
    `<div class="table-wrap"><table>
      <thead><tr>${t.rubriker.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('')}</tr></thead>
      <tbody>${t.rader
        .map(
          (r) =>
            `<tr>${r
              .map((c, i) => (i === 0 ? `<th scope="row">${escapeHtml(c)}</th>` : `<td>${escapeHtml(c)}</td>`))
              .join('')}</tr>`
        )
        .join('')}</tbody>
    </table></div>`

  const sektioner = o.sektioner
    .map(
      (s) => `<section id="${escapeHtml(s.id)}">
      <h2>${escapeHtml(s.rubrik)}</h2>
      ${s.intro ? `<p>${escapeHtml(s.intro)}</p>` : ''}
      ${stycken(s.stycken)}
      ${s.tabell ? tabell(s.tabell) : ''}
      ${s.punkter ? lista(s.punkter) : ''}
      ${s.obs ? `<p><strong>Det som saknas här:</strong> ${escapeHtml(s.obs)}</p>` : ''}
      ${s.lank ? `<p><a href="${escapeHtml(s.lank.href)}">${escapeHtml(s.lank.text)}</a></p>` : ''}
    </section>`
    )
    .join('')

  const kontakt = `<ul>${o.kontakt.rader
    .map((r) => `<li>${escapeHtml(r.etikett)}: <a href="mailto:${escapeHtml(r.epost)}">${escapeHtml(r.epost)}</a></li>`)
    .join('')}</ul>`
  const factsHtml = (o.facts || []).map((f) => `<span class="chip">${escapeHtml(f)}</span>`).join('')

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    url,
    name: o.title,
    description: o.description,
    dateModified: o.uppdaterad,
    publisher: { '@type': 'Organization', name: 'Jobin', url: SITE },
  }

  return `<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(sidtitel(o.title))}</title>
<meta name="description" content="${escapeHtml(o.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Jobin">
<meta property="og:locale" content="sv_SE">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escapeHtml(o.title)}">
<meta property="og:description" content="${escapeHtml(o.description)}">
<meta property="og:image" content="${ogBildFor({ typ: 'b2b' })}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/favicon-64.png">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<a class="sr-only" href="#innehall">Hoppa till innehållet</a>

<header class="topbar">
  <div class="wrap">
    <a class="brand" href="/">Jobin</a>
    <a class="btn btn-sm" href="${mailto(o.ctaAmne)}">${escapeHtml(o.ctaLabel)}</a>
  </div>
</header>

<div class="hero">
  <div class="wrap">
    <nav class="crumb" aria-label="Brödsmulor"><a href="/">Jobin</a></nav>
    <h1>${escapeHtml(o.h1)}</h1>
    <p class="lead">${escapeHtml(o.lead)}</p>
    <div class="facts">${factsHtml}</div>
    <p><small>Senast uppdaterad ${escapeHtml(o.uppdaterad)}</small></p>
  </div>
</div>

<main id="innehall">
  <div class="wrap">
    ${sektioner}

    <section class="cta" id="luckor">
      <h2>${escapeHtml(o.luckor.rubrik)}</h2>
      <p>${escapeHtml(o.luckor.intro)}</p>
      ${lista(o.luckor.punkter)}
    </section>

    <section class="cta" id="kontakt">
      <h2>${escapeHtml(o.kontakt.rubrik)}</h2>
      <p>${escapeHtml(o.kontakt.text)}</p>
      ${kontakt}
    </section>

    <p>${o.lankar.map((l) => `<a href="${escapeHtml(l.href)}">${escapeHtml(l.text)}</a>`).join(' · ')}</p>
  </div>
</main>

${krisstod()}

<footer>
  <div class="wrap">
    <p><strong>Jobin</strong> — stöd och verktyg för dig som söker jobb.
    <a href="/guider/">Alla guider</a> · <a href="/verktyg/">Alla verktyg</a></p>
    <p><a href="/#/privacy">Integritet</a> · <a href="/#/tillganglighet">Tillgänglighet</a> · <a href="/sakerhet-och-avtal/">Säkerhet och avtal</a> · <a href="/om-oss/">Om oss</a></p>
  ${PROJEKT_BLOCK}
  </div>
</footer>
</body>
</html>
`
}

module.exports = {
  VERKTYGSRUTTER,
  skyddaNamn,
  renderOmOss,
  renderGuide,
  renderIndex,
  renderKategori,
  renderLattlast,
  renderTool,
  renderToolIndex,
  renderB2B,
  renderDemo,
  renderSakerhet,
  renderSituation,
  renderSituationIndex,
  // SE3: exporteras för byggrapporten och testerna.
  sidtitel,
  titelForLang,
  krisstod,
  TITEL_MAX,
}
