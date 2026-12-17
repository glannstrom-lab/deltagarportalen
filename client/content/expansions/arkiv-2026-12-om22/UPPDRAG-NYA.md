# Uppdrag: nya guider (innehållsomgång 22)

## Läs först, i sin helhet
- `client/content/new-articles/BRIEF.md` — reglerna. De är hårda.
- `client/content/new-articles/_befintliga-slugs.txt` — allt som redan finns. Länka bara till sluggar som står där.
- Förlagor: `client/content/new-articles/omgang-21/lattsvenska-tjanstgoringsintyg.md` (lättläst),
  `client/content/new-articles/omgang-21/lattsvenska-introduktionsjobb.md` (lättläst med regelinnehåll) och
  `client/content/new-articles/omgang-21/_meta.A.json` (metadataformen).
- Den befintliga vanliga guiden om samma ämne (anges i ditt uppdrag): läs den i prod-snapshoten med
  `node -e "const s=require('./client/content/articles.snapshot.json');console.log(s.articles.find(a=>a.slug==='<slug>').content)"`
  körd från projektroten. Din lättlästa sida får inte säga något som den vanliga guiden inte säger,
  om du inte belagt det på myndighetens egen sida.

## Varför de här ämnena
Ditt underlag med sökfrågorna: `client/content/expansions/arkiv-2026-12-om22/_underlag.<DIN BOKSTAV>.md`.
Underlaget visar sökfrågorna mot den VANLIGA guiden om samma ämne. Ingen av dem har en lättläst
version i dag. Lättlästa "Vad betyder …?"-sidor har tidigare rankat på plats 2–10. Välj ingress och
rubriker efter de enkla frågorna i underlaget ("vad är …", "vad betyder …").

## Regler, ordagrant ur proceduren
- **Ingen siffra som är en regel.** Mekanism, beslutsfattare, myndighetens startsida. Aldrig
  belopp, dagantal, procent, åldersgränser, antal timmar.
- **Inga obelagda generaliseringar**: "de flesta", "många upplever", "forskning visar", "oftast",
  "normalt", "vanligtvis". Fem omgångar har fällts på det här.
- Titel ≤ 60 tecken, `summary` ≤ 155 tecken. Lättläst 250–450 ord, vanlig guide 700–1200 ord.
- Varje "Läs mer om …" är en riktig markdown-länk: `[text](/knowledge-base/article/<slug>)`.
- **Varje myndighet som nämns länkas till sin startsida** vid första förekomsten
  (`https://arbetsformedlingen.se`, `https://www.forsakringskassan.se`, `https://www.csn.se`,
  `https://www.uhr.se`, `https://www.1177.se`, `https://www.av.se`, `https://www.do.se`,
  `https://www.skatteverket.se`, `https://www.polisen.se`). Minst en extern länk per sida.
- **Frågor av typen "måste jag", "kan jag tacka nej", "förlorar jag pengar":** inget lugnande Ja
  eller Nej utan belägg. Skriv vem som avgör och var läsaren kan fråga.
- **Reformerade regelverk:** a-kassan gjordes om 2025-10-01 (inkomstvillkor, månadsansökan; inget
  "arbetsvillkor", inget "kassakort", undvik ordet "grundersättning"). LAS säger "sakliga skäl".
  Allmän visstid är ersatt av särskild visstid. Sanktionerna för programdeltagare ändrades
  2026-06-01. Etableringsersättningens tillägg ändrades 2026-09-01.
- Kontrollera hur något fungerar med WebSearch/WebFetch mot **myndighetens egen sida**, inte mot
  leverantörer, fack eller minnet. Kan du inte belägga något: utelämna det.
- Ingen `# H1`. Ingen kursiv för betoning, inga emojis, inga utropstecken.
- Sluggen ska vara exakt den du fått.

## Leverans
- `client/content/new-articles/<slug>.md` per artikel.
- `client/content/new-articles/_meta.<DIN BOKSTAV>.json` med alla dina slugs (form som förlagan).
- **Rör inga andra filer. Kör inte `content:new`, `apply-expansions` eller något mot prod. Kör inte git.**

## Rapportera mätvärden, inte "verifierat"
Per artikel: titel + teckenantal, summary + teckenantal, ordantal, antal externa länkar, vilka
myndighetssidor du läste för att belägga påståendena, och vad du utelämnade för att du inte kunde belägga det.

## Tre fel som tidigare omgångar gjort — undvik dem
- **Ingen jag- eller vi-form om ditt eget arbete i texten.** "Vi har inte kunnat belägga", "det jag kunde läsa"
  hör hemma i rapporten, aldrig i artikeln. Läsaren ska inte se arbetsprocessen.
- **Läs hela myndighetssidan med WebFetch**, inte bara sökutdraget. Ett sökutdrag är ingen källa.
- Kontrollera att varje intern länk `/knowledge-base/article/<slug>` står i `_befintliga-slugs.txt`.
