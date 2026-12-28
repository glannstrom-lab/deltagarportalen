/**
 * AiLoggSektion (AIX14 + AIX23) — chefens översikt över AI-användningen i
 * organisationen. Bara tal: antal anrop per funktion och månad, och hur
 * rapportutkast har använts. Inget innehåll, inga namn, ingen konsulent.
 *
 * Visas bara för chef/admin. Databasfunktionen `org_ai_logg` kontrollerar
 * rollen själv och skickar aldrig tal under 5 (antal = null).
 * Konsulentvyn översätts inte: svenska literaler.
 */
import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { orgApi, type Organization, type OrgMembership } from '@/services/orgApi'
import { mfaApi } from '@/services/mfaApi'
import { hamtaOrgAiLogg, type OrgAiLogg, type UtkastUtfall } from '@/services/aiLogg'

type Medlemskap = OrgMembership & { organization: Organization }

const FARRE = 'färre än 5'

const FUNKTIONSNAMN: Record<string, string> = {
  'konsulent-rapportutkast': 'Rapportutkast (personal)',
  'konsulent-lagesbild': 'Lägesbild (personal)',
  'konsulent-journalpost': 'Journalpost från stolpar (personal)',
  'konsulent-namndtext': 'Text till nämnd (personal)',
  'konsulent-aktivitetsforslag': 'Aktivitetsförslag (personal)',
  'ai-team-chat': 'AI-teamets chatt',
  chatbot: 'Chattassistenten',
  'personligt-brev': 'Personligt brev',
  'cv-import': 'CV-import',
  'cv-import-erfarenhet': 'CV-import, erfarenheter',
  'cv-writing': 'Skrivhjälp i CV',
  'cv-jobbmatchning': 'Matchning mellan CV och jobb',
  'profile-summary': 'Profiltext',
  'ratta-stavning': 'Stavningskontroll',
  'intervju-simulator': 'Intervjuövning',
}

const UTFALL: Array<{ id: UtkastUtfall; etikett: string }> = [
  { id: 'oforandrat', etikett: 'Kopierat oförändrat' },
  { id: 'latt_andrat', etikett: 'Lätt ändrat' },
  { id: 'kraftigt_andrat', etikett: 'Kraftigt ändrat' },
  { id: 'kastat', etikett: 'Kastat' },
]

/** "2026-12" → "december 2026". */
function manadsnamn(manad: string): string {
  const [ar, m] = manad.split('-').map(Number)
  return new Date(ar, m - 1, 1).toLocaleDateString('sv-SE', { month: 'long', year: 'numeric' })
}

type Lage =
  | { status: 'laddar' }
  | { status: 'ingen' }
  | { status: 'kraver_aal2' }
  | { status: 'fel' }
  | { status: 'klart'; orgar: Medlemskap[]; logg: OrgAiLogg }

