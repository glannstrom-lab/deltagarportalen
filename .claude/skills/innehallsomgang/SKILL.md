---
name: innehallsomgang
description: Kör en komplett innehållsomgång i spår K — mät i Search Console, skicka ut Sonnet-agenter som skriver nya guider, slipar befintliga sidor och verktygssidor, faktagranska oberoende, översätt till engelska, skriv till prod och verifiera bygget. Använd när Mikael säger "fortsätt jobbet med seo", "slipa på befintligt", "skicka ut sonnetagenter och skriv nya seo anpassade landningssidor och innehåll", "kör en innehållsomgång", "ny omgång", "fler guider", "översätt guiderna", eller ber om nytt publikt innehåll till jobin.se.
---

# Innehållsomgång — spår K

Proceduren är körd nio gånger (omgång 3–6, 8, 9, 10, 11, 12). Följ den. Uppfinn inte en ny.

**Push är deployen.** Den här skillen stannar före `git push` och lämnar
beslutet till Mikael. Artiklarna skrivs däremot till prod-databasen som en del
av omgången — det är reversibelt med `--rollback`.

---

## Ordningen när en omgång både skriver nytt och slipar

1. Mät (steg 3 och K4 nedan). Säg om föregående omgång inte går att mäta än.
2. Städa båda katalogerna (steg 1).
3. Skicka ut skrivare, slipare och verktygssidor samtidigt. Bokstäver: A–D nytt, E–K slipning.
4. Maskinell granskning och handläsning (steg 5).
5. Oberoende faktagranskare på regelsidorna. Rätta.
6. Översätt sidor som redan har `content_en`.
7. Fråga Mikael, och skriv sedan i den här ordningen: `content:new`, `apply-expansions`, `apply-oversattningar`, `content:refresh`, `content:triage`.
8. Räkna om artikeltalet (steg 6), bygg och kör `verify` (steg 7), släpp med skillen `slapp`.

---

## 1. Städa katalogen

Förra omgångens filer ligger kvar i `client/content/new-articles/` och skulle
fälla valideringen (sluggarna finns nu i snapshoten). Arkivera dem:

```bash
cd client/content/new-articles
mkdir -p omgang-<N-1>
mv _meta.*.json _inlagda.json omgang-<N-1>/
for f in *.md; do [ "$f" = "BRIEF.md" ] || mv "$f" omgang-<N-1>/; done
```

Slipade sidor ligger kvar i `content/expansions/` på samma sätt, och `apply-expansions` läser varje `.md` där. Arkivera dem också:

```bash
cd client/content/expansions
mkdir -p arkiv-om<N-1>/slipat
mv *.md _metadata.json arkiv-om<N-1>/slipat/   # _backup.json stannar
```

Äldre arkiv heter `arkiv-2026-11` (omgång 11) och `arkiv-2026-11-om12` (omgång 12).

`BRIEF.md` och `_befintliga-slugs.txt` stannar kvar. Uppdatera rubrikraden i
`BRIEF.md` till rätt omgångsnummer.

## 2. Regenerera sluglistan

Agenterna får inte gissa vad som redan finns.

```bash
cd client && node -e "
const fs=require('fs');const s=require('./content/articles.snapshot.json');
const rader=[...s.articles].sort((a,b)=>a.slug.localeCompare(b.slug))
  .map(a=>a.slug.padEnd(46)+a.category_key.padEnd(20)+a.title);
fs.writeFileSync('content/new-articles/_befintliga-slugs.txt',
 '# Alla '+s.articles.length+' slugs som redan finns i prod-tabellen articles.\n\n'+rader.join('\n')+'\n','utf8');
console.log('sluglista:',rader.length);"
```

## 3. Mät luckorna — gissa aldrig

Matcha kandidatämnen mot **titel och ingress**, inte mot brödtext. En
brödtextmatchning ger falskt "FINNS" på varje förbipassering.

```bash
node -e "
const s=require('./content/articles.snapshot.json');
const amnen={'<ämne>':/<regex>/i, /* … */};
for(const [namn,re] of Object.entries(amnen)){
  const t=s.articles.filter(a=>re.test(a.title+' '+(a.summary||'')));
  console.log((t.length?'FINNS ':'LUCKA ')+namn.padEnd(36)+t.map(x=>x.slug).join(', '));
}"
```

