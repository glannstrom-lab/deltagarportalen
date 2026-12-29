# Tillgänglighetsgenomgång 2026-12-29 (förarbete till KC18)

**Detta är inte ett prov med skärmläsare.** NVDA och VoiceOver är inte körda, och ingen utomstående
eller person ur målgruppen har provat. Det återstår, och KC18 är öppen tills det är gjort.

**Gjort:** deltagarens huvudväg i prod med tangentbord (Playwright, Chromium) i 375 och 1440 px, ljust
och mörkt, samt 720 px (200 % zoom) och 320 px (400 %). Fokusordning, fokus efter dialog och sidbyte,
fasta lager, rubriker och sidledsscroll lästes ur DOM:en. Skrivande anrop besvarades i webbläsaren,
så inget sparades. axe körs redan i CI och upprepades inte.

**Röktest:** `node e2e/a11y-huvudvag-2026-12-29.cjs` (cirka 75 s). Mot prod före rättningen: 10 fel.
Mot lokal server med rättningen: 14 av 14 gick igenom (CV-rutans zoom mättes för sig).
**Kör mot prod efter nästa deploy.**

## Rättat (ej utrullat när detta skrevs)

| Fynd | WCAG |
|---|---|
| Startsidan, mobil: den stängda menyns länkar gick att tabba till, osynliga. Sidan saknade `<main>`. | 2.4.3, 2.4.7, 1.3.1 |
| `/cv`, `/job-search`, `/applications`, `/jobb` i 375/320: 104–161 px sidledsscroll (skärmläsartexten för "nästa steg") | 1.4.10 |
| Bekräftelserutor (hela portalen): fokus hamnade på `body` efter stängning | 2.4.3 |
| Profilmenyn: Escape gjorde inget, menyn stod kvar över det man tabbade till | 2.1.1, 2.4.11 |
| Sök jobb: sökförslagen stängdes inte och täckte filtren | 2.4.11 |
| Min vecka: fokus försvann vid veckobyte | 2.4.3 |
| "Dölj rådgivarna": fokus försvann | 2.4.3 |
| Hjälp: "Gå till komma igång" ledde till CV-byggaren (och motsvarande för övriga kategorier) | 2.4.4 |
| CV-guidens ruta kapades vid zoom (topp −21 px vid 720×450, −129 px vid 320×256) | 1.4.10 |
| Kakbannern kunde skymma fokuserade element | 2.4.11 |

## Det som höll

Krisstöd, "Ny ansökan", annonsdialogen, "Tyck till", paletten och mobilmenyerna fångar fokus och
lämnar tillbaka det. Skip-länkar finns, sidbyten läses upp ("Du är nu på …"), fel vid inloggning har
`role="alert"`, träffantalet i jobbsöket har statusroll, inga animationer löpte med minskad rörelse,
och fokusringen syntes i båda teman.

## Kvar

1. **CV-byggaren har två `<main>`:** förhandsgranskningens mallar (`components/cv/templates/`, även
   använda i PDF:en) har egna. Förslag: byt till `div` i mallarna och kontrollera utskriften.
2. **Sökförslagen** är tabbstopp ett och ett. Comboboxmönstret vill ha piltangenter och
   `aria-activedescendant`.
3. **Inloggningen:** fel markerar inte fälten (`aria-invalid`) och fokus flyttas inte (`Login.tsx`).
4. **Kakbannern vid 320×256** tar cirka 70 % av höjden tills man svarat.
5. **Hubbsidan `/jobb`:** verktygskorten har inga rubriker, så bara sidrubriken går att hoppa till.
6. **Profilmenyn** säger `aria-haspopup="menu"` men är en vanlig länklista.

## Inte prövat

Skärmläsare, röststyrning, Firefox och Safari, riktig telefon, textavstånd (1.4.12), Windows
kontrastläge, AI-svaren och deras uppläsning (anropen spärrades), att skicka meddelande eller spara
(för att inte skriva), och CV-byggarens steg 1–4 fält för fält.