export function AiLoggSektion() {
  const [lage, setLage] = useState<Lage>({ status: 'laddar' })
  const [valdOrg, setValdOrg] = useState<string | null>(null)

  const [forsok, setForsok] = useState(0)

  // Startläget är redan "laddar"; omhämtning sätter det i händelsen.
  useEffect(() => {
    let aktiv = true
    const satt = (l: Lage) => { if (aktiv) setLage(l) }
    void (async () => {
      let arLedning = false
      try {
        const orgar = (await orgApi.myMemberships()).filter((m) => m.role === 'chef' || m.role === 'admin')
        if (orgar.length === 0) { satt({ status: 'ingen' }); return }
        arLedning = true
        const org = orgar.find((m) => m.org_id === valdOrg) ?? orgar[0]
        // Demoorganisationer undantas från tvåstegskravet, precis som i databasen.
        if (!org.organization.is_demo && (await mfaApi.assurans()).nuvarande !== 'aal2') {
          satt({ status: 'kraver_aal2' })
          return
        }
        satt({ status: 'klart', orgar, logg: await hamtaOrgAiLogg(org.org_id) })
      } catch (err) {
        console.error('AI-loggen kunde inte hämtas:', err)
        // Vet vi inte att personen är chef visas ingenting alls.
        satt({ status: arLedning ? 'fel' : 'ingen' })
      }
    })()
    return () => { aktiv = false }
  }, [valdOrg, forsok])

  if (lage.status === 'ingen') return null

  const manader = lage.status === 'klart' ? [...new Set(lage.logg.anrop.map((r) => r.manad))].sort().reverse() : []
  const utkastManader = lage.status === 'klart' ? [...new Set((lage.logg.utkast ?? []).map((r) => r.manad))].sort().reverse() : []
  const cell = 'py-1 pr-3 text-left align-top'

  return (
    <Card className="p-5 space-y-3 text-sm text-stone-700 dark:text-stone-200">
      <div>
        <h3 className="font-semibold text-stone-900 dark:text-stone-100">AI-användningen i organisationen</h3>
        <p className="m-0">Bara antal. Inget innehåll, inga namn och ingen uppdelning per konsulent.</p>
      </div>

      {lage.status === 'laddar' && <p role="status" className="m-0">Hämtar …</p>}
      {lage.status === 'kraver_aal2' && <p className="m-0">Logga in med tvåstegsverifiering för att se AI-användningen.</p>}
      {lage.status === 'fel' && (
        <div role="alert" className="grid gap-2 justify-items-start">
          <p className="m-0">AI-loggen kunde inte hämtas.</p>
          <Button variant="outline" onClick={() => { setLage({ status: 'laddar' }); setForsok((n) => n + 1) }}>Försök igen</Button>
        </div>
      )}

      {lage.status === 'klart' && (
        <>
          {lage.orgar.length > 1 && (
            <label className="block">
              Organisation
              <select
                className="ml-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-700 px-2 py-1"
                value={valdOrg ?? lage.orgar[0].org_id}
                onChange={(e) => { setLage({ status: 'laddar' }); setValdOrg(e.target.value) }}
              >
                {lage.orgar.map((m) => <option key={m.org_id} value={m.org_id}>{m.organization.name}</option>)}
              </select>
            </label>
          )}

          {manader.length === 0 ? (
            <p className="m-0">Inga AI-anrop finns i loggen för organisationen ännu.</p>
          ) : (
            manader.map((manad) => (
              <table key={manad} className="w-full">
                <caption className="text-left font-medium text-stone-900 dark:text-stone-100">AI-anrop {manadsnamn(manad)}</caption>
                <thead className="sr-only"><tr><th scope="col">Funktion</th><th scope="col">Antal</th></tr></thead>
                <tbody>
                  {lage.logg.anrop.filter((r) => r.manad === manad).map((r) => (
                    <tr key={r.funktion}>
                      <th scope="row" className={`${cell} font-normal`}>{FUNKTIONSNAMN[r.funktion] ?? r.funktion}</th>
                      <td className={cell}>{r.antal ?? FARRE}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))
          )}

          <h4 className="font-medium text-stone-900 dark:text-stone-100 m-0">Så används rapportutkasten</h4>
          {lage.logg.utkast === null ? (
            <p className="m-0">Visas när organisationen har minst tre i personalen, så att ingen kan pekas ut.</p>
          ) : utkastManader.length === 0 ? (
            <p className="m-0">Inget utkast har räknats ännu.</p>
          ) : (
            utkastManader.map((manad) => (
              <table key={manad} className="w-full">
                <caption className="text-left">{manadsnamn(manad)}</caption>
                <thead className="sr-only"><tr><th scope="col">Utfall</th><th scope="col">Antal</th></tr></thead>
                <tbody>
                  {UTFALL.map((u) => (
                    <tr key={u.id}>
                      <th scope="row" className={`${cell} font-normal`}>{u.etikett}</th>
                      {/* En saknad rad är 0, och 0 redovisas som alla små tal. */}
                      <td className={cell}>{lage.logg.utkast?.find((r) => r.manad === manad && r.utfall === u.id)?.antal ?? FARRE}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))
          )}

          <p className="m-0 text-xs text-stone-600 dark:text-stone-300">
            Loggen sparas i 90 dagar, så den äldsta månaden kan vara ofullständig. Vilken region som svarade loggas inte än och visas därför inte.
          </p>
        </>
      )}
    </Card>
  )
}