Redovisa luckorna för Mikael innan du skriver — de tidigare omgångarnas ämnen
valdes så, och det är därför ingen av dem kannibaliserar en befintlig sida.

## 4. Skicka ut agenterna

Fem innehållskluster à fem artiklar plus en agent för landningssidor är den
storlek som fungerat. Alla `model: sonnet`, alla i **ett** meddelande så de kör
parallellt. Exklusiva filer per agent: en `_meta.<BOKSTAV>.json` var,
landningssideagenten äger `content/tools.json` ensam.

**Ber Mikael om Haiku (omgång 16–17, 2026-11-28):** Haiku duger för lättlästa sidor
som förenklas ur en redan faktagranskad guide, och för att slipa råd- och intervjusidor.
På regelsidor hittade Haiku-skribenterna på mindre men strök mer: trygghetsanställning
gick från 692 till 411 ord. De skrev också texter som motsade sig själva ("vi har inte
kunnat belägga" och "det jag kunde läsa" i brödtexten), och läste ofta bara sökutdrag
i stället för hela myndighetssidan. Haiku-faktagranskarna gav ändå användbara fynd,
men varje fynd måste prövas: två av dem byggde på en dom från 2006 och på ett
sökutdrag. Lägg alltså regelsidorna i omgången med lättläst-av-befintligt, och skriv in
i uppdraget att jag- och vi-form om det egna arbetet hör hemma i rapporten, aldrig i texten.

**Omgång 19–20 (2026-11-30, Haiku igen) bekräftade mönstret och gav tre tillägg:**
- Haiku-slipare stryker *belagda* regler när de inte hittar källan själva (hälsoskäl som giltig
  anledning, förordning 2024:1350 11 §; skriftlig information, LAS 6 c §). Uppdraget kräver nu en
  OBELAGT-lista ("kvar" / "struket" med motivering) i stället för tyst strykning — det gjorde
  omgång 20:s rapporter granskningsbara. Lägg raden i UPPDRAG-SLIPNING.md.
- Faktagranskare som läser lagtext via `https://data.riksdagen.se/dokument/sfs-<år>-<nr>.text`
  hittar mest: fel aktör (Arbetsförmedlingen vs a-kassan), fel övergångsregel ("började före"
  i stället för "pågående" ersättningsperiod), fyra LAS-fel. riksdagen.se:s HTML-sida gav HTTP 500
  för flera agenter; `.text`-adressen fungerade.
- Granskarnas fynd är inte facit: tre av ungefär fyrtio var fel (utvecklingsersättningens fasta
  belopp, "domar kommer alltid som brev", bemanningsexemplen som står i lagens 5 §). Kontrollera
  de viktigaste själv mot källan med curl innan du ändrar.
- `guides-avskaffade-regler.test.ts` gav falsklarm på "aktivitetsstöd med grundbelopp" (Försäkringskassans
  gällande term) och på en negation om länsstyrelsen. Mönstren är nu avsmalnade och mutationstestade —
  smalna av grinden när den har fel, stryk inte en korrekt mening för att bli grön.
- `kurser.test.ts` fäller när en slipad sida byter `reading_time`. Synka `src/data/kurser.ts` mot snapshoten
  direkt efter `content:refresh`.

Varje agentuppdrag ska innehålla, ordagrant:

- Läs `BRIEF.md` och `_befintliga-slugs.txt` i sin helhet först.
- Läs en färdig fil ur föregående omgångs katalog som förlaga.
- Exakta slugs och vinklar — låt inte agenten välja ämne själv.
- Sluglistan över vad den **inte** får överlappa, med "länka i stället".
- **Ingen siffra som är en regel.** Mekanism, beslutsfattare, myndighetens
  startsida. Aldrig belopp, dagantal, procent, åldersgränser.
- **Inga obelagda generaliseringar.** "De flesta arbetsgivare", "många
  upplever", "forskning visar". Fem omgångar har fällts på det här.
- Titel ≤ 60 tecken, `summary` ≤ 155, 700–1200 ord (250–450 lättläst).
- Varje "Läs mer om …" ska vara en riktig markdown-länk.
- **Varje myndighet som nämns ska länkas till sin startsida** vid första
  förekomsten. I omgång 6 saknade 14 av 25 artiklar externa källänkar — ett helt
  kluster hade noll, för agenten kopierade förlagans praxis i stället för att
  följa briefen. Det slår hårdast i artiklarna om ersättning och utsatta lägen,
  där läsaren behöver en klickbar väg vidare.
- **Kör inte `content:new`** — det görs centralt.
- Rapportera **mätvärden**, inte "verifierat".

## 5. Granska oberoende — agenternas egenrapport räknas inte

Fem omgångar i rad har agenterna rapporterat sitt arbete som rent, och fem
gånger har egen mätning hittat fel de missat. Kör alltid:

```bash
npm run content:granska    # scripts/granska-nya-artiklar.cjs (2026-09-20)
grep -nE "de flesta|många som|forskning visar|studier visar" *.md
grep -nE "[0-9]" *.md | grep -vE ":[0-9]+:[0-9]+\. "
```

Grinden finns nu på riktigt och är mutationstestad åt båda håll: den fäller på
fjorton olika fel (för få eller för många ord, titel > 60, summary > 155,
slugkrock mot prod, `category_key` utanför mängden, noll externa länkar, rå
`# H1`, obelagd generalisering, `.md` utan meta, meta utan `.md`, dubblett
mellan två `_meta`-filer) och släpper igenom en ren omgång. Den tar en katalog
som argument, så den går att pröva mot en provkatalog utan att röra den skarpa
omgången.

Den **varnar** dessutom — utan att fälla — för siffror som ser ut som regler och
för "Läs mer om …" utan markdown-länk. Varningarna ska läsas, inte hoppas över:
det är där ett belopp eller en död hänvisning slinker igenom.

```bash
# Källänkar: vilka filer saknar dem helt?
for f in *.md; do [ "$f" = "BRIEF.md" ] && continue;   [ "$(grep -c 'https://' "$f")" = "0" ] && echo "0 länkar: $f"; done
```

Kontrollera dessutom **för hand**:
- **läslistan "ATT LÄSA FÖR HAND" som grinden skriver ut.** Sedan omgång 10 listar den varje
  rakt Ja/Nej-svar på en villkorad fråga och varje "normalt"-konsekvens. I omgång 10 pekade
  den ut tre sakfel. Läs varje rad mot källa — tysta den inte.
- **varje regelartikel mot myndighetens egen sida, inte mot agentens källor.** Omgång 10: en
  klickväg på Mina sidor kom från leverantörers webbplatser, inte från Arbetsförmedlingen; en
  sjukanmälan pekade på fel myndighet. Och briefen är ingen källa — en agent rättade min.
- **begrepp ur reformerade regelverk.** A-kassan gjordes om 2025-10-01 (inkomstvillkor i
  stället för arbetsvillkor, ingen grundersättning, månadsansökan i stället för kassakort),
  sanktionerna för programdeltagare 2026-06-01, lönegarantin 2025-02-01,
  etableringsersättningens tillägg 2026-09-01. Hittar du ett gammalt begrepp i en ny text:
  sök den BEFINTLIGA korpusen också, på båda språken (`content_en` finns bara i prod), och
  lägg en rad i `src/test/guides-avskaffade-regler.test.ts`
- **varje fråga av typen "måste jag", "kan jag tacka nej", "förlorar jag".** Omgång 9:
  agenterna lydde sifferförbudet och ersatte regeln med ett lugnande "Nej", "oftast, ja"
  och "normalt en varning" — alla tre fel på ett sätt som kan kosta läsaren ersättningen,
  och ingen grind ser dem. Hittar agenten en regeländring ska den stå i texten, inte bli
  "fråga din handläggare"
- att juridiska begrepp inte är föråldrade (omgång 4 skrev "saklig grund" fyra
  år efter att LAS bytt till "sakliga skäl")
- att programmet/stödet fortfarande finns (omgång 5: extratjänsten och
  studiestartsstödet var avvecklade)
- att sluggen är rättstavad — den blir URL:en för all framtid

## 6. Skriv till prod

```bash
cd client
npm run content:new                    # torrläge, validerar allt
npm run content:new -- --skriv --yes   # skriver till prod, efter Mikaels ja
node scripts/apply-expansions.cjs --skriv --yes              # slipade sidor
node scripts/apply-oversattningar.cjs <katalog> --skriv --yes # engelskan
npm run content:refresh                # snapshot ur prod
npm run content:triage -- --skriv      # publiceringslistan
```

Räkna sedan om artikeltalet: det står i `content/tools.json` (posten `kunskapsbank` och `_kommentar`) och i `CLAUDE.md`. Bygget fäller om `tools.json` inte stämmer. De publika guidesidorna syns inte förrän efter push, men portalen läser databasen direkt.

## 7. Bygg och verifiera

```bash
npm run build          # prerender + sitemap
npm run verify         # hela grinduppsättningen, inkl. coverage
```

Kontrollera i **byggd HTML**, inte i källkoden: en `<h1>` per sida, `<title>`
och canonical rätt och unika, JSON-LD som parsar, krisstödsblocket närvarande,
ingen rå markdown, sidan i sitemapen, och att varje `/guider/<slug>/`-länk har
en sida i `dist/`. (Portallänkar, `href="/knowledge-base/…"`, fäller bygget
självt sedan omgång 9 — 73 sidor ledde till startsidan i sju veckor innan
någon läste den byggda sidan i stället för källan.)

### Sidbilder till nya sidor

Varje publik sida har en fotobild i hjälteblocket (`public/guidebilder/<nyckel>.webp`,
sedan 2026-11-09). En ny guide utan bild bygger ändå, men utan bild. Kör

```bash
npm run guidebilder -- --saknas      # listar sidor utan bild, exit 1 om några
```

och generera de saknade i ElevenLabs med `recraft-v4.1-flash` (48 krediter per bild),
en tagning per sida, prompt = `STIL_PROMPT` i `client/scripts/lib/guidebild.cjs` + ett
konkret motiv på engelska (förlagorna: `design-source/sidbilder-seo/omgang-*-motiv.json`). Lägg originalen i
`design-source/sidbilder-seo/raw/<slug>.webp` och kör `npm run guidebilder`.
Titta på bilderna (kontaktark) innan commit: ansikten i fokus, läsbar text och logotyper är fel.

**Rör aldrig ett tak för att bli grön.** Taken står i `CLAUDE.md` och i takskripten.
Sänk dem när du betalar av, höj dem aldrig.

Hela släppproceduren, inklusive verifiering av deployen, ligger i skillen
**`slapp`**. Den här skillen stannar före push. Kontrollera efter deployen att en ny
`/guider/<slug>/` svarar 200 på jobin.se och att en rättad mening är live.

## Slipa befintliga sidor (omgång 11)

Mätningen 2026-11-04 visade att klicken uteblir på plats 7–10, så en omgång kan lika gärna
vara slipning. Hämta fråga × sida (`docs/gsc/jobin-fragor-sida-<datum>.json`, paginera) och
ge varje agent sidans frågor, titel och förtext.

- **Slipa aldrig om en sida som slipats i de två senaste omgångarna** — effekten syns inte i
  28-dagarsdatan än. Uteslut dem med `find content/expansions/arkiv-* -path '*slipat*' -name '*.md'`.
  Omgång 13: ett filter som läste `arkiv-2026-11/` i stället för `arkiv-2026-11/slipat/` lade
  21 av 21 nyss slipade sidor på sliplistan — och de såg ut som de bästa kandidaterna, för det
  var just därför de valts förra gången.
- **`apply-expansions` läser VARJE `.md` i `content/expansions/`.** Arkivera förra omgångens
  filer och `_metadata.json` först, annars skrivs gamla texter över nyare rättelser i prod.
  Underlagsfiler och förtexter hör hemma i `arkiv-<år>-<mån>/`, aldrig i katalogens topp.
- Agenterna skriver `<slug>.md` + `_meta.<X>.json`. Slå ihop till `_metadata.json` centralt.
- `content:granska` kan inte köras på slipade sidor (den fäller på slugkrock). Mät ord, titel,
  summary, länkar, siffror och föråldrade begrepp med ett eget skript.
- Agenterna ska lista **SAKÄNDRINGAR**: `apply-expansions` rör bara svenskan och `content_en`
  blir efter. Mät `content_en is not null` och för in resten i roadmapen.
- En kortad artikel kan ändra `reading_time`, och `src/data/kurser.ts` har en kopia.
  `kurser.test.ts` fäller. Synka mot snapshoten.

## Engelskan och den oberoende faktagranskningen (omgång 12)

- **Engelskan skrivs med `scripts/apply-oversattningar.cjs <katalog>`.** Katalogen har `kalla/<slug>.md` och `en/<slug>.md`, se `content/oversattning-2026-11/`. Skriptet fäller på ändrade länkmål, nya siffror och skadade krisnummer, och sparar prods text först. Översätt EFTER faktagranskningen, annars översätts felen.
- **Skicka alltid oberoende faktagranskare på regelsidorna, skilda från författarna.** Be om BELAGT FEL och MISSTANKE, med citat och källa. Omgång 12: två granskare gav ett tiotal rättelser efter att författaragenterna själva sagt att de kontrollerat sidorna. Även de missade mindre än handläsningen av LAS: läs lagtexten själv på det som är viktigast.
- **En portalrutt i brödtexten är tillåten.** `[x](/cv)` skrivs om till `/verktyg/cv/` vid prerendering. Bygget fäller om en rutt ur `tools.json` blir kvar.
- **Lägg inte skript med snedstreck i regex i en heredoc via Bash-verktyget.** `\/` blev `/` och två ändringar gick förlorade tyst. Använd Edit.

## Skrivspärren i Supabase-CLI:n (sedan CLI 3.0)

`supabase db query` vägrar i agentläge utan `--read-only` (läsning) eller `--yes` (skrivning).
Lässkripten har `--read-only`. `content:new` och `apply-expansions` skickar `--yes` vidare
**bara när flaggan anges**. Fråga Mikael först, och använd inte MCP-verktyget som omväg.
`--read-only` saknas fortfarande i andra skript, som `schema:refresh` och `grants:refresh`.

## Fällor som kostat tid

- **En ny prerenderad sidtyp rör fyra ställen:** `prerender-guides.cjs`,
  `generate-sitemap.cjs`, `scripts/lint-links.cjs` och
  `src/test/guides-krisstod.test.ts`. Missar du länkgrinden blir `verify` röd.
- **Varje nytt `t()`-anrop kräver nyckel i BÅDA locale-filerna.** Grinden bor i
  coverage-sviten, inte i `lint:ci` — en agent som kör "linten" ser den aldrig.
  Sätt in nycklarna med `scripts/i18n-infoga-nycklar.cjs` (`addKeys` returnerar
  `{text, insatta, konflikter}`), aldrig genom att serialisera om filen.
- **Länka aldrig till en prerenderad sida med `<Link to>`** — HashRouter gör den
  död. `<a href>` gäller.
- **En ny grind hör hemma i skillen `grind`** — den beskriver hur man gör en
  vakt som faktiskt kan falla, och mutationstestningen som avgör det.
- **K4:s regel:** ingen omgång utan mätning från den föregående. Kör `node docs/gsc/hamta.mjs docs/gsc`
  och välj ämnen ur datan. Search Console-åtkomsten fungerar, så det finns ingen ursäkt.
  `hamta.mjs` hämtar inte fråga × sida. Den filen tas fram med samma anrop, `dimensions: ['query','page']`
  och `startRow`-paginering, och sparas som `docs/gsc/jobin-fragor-sida-<datum>.json`.
- **Ge inga organisationsexempel i uppdraget som du inte själv kontrollerat.** Omgång 11: jag
  skrev `tsn.se` som exempel, och agenten fyllde på ur minnet att TSN är för arbetare (rätt:
  TSL). Grinden såg det inte, men handläsningen gjorde det.
- **Lägg aldrig text med backtick i `node -e` eller en bash-sträng.** Skalet kör dem som
  kommandon och sluggarna faller tyst bort. Skriv texten till en fil.
