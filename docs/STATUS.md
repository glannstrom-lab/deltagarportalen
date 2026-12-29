# STATUS: vad som väntar, vad som går att bygga

**Datum: 2026-12-29.** En läsvy över `docs/ROADMAP.md`, inte en ny plan. Sök på ID:t.
Prövat mot commit `48c67d9e` (CI och deploy gröna), prod-databasen (bara läsning) och GitHubs publika uppgifter.
Dagens pass är infört: AIX12/19/20/22, KA2, ST2, DV1, KC18-rättningar, statussidan (KC7), CV utan konto (G14) och åtta uppläsningar.

## 1. Väntar på ditt ja eller beslut (dyrast att vänta först)

### Har datum eller rör uppgifter och pengar nu
| ID | Vad det gäller | Du avgör | Min rekommendation |
|---|---|---|---|
| **KSL19** | Kommunens första rapport till IVO lämnas 1–31 jan 2027. Portalen skiljer inte på de två sorternas anvisning (4 a och 4 d §). | Ett nytt fält i databasen. | Ja om en riktig kommun ska rapportera nu. Annars efter januari. Kontrollera lagtexten först. |
| **GD1** | Policyn säger att AI kräver samtycke. Servern kräver det bara för fyra funktioner. | Fråga alla, eller ändra texten. | Ändra texten så den stämmer, och låt juristen välja grund. |
| **BS2** | Jurist om AI-förordningen, signera konsekvensbedömning och register, avtal med OpenRouter. Deadline 2 aug 2026 har passerat. | Boka jurist och signera. | Gör före första kommunavtalet. |
| **BS3** | Koden är öppen för alla. Ett gammalt, bytt lösenord ligger i historiken. | Publik eller privat. | Privat före första upphandlingen. Releasekontrollen via GitHubs öppna API behöver då en inloggning. |
| **DP1** (företag) | Kontaktpersoner hos arbetsgivare sparas utan bestämd rättslig grund. | Grunden. | Skriv "berättigat intresse" för inbjudan tills avtalet (AG9) finns. |
| **DP2** | Organisationsnummer för enskild firma är personens personnummer. | Hur det hanteras. | Visa och spara det bara där det behövs. |
| **AG9-rest** | Företagsuppgifter gallras aldrig. Inget av de nattliga jobben rör dem. | Hur länge de sparas. | 2 år efter avslutad placering, 12 månader för förslag utan svar. |

### Drift och säkerhet
| ID | Du avgör | Min rekommendation |
|---|---|---|
| **AT4, SFT2** | Ett nytt nattligt jobb i `vercel.json`, så att notiser om plan och frånvaro också mejlas. | Ja, 15 min. |
| **DV3** | Skapa konto hos en övervakare och lägg adressen i `BACKUP_PING_URL` (den saknas i dag). | Ja, 10 min. |
| **DV4** | Återställningsprov även av inloggningskonton. Kopierar riktiga uppgifter till ett tillfälligt projekt. | Ja, och radera projektet samma dag. |
| **DR3** (`main`) | Skydd för huvudgrenen. | Stäng av radering och force-push nu. Krav på gröna kontroller ändrar arbetssättet, vänta. |
| **DR1b, BP9/DP4** | Nya kontrollsteg i GitHub: felrapporteringen är på, och edge-testerna körs. | Ja till båda. |
| **DR3** (gallring) | Ingen läser om gallringsjobben misslyckas. Inga fel i historiken i dag. | Ja till en liten ändring i databas eller arbetsflöde. |
| **OM11-5** | Gå över till Supabase CLI v3 i GitHub och byta `--linked` mot `--remote`. | Gör medvetet efter januari, före v4. |
| **KSL25** | Krav på tvåsteg för personal, betald Supabase med återställning, läslogg på servern. | Tvåsteg för personal först. |
| **PF3** | Beslutat 27 sep: betald Supabase när första kommunen säger ja. | Flytta övriga projekt till en egen organisation i förväg. |
| **PF4** | Vem tar över om du inte kan? | Välj en person. Instruktionen kan jag skriva. |
| **DE7** | Kan AI-förbrukningen inte läsas släpps anropet igenom. | Godta och skriv in det i `AI_MODEL_LOCKING.md`. |
| **DR6** (Sentry) | Fel rapporteras bara för den som godkänt kakor. | Räkna fel utan personuppgifter. |

### Databasändringar som väntar på ja
| ID | Vad | Min rekommendation |
|---|---|---|
| **AIX20** | Konsulenten får läsa deltagarens kompetenser (`PENDING_20261229_…`). Utan det får utkastet ingen kompetenslista. | Ja. |
| **FN8** | Pilotvyn visar tre mått som "—". | Ja före första piloten. |
| **FN12** | Avslut med raderingsfrist när en organisation slutar. | Vänta till första avtalet. |
| **KSL20** | Frister och avvikelser för Rusta och matcha. | Vänta till en leverantör visar intresse. |
| **BP8** | Valet av standard-CV följer inte med mellan enheter. | Lägg till fältet. |
| **KC11** | Praktikhandledaren rapporterar närvaro. | Vänta på efterfrågan. |
| Gammal DROP | Tabellen `job_applications` har 0 rader. | Ja. |
| **DP3** | 9 sista databasreglerna att snabba upp (alla för filer), och skydd mot läckta lösenord är av. | Liten ändring, ta den med nästa migration. |

