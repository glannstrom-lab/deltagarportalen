# Uppdrag: oberoende faktagranskning (innehållsomgång 22)

Du har inte skrivit texterna. Skribenterna säger själva att de kontrollerat dem — det räknas inte.
Tidigare omgångar har granskare som du hittat fel aktör (a-kassan vs Arbetsförmedlingen), föråldrade
övergångsregler, felaktiga LAS-påståenden och regler som skribenten strukit fast de var belagda.

## Läs
- Varje sida du fått (sökväg i ditt uppdrag) i sin helhet.
- Förtexten i `client/content/expansions/arkiv-2026-12-om22/fore/<slug>.md` när den finns: jämför. Har en
  BELAGD regel strukits? Har något nytt påstående tillkommit?

## Källor
- Myndighetens egen sida, läst i sin helhet med WebFetch. Ett sökutdrag är ingen källa.
- Lagtext via `https://data.riksdagen.se/dokument/sfs-<år>-<nr>.text` (LAS = sfs-1982-80, ny lag om
  arbetslöshetsförsäkring = sfs-2024-506, diskrimineringslagen = sfs-2008-567, arbetsmiljölagen = sfs-1977-1160).
- A-kassan gjordes om 2025-10-01 (inkomstvillkor, ersättning beräknad på inkomst; lag 1997:238 är ersatt av 2024:506).

## Rapportera (skriv INGA filer, ändra inget)
Per sida:
- **BELAGT FEL**: exakt citat ur texten, vad som är rätt, källans URL och ett citat ur källan, och en föreslagen ersättningsmening.
- **STRUKET MEN BELAGT**: regel som fanns i förtexten, är borta nu och går att belägga (källa + citat).
- **MISSTANKE**: sådant du inte kunde avgöra, och varför.
- Rapportera inte stil eller ton. Rapportera inte siffror som saknas — sidorna ska inte ha belopp, procent eller dagantal.
Inga "verifierat"-omdömen utan källcitat.

## Tillägg omgång 22
- **Nya lättlästa sidor** (`client/content/new-articles/lattsvenska-*.md`) har ingen förtext. Jämför i stället med den
  vanliga guide sidan förenklar (namnet står i ditt uppdrag), läst ur snapshoten:
  `node -e "const s=require('./client/content/articles.snapshot.json');console.log(s.articles.find(a=>a.slug==='<slug>').content)"`
  från projektroten. Den lättlästa sidan får inte säga något den vanliga guiden inte säger utan källa.
- Två skribenter i omgången citerade **lag 1997:238 (LAU)** om a-kassan. Den är ersatt av 2024:506 sedan 2025-10-01.
  Varje påstående om a-kassan ska prövas mot den nya lagen eller a-kassornas/IAF:s sidor.
- Skribenterna läste flera myndighetssidor bara som sökutdrag (404 på direktadressen). Försök själv hitta rätt sida.
