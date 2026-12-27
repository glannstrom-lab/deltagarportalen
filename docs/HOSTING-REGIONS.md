# Hosting Regions — GDPR-policy

**Senast uppdaterad:** 2026-12-27
**Policy:** Persondata lagras och behandlas i EU så långt det går. Undantagen står nedan.

## Översikt

| Tjänst | Region | Status | Anmärkning |
|---|---|---|---|
| **Supabase** (DB + Auth + Storage) | West EU (Ireland) | ✅ EU | Sätts vid projektskapande, kan inte ändras |
| **Vercel Serverless Functions** (`client/api/`) | `fra1` (Frankfurt) | ✅ EU | `client/vercel.json` → `regions: ["fra1"]` |
| **Vercel Blob Storage** (profilbilder) | Inte verifierad | ⚠️ MANUELL | Sätts i Vercel-dashboarden |
| **Amazon Bedrock** (språkmodellen `gpt-oss-120b`) | `eu-west-1` (Irland) | ✅ EU | Förstahandsval. Organisationskonton går bara hit (`allow_fallbacks: false`) |
| **OpenRouter** (förmedlar AI-anropen) | USA | ❌ NON-EU | Konton utan organisation kan få en reservleverantör utanför EU |
| **Perplexity** (sökmodell, via OpenRouter) | USA | ❌ NON-EU | Bara konton utan organisation |
| **Resend** (mejl) | EU enligt uppsättningen | ⚠️ Bekräftas i kontot | |
| **Sentry** (felspårning) | Multi-region | ⚠️ EU-instans finns | Laddas bara efter cookiesamtycke |
| **GitHub** (krypterad säkerhetskopia) | Väljs inte av oss | ⚠️ | `.github/workflows/backup.yml` |
| **Webbläsarens taligenkänning** | Beror på webbläsaren | ⚠️ | I Chrome går ljudet till Google |
| **Google** (inloggning, Google Översätt) | USA | ❌ NON-EU | Användaren väljer själv |
| **Arbetsförmedlingen / Bolagsverket APIs** | SE | ✅ EU | Inga persondata utgående (bara sökord) |

## Vercel Functions — region-konfiguration

`client/vercel.json` sätter `"regions": ["fra1"]` för projektet. Verifiering efter deploy:
Vercel-dashboard → Project → Functions ska visa `fra1`.

## Vercel Blob — manuell konfiguration

Vercel Blob-storage region kan **inte** sättas via SDK eller `vercel.json` — den fastställs när storen skapas i dashboarden.

**Kontrollera nuvarande region:**
1. Vercel-dashboard → Project → Storage → Blob → välj store
2. Settings → Region

**Om regionen är USA (default):**
1. Skapa ny store: Storage → Create → Blob → Region: **Europe (Frankfurt)** eller **Europe (Ireland)**
2. Kopiera BLOB_READ_WRITE_TOKEN från nya storen
3. Lägg in i Vercel project env-variables (Production + Preview)
4. Migrera befintliga filer från gamla storen (skript: lista, ladda ned, ladda upp)
5. Radera gamla storen

**Tills migration är gjord:** anteckna avvikelsen — profilbilder kan ligga i USA.

## AI-vägen

Anropet går från vår server till OpenRouter (USA), som skickar det vidare till Amazon Bedrock
i Irland (`order: ['amazon-bedrock/eu-west-1']`, `data_collection: 'deny'`). Se
`client/api/ai.js` och `supabase/functions/_shared/aiGate.ts`.

- Organisationskonton: ingen reserv. Svarar Irland inte blir det ett felmeddelande.
- Övriga konton: en annan leverantör, även utanför EU, kan användas.

Överföringsgrunden för det som går till USA är inte fastställd `[bekräftas av jurist]`.

## Sentry — EU-migrering om krav

Sentry erbjuder `*.sentry.io/eu` (Frankfurt). Migrering:
1. Skapa ny Sentry-organisation på `sentry.io/eu`
2. Byta `VITE_SENTRY_DSN` till EU-dsn
3. Verifiera att `client/src/lib/sentry.ts` använder default-endpoint (autodetekteras från DSN)

**Status:** Inte gjort. Sentry är lazy-loadad och bakom consent (E9), så ingen data skickas tills användaren godkänner cookies. Acceptabel risk.

## Säker policy att kommunicera

> "Konton och filer lagras i EU (Irland) och våra serverfunktioner körs i Frankfurt. AI-anrop går
> genom OpenRouter i USA till Amazon Bedrock i Irland. För organisationer finns ingen reserv utanför
> EU. Mejl, felspårning, sökfunktionerna och webbläsarens taligenkänning har egna leverantörer,
> se integritetspolicyn."

## Roadmap

- [ ] Verifiera Vercel Blob-store region (manuell check i dashboard)
- [ ] Migrera Sentry till EU-org
- [x] EU-routing för språkmodellen (Amazon Bedrock eu-west-1, KF8)
- [ ] Bekräfta Resends region
- [x] Samtyckestexten nämner OpenRouter (USA) och Irland