### Produkt och affär
| ID | Du avgör | Min rekommendation |
|---|---|---|
| **AG9** | Pris och avtal för arbetsgivare. Organisationspriset är satt (1 990 kr/mån). | Ring tre företag först. |
| **FN10** | Ska Rusta och matcha-sidan visa pris? | Ja, samma fasta pris, och ett enkelt formulär. Kalkylatorn behövs inte längre. |
| **KU4** | Villkor för pilot och avtal, och ett testmejl till `demo@` och `sales@` (domänen tar emot mejl, adresserna är inte prövade). | Skicka mejlen i dag. |
| **BL1** | Konton utan konsulent: stänga självregistrering eller bygga en kö. | Behåll öppet, säg ärligt på sidan att ingen är kopplad. |
| **BP7** | "Dela med konsulent" i AI-teamet sparar hela chatten, och ingen kod läser den. | Ta bort knappen. |
| **KO3b** | Lösenordet kräver fyra teckensorter. | Behåll 12 tecken, ta bort kravet. |
| **SK5, FN18** | Pendlingsplaneraren skickar hemadressen till Perplexity. | Byt till ResRobot (kräver konto hos Trafiklab). |
| **SE4, SE1+SE2, SE5** | Omdirigeringar i `vercel.json`, så att guider kan slås ihop. | Ja. |
| **SFT4** | Ska företaget kunna ändra ett givet ja? | Ja, till dess placeringen startat. |
| **AT3, FN1** | Påminnelse och återkomstmejl: ton och hur ofta. | Ett mejl i veckan, ett nästa steg, lätt att stänga av. |
| **OM12-1, OM11-3** | Engelska på 215 av 399 artiklar. Får guider ange lagens tider? | Översätt de mest lästa. Ja till lagtext med källa och datum. |
| **MV2b** | Tre övningskategorier om hälsa saknar samtyckesgrind. | Grinda i gränssnittet. |
| **KF4, NF4, KC6** | SMS: nytt biträde och kostnad per meddelande. | Vänta på pilotkommunen. |
| **KF14** | Får servern hämta företagens webbplatser? | Nej tills någon saknar det. |
| **KC2, KC4, KC7, KC9, KC10, KC18** | Eget AWS, BankID, bolag och SLA, inspelade möten, handläggarkonto, extern tillgänglighetsgranskning. | Vänta på pilotkommunen, utom KC18 som bör göras före upphandling. |
| **KC19** | Ett konto hos konkurrenten för att prova. | Ja. |
| **AIX28, AIX22 (AI-svar)** | Nya AI-funktioner på deltagares uppgifter. | Vänta på juristen (A2). |
| **KM1, MK1, MK4, MK5, FN17** | Årssammanställning, förmedling, flerspråkigt CV, webbläsartillägg, "lönar det sig?". | Nej till förmedling och tillägg. Resten väntar. |
| **KF9, KF10** | Videoträning för intervju. Samarbete om yrkessvenska. | Nej till video. Ta ett samtal med Lingio. |
| **BX5, BF3** | Korta `CLAUDE.md` och roadmapen, och ta inställningar i kontrollpaneler först. | Ja. |

## 2. Går att bygga utan beslut (mest nytta först)
1. **DE5:** kontrollera att varningsjobbet går grönt 30 dec. Första körningen gav 401, rättningen ligger ute.
2. **PF4:** utkast till nödinstruktion.
3. **KU4:** utkast till texten "Pilot och avtal" och klassningsunderlag (publiceras efter ditt ja).
4. **AK1:** mät avhoppet igen. 65 nya konton sedan 24 okt, 10 har flaggan för hoppad välkomst (testkonton kan ingå).

Kvar utöver detta kräver i stort sett ett ja, en databasändring eller någon utanför.

## 3. Blockerat utifrån
| ID | Väntar på |
|---|---|
| **IH1** | Du begär indexering i Search Console, sedan Google. |
| **DV3** | Ditt konto hos en övervakare. |
| **KF1** | En exempelfil från en Rusta och matcha-leverantör. |
| **KM12 (4), A2** | Jurist. |
| **KM11** | Översättare till arabiska, somaliska, tigrinja och dari. |
| **KC8, KC14, KC10** | En pilotkommun. |
| **RM6, NF2** | Arbetsförmedlingens fältordning är inte belagd. |
| **AIX30** | Prov på en Android-telefon. |

## 4. Datum
| När | Vad | Belägg |
|---|---|---|
| 30 dec 04:55 UTC | Nästa körning av varningen före radering. | `gallring-sopare.yml` |
| 1–31 jan 2027 | Första IVO-rapporten för aktivitetskravet. | `docs/ksl19-20-underlag.md` |
| 24 jan | Uppgivet stopp för IPSU upphör (medieuppgift, AF säger inget). | OM22-4 |
| Omkring 25 jan | Mät de tre slipade guiderna. Rör dem inte före dess. | IH2 |
| Slutet av jan | Mät om guiderna som Google inte visat. | IH1 |
| Aug 2027 | Första kontot kan bli aktuellt för varning om inaktivitet. | DE5 |
| Före 2028 | Skattetalen finns bara för 2026 och 2027. | `lib/skatt.ts` |
