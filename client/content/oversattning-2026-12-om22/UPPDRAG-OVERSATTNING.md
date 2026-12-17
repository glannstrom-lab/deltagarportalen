# Uppdrag: engelsk översättning (innehållsomgång 22)

Källan är `kalla/<slug>.md` (rad 1 `TITEL:`, rad 2 `SUMMARY:`, tom rad, brödtext). Skriv `en/<slug>.md`:

    TITLE: ...
    SUMMARY: ...
    (tom rad)
    brödtext

Förlaga: `client/content/oversattning-2026-12-om21/kalla/a-kassa-sa-fungerar-det.md` och `oversattning-2026-12-om21/en/a-kassa-sa-fungerar-det.md`.

## Regler
- Läsaren är oftast nyanländ och har varken svenska eller engelska som modersmål. Skriv enkel, entydig engelska (ungefär B1): korta meningar, vanliga ord, inga idiom.
- **Svenska myndighets- och systemnamn översätts aldrig**: Arbetsförmedlingen, Försäkringskassan, Skatteverket, Migrationsverket, a-kassa, Mina sidor, komvux, sfi, yrkeshögskola, Rusta och matcha, etableringsprogrammet m.fl. Ge en kort engelsk förklaring inom parentes vid första förekomsten, t.ex. "Arbetsförmedlingen (the Swedish Public Employment Service)".
- Översätt allt innehåll, stryk inget och lägg inte till något. Samma rubrikstruktur.
- **Länkmålen ändras inte** — bara länktexten. `[text](/knowledge-base/article/<slug>)` behåller sin slug; externa adresser är oförändrade.
- **Inga nya siffror.** Siffror som finns i källan (datum, telefonnummer) behålls exakt.
- TITLE ≤ 60 tecken, SUMMARY ≤ 155 tecken. Ingen `# H1`.
- Skriv bara filerna i `en/`. Rör inget annat. Kör inte git eller något skript mot prod.

Rapportera per sida: titel- och summarylängd, och om något i källan var oklart.
