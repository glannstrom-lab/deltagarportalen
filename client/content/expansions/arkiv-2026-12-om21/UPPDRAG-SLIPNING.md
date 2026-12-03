# Uppdrag: slipa befintliga guider (innehållsomgång 21)

Sidorna syns i Google men får nästan inga klick. Ditt jobb är att göra titel, summary och de
första meningarna till det läsaren faktiskt söker efter, och att rätta det som är fel i texten.

## Läs först
- `client/content/new-articles/BRIEF.md` hela. Ärlighetsreglerna, tonen och formatet gäller här.
- Ditt underlag `client/content/expansions/arkiv-2026-12-om21/_underlag.<KLUSTER>.md`.
- Förtexterna `client/content/expansions/arkiv-2026-12-om21/fore/<slug>.md`.
- Förlaga: `client/content/expansions/arkiv-2026-11-om20/slipat/tillbaka-till-jobb-efter-sjukskrivning.md`.
- `client/content/new-articles/_befintliga-slugs.txt` (länka bara till sluggar som finns där).

## Leverans
- `client/content/expansions/<slug>.md`: hela brödtexten, ingen `# H1`.
- `client/content/expansions/_meta.<KLUSTER>.json`: `{ "<slug>": { "title": "...", "summary": "..." } }`.
- Rör inga andra filer. Kör aldrig `apply-expansions`, `content:new` eller något mot prod.

## Regler
- **Titel ≤ 60 tecken, summary ≤ 155.** Använd läsarens ord ur frågelistan, som en mening en
  människa skrivit. Ändra inget som redan fungerar utan skäl.
- **Ingressen svarar direkt** på sidans största fråga, på ett sätt som är sant.
- **Långsvansfrågor** får en egen `## `-rubrik eller en `### ` under `## Vanliga frågor` när de
  hör till sidan. Frågor som inte hör till sidan (till exempel "varumärke byggföretag") ignoreras.
- **Ingen siffra som är en regel.** Inga belopp, procent, dagantal, åldersgränser. Mekanism,
  beslutsfattare, länk till myndigheten. Hittar du en sådan siffra i förtexten: ta bort den.
- **Inga obelagda generaliseringar**: "de flesta", "många upplever", "forskning visar", "oftast",
  "normalt". Finns de i förtexten: stryk eller belägg.
- **Fyll inte ut.** Ingen stor längdökning för Googles skull. Bevara det som är bra.
- **Sakgranskning.** Kontrollera varje regelpåstående mot myndighetens egen sida med WebSearch
  och WebFetch, inte mot leverantörer, fack eller minnet. Briefen är ingen källa. Kan du inte
  belägga något: ta bort det och säg det i rapporten.
- **Frågor av typen "måste jag", "kan jag tacka nej", "förlorar jag":** inget lugnande Ja/Nej
  utan belägg. Sådana svar kan kosta läsaren ersättningen.
- **Reformerade regelverk:** a-kassan 2025-10-01 (inkomstvillkor, månadsansökan, inget
  arbetsvillkor eller kassakort; undvik ordet grundersättning), sanktioner för programdeltagare
  2026-06-01, lönegarantin 2025-02-01, etableringsersättningens tillägg 2026-09-01. LAS säger
  "sakliga skäl". Allmän visstid är ersatt av särskild visstid. Kontrollera stöd och program
  som kan vara avvecklade.
- **Varje myndighet som nämns länkas** till sin startsida eller stabila avdelningssida vid
  första förekomsten. Varje "Läs mer om ..." är en riktig markdown-länk till
  `/knowledge-base/article/<slug>`.
- Ingen kursiv för betoning, inga emojis, inga utropstecken.

## Rapportera mätvärden
Per sida: titel + längd, summary + längd, ord före/efter, antal externa länkar. Lista sedan
**SAKÄNDRINGAR** (vad som var fel, med källa) och vad du inte kunde belägga. Skriv inte "verifierat".

## Tre fel som tidigare omgångar gjort — undvik dem
- **Korta inte en regelsida kraftigt.** En tidigare slipning tog en sida från 692 till 411 ord och tappade
  innehåll läsaren behövde. Håll ordantalet inom ungefär ±15 % av förtexten, om du inte stryker fel.
- **Ingen jag- eller vi-form om ditt eget arbete i texten.** "Vi har inte kunnat belägga", "det jag kunde läsa"
  hör hemma i rapporten, aldrig i artikeln.
- **Läs hela myndighetssidan med WebFetch**, inte bara sökutdraget. Ett sökutdrag är ingen källa.
- **Stryk inte en regel bara för att du inte hittade den.** Om förtexten säger något som låter som en regel och du inte
  kan belägga den: skriv det i rapporten som "OBELAGT, kvar i texten" eller "OBELAGT, struket" med motivering. Förra
  omgången ströks två belagda regler (hälsoskäl vid egen uppsägning, skriftlig information enligt LAS 6 c §) som
  faktagranskaren sedan fick lägga tillbaka. Lagtext läses på riksdagen.se.

## Tillägg omgång 21
- **OBELAGT-listan är obligatorisk i rapporten**: varje regelpåstående du inte kunde belägga, med "kvar" eller "struket" och motivering.
- **Lagtext läses via `https://data.riksdagen.se/dokument/sfs-<år>-<nr>.text`** (till exempel `sfs-1982-80.text` för LAS). riksdagen.se:s HTML-sidor ger ofta HTTP 500.
- **SAKÄNDRINGAR** ska listas separat, eftersom den engelska versionen översätts om efteråt bara för sidor med sakändringar.
- Lättlästa sidor (`lattsvenska-*`, `latt-svenska-*`): 250–450 ord, korta meningar, ett budskap per mening.
