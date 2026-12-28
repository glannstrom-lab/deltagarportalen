/**
 * OrganisationSektion — konsulentens organisation, kollegor och (för chef)
 * caseload per konsulent (KM2). Ersätter den hårdkodade tomma teamlistan i
 * SettingsTab.
 *
 * Självbetjäning (KM2 steg 3): chef/admin lägger till kollegor på e-post,
 * byter roll och tar bort — genom vyn organization_colleagues, där en
 * INSTEAD OF-trigger i databasen är den som bestämmer (bara chef/admin i
 * organisationen, bara admin ger admin, sista chef/admin kan inte tas bort,
 * ingen ändrar sitt eget medlemskap). Databasens felmeddelanden är på svenska
 * och visas rakt av.
 *
 * Kolleginbjudan via mejl (2026-09-27): saknar adressen konto erbjuds "Skicka
 * inbjudan via mejl" (orgApi.inviteColleagueByEmail; triggern
 * invitations_kollega_guard bestämmer). Statusen är ärlig: "skickad" bara när
 * raden lästs tillbaka med email_sent = true, annars sägs att inbjudan är
 * sparad men mejlet inte bekräftat/skickat. Obesvarade inbjudningar listas.
 *
 * KU1 (2026-12-27): konsulentvyn kräver profilrollen CONSULTANT, och den får man
 * bara genom att skapa kontot via en kolleginbjudan. Att lägga till ett befintligt
 * konto skriver bara medlemskapet; personen säger själv ja (KonsulentrollFraga). Chefen kan inte läsa kontots roll (RLS på
 * profiles), så beskedet säger vad som gjorts och vad det inte ger — inget mer.
 *
 * Överlämning (KM2 steg 4): chef/admin flyttar HELA caseloaden från en
 * konsulent till en annan i organisationen — vyn organization_handover,
 * INSTEAD OF-trigger. Chefen behöver inte se deltagarna för det (bara tal).
 * Journal, mål och möten flyttas inte förrän ett beslut om arkivering finns
 * (KS2) — UI:t säger det rakt ut.
 *
 * RR29 (rollspelet 2026-09-27): kapacitetsmätare per konsulent mot taket i
 * Rusta och matcha (50 per heltid, FFU §4.5.2) — bara för leverantörer.
 * Kommunen har inget tak; där står bara antalet (caseloadKapacitet.ts).
 *
 * AIX15: överlämningsbladet per egen deltagare ligger sist (OverlamningsbladSektion).
 *
 * Tre lägen: laddar / fel / klart. Utan medlemskap: ärlig text, ingen knapp
 * som inte gör något — organisationer läggs upp av superadmin i piloten.
 * Konsulentvyn översätts inte (DESIGN.md §2): svenska literaler.
 */

import { useEffect, useState, type FormEvent } from 'react'
import { Users, BarChart3, UserPlus, Trash2, ArrowRight, Mail } from '@/components/ui/icons'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { LoadingState, ErrorState } from '@/components/ui/LoadingState'
import { useConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn } from '@/lib/utils'
import {
  orgApi,
  felText,
  saknarKonto,
  ORG_KIND_ETIKETT,
  ORG_ROLL_ETIKETT,
  ORG_ROLLER,
  type CaseloadRow,
  type Colleague,
  type KollegaInbjudan,
  type KollegaInbjudanUtfall,
  type Organization,
  type OrgMembership,
  type OrgRole,
  type OrgKind,
  type OverlamningsDeltagare,
} from '@/services/orgApi'
// RR9 (rollspelet 2026-09-27): "Handläggare (ekonomiskt bistånd)" och
// `@kommun.se` erbjöds en Rusta och matcha-leverantör.
import { epostPlatshallare, rollerForOrg } from '@/components/consultant/orgTypVisning'
import { kapacitet, KAPACITET_REGEL } from './caseloadKapacitet'
import { antalMotTaket } from './deltagarStatus'
import { OverlamningsbladSektion } from './OverlamningsbladSektion'

type Medlemskap = OrgMembership & { organization: Organization }

type Lage =
  | { status: 'laddar' }
  | { status: 'fel'; fel: string }
  | { status: 'klart'; medlemskap: Medlemskap[]; kollegor: Colleague[]; caseload: CaseloadRow[] | null }

function namn(c: { first_name: string | null; last_name: string | null; email?: string | null }): string {
  const n = [c.first_name, c.last_name].filter(Boolean).join(' ').trim()
  return n || c.email || 'Namn saknas'
}

function arLedning(role: OrgRole): boolean {
  return role === 'chef' || role === 'admin'
}

export function OrganisationSektion() {
  const [lage, setLage] = useState<Lage>({ status: 'laddar' })
  const [omgang, setOmgang] = useState(0)
  const [caseloadBesked, setCaseloadBesked] = useState<string | null>(null)
  const [caseloadFel, setCaseloadFel] = useState<string | null>(null)

  useEffect(() => {
    let aktiv = true
    ;(async () => {
      try {
        const medlemskap = await orgApi.myMemberships()
        if (medlemskap.length === 0) {
          if (aktiv) setLage({ status: 'klart', medlemskap: [], kollegor: [], caseload: null })
          return
        }
        const arChef = medlemskap.some((m) => arLedning(m.role))
        const [kollegor, caseload] = await Promise.all([
          orgApi.colleagues(),
          arChef ? orgApi.caseload() : Promise.resolve(null),
        ])
        if (aktiv) setLage({ status: 'klart', medlemskap, kollegor, caseload })
      } catch (e) {
        if (aktiv) setLage({ status: 'fel', fel: e instanceof Error ? e.message : 'Okänt fel' })
      }
    })()
    return () => {
      aktiv = false
    }
  }, [omgang])

  const ladda = () => {
    setLage({ status: 'laddar' })
    setOmgang((n) => n + 1)
  }

  // Efter en lyckad ändring (kollega tillagd, roll bytt, borttagen) hämtas
  // listan om UTAN att gå till "laddar": annars monteras organisationen om och
  // beskedet ("X är tillagd") försvinner i samma ögonblick som det visas.
  const laddaTyst = () => setOmgang((n) => n + 1)

  // RR29: organisationens slag per rad; mätaren visas bara när någon är leverantör.
  const orgKind = (orgId: string): OrgKind | null =>
    lage.status === 'klart' ? lage.medlemskap.find((m) => m.org_id === orgId)?.organization?.kind ?? null : null
  const visaKapacitet = lage.status === 'klart' && !!lage.caseload?.some((r) => orgKind(r.org_id) === 'leverantor')

  return (
    <Card className="p-5">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-blue-100 dark:bg-blue-900/40 rounded-xl">
          <Users className="w-6 h-6 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        </div>
        <div>
          <h3 className="font-semibold text-stone-900 dark:text-stone-100">Din organisation</h3>
          <p className="text-sm text-stone-500 dark:text-stone-400">Kollegor och, om du är chef, caseload per konsulent.</p>
        </div>
      </div>

      {lage.status === 'laddar' && <LoadingState message="Hämtar organisation…" />}
      {lage.status === 'fel' && (
        <ErrorState title="Organisationen kunde inte hämtas" message={lage.fel} onRetry={ladda} />
      )}

      {lage.status === 'klart' && lage.medlemskap.length === 0 && (
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Du tillhör ingen organisation än. Organisationer läggs upp av Jobin i samband med pilot — hör av dig.
        </p>
      )}

      {lage.status === 'klart' && lage.medlemskap.length > 0 && (
        <div className="space-y-6">
          {lage.medlemskap.map((m) => (
            <Organisation
              key={m.id}
              medlemskap={m}
              kollegor={lage.kollegor.filter((k) => k.org_id === m.org_id)}
              onAndrad={laddaTyst}
            />
          ))}

          {lage.caseload && (
            <div className="pt-4 border-t border-stone-200 dark:border-stone-700">
              <div className="flex items-center gap-2 mb-3">
                <BarChart3 className="w-5 h-5 text-stone-500" aria-hidden="true" />
                <h4 className="font-semibold text-stone-900 dark:text-stone-100">Caseload</h4>
              </div>
              {lage.caseload.length === 0 ? (
                <p className="text-sm text-stone-500 dark:text-stone-400">Inga konsulenter i organisationen än.</p>
              ) : (
                <>
                {/* CH3 (rollspelet 2026-09-28): på 375 px klipptes kolumnerna och åtgärden
                    "Överlämna deltagare…" utan någon signal om att tabellen går att skrolla. */}
                <p data-testid="caseload-scrollhint" className="sm:hidden mb-2 text-xs text-stone-600 dark:text-stone-400">
                  Tabellen är bredare än skärmen — dra i sidled för fler kolumner och åtgärder →
                </p>
                <div
                  className="relative overflow-x-auto rounded-lg border-r-4 border-stone-300 dark:border-stone-600 sm:border-r-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
                  role="region"
                  aria-label="Caseload per konsulent"
                  tabIndex={0}
                >
                  <table className="w-full min-w-[34rem] text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-wide text-stone-500 dark:text-stone-400">
                        <th className="py-2 pr-3 font-medium">Konsulent</th>
                        <th className="py-2 pr-3 font-medium">Deltagare</th>
                        <th className="py-2 pr-3 font-medium">Aktiva planer</th>
                        {/* SL4 (skarpt test 2026-09-28): "ogiltig frånvaro" är kommunens begrepp. KSL21
                            (2026-10-11): hos en Rusta och matcha-leverantör är samma tal frånvaro som inte
                            anmäldes i förväg — fakta, ingen bedömning av skälet (IAF 2024:12). */}
                        <th className="py-2 pr-3 font-medium">
                          {lage.caseload.every((r) => orgKind(r.org_id) === 'leverantor') ? 'Frånvaro utan anmälan 30 d' : 'Ogiltig frånvaro 30 d'}
                        </th>
                        {visaKapacitet && <th className="py-2 pr-3 font-medium">Mot taket</th>}
                        <th className="py-2 font-medium"><span className="sr-only">Åtgärd</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {lage.caseload.map((r) => (
                        <CaseloadRad
                          key={`${r.org_id}-${r.consultant_id}`}
                          rad={r}
                          harHandlaggare={lage.kollegor.some((k) => k.org_id === r.org_id && k.role === 'handlaggare')}
                          mottagare={lage.kollegor.filter((k) => k.org_id === r.org_id && k.user_id !== r.consultant_id && arMottagarroll(k.role))}
                          visaOrg={lage.medlemskap.length > 1}
                          orgKind={orgKind(r.org_id)}
                          visaKapacitet={visaKapacitet}
                          onKlar={(besked) => {
                            setCaseloadFel(null)
                            setCaseloadBesked(besked)
                            laddaTyst()
                          }}
                          onFel={(fel) => {
                            setCaseloadBesked(null)
                            setCaseloadFel(fel)
                          }}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
              {caseloadFel && (
                <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
                  {caseloadFel}
                </p>
              )}
              {caseloadBesked && !caseloadFel && (
                <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">
                  {caseloadBesked}
                </p>
              )}
              <p className="mt-3 text-xs text-stone-500 dark:text-stone-400">
                Bara tal. Namn på deltagare, journal och mående syns inte här.
              </p>
              {visaKapacitet && (
                <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{KAPACITET_REGEL}</p>
              )}
            </div>
          )}

          <OverlamningsbladSektion />
        </div>
      )}
    </Card>
  )
}

/** AIX15: chefen kan inte läsa möten, mål eller journal — bladet tas ut av konsulenten. */
const BLAD_TIPS = 'Mottagaren kan ta ut ett överlämningsblad per deltagare under Din organisation.'

function arMottagarroll(role: OrgRole): boolean {
  return role === 'konsulent' || role === 'chef' || role === 'admin'
}

// ---------------------------------------------------------------------------
// PG19 / F13 (2026-09-13): organisationens AI-brytare, för chef/admin.
//
// Vad brytaren faktiskt gör (läst ur _shared/aiGate.ts checkOrgAiEnabled och
// client/api/ai.js checkOrgAiEnabled): en deltagare som är kopplad till en
// konsulent i den här organisationen nekas ALLA AI-funktioner i portalen —
// CV-hjälp, personligt brev, intervjuträning, AI-teamet, lönekompassen,
// företagssök m.fl. — med beskedet "AI-funktionerna är avstängda av <org>".
// Deltagarens egna AI-val påverkas inte i övrigt; brytaren ligger ovanpå.
// Konsulentens egna verktyg (rapportutkast) går genom samma grind.
// ---------------------------------------------------------------------------
function AiBrytare({ organisation, onAndrad }: { organisation: Organization; onAndrad: () => void }) {
  const { confirm } = useConfirmDialog()
  const [sparar, setSparar] = useState(false)
  const [fel, setFel] = useState<string | null>(null)
  const pa = organisation.ai_enabled

  const vaxla = async () => {
    setFel(null)
    const ok = await confirm({
      title: pa ? `Stäng av AI för ${organisation.name}?` : `Slå på AI för ${organisation.name}?`,
      message: pa
        ? 'Alla deltagare som är kopplade till organisationens konsulenter nekas AI-funktionerna (CV-hjälp, personligt brev, intervjuträning, AI-teamet, lönekompassen med flera). De ser beskedet "AI-funktionerna är avstängda av din organisation". Deras egna texter skickas inte längre till någon modell. Du kan slå på igen när som helst.'
        : 'Deltagarna får använda AI-funktionerna igen, enligt sina egna inställningar. Text de skriver i AI-verktygen skickas via OpenRouter (USA), i första hand till Amazon Bedrock i Irland — se integritetspolicyn.',
      confirmText: pa ? 'Stäng av AI' : 'Slå på AI',
      cancelText: 'Avbryt',
    })
    if (!ok) return
    setSparar(true)
    try {
      await orgApi.setOrgAiEnabled(organisation.id, !pa)
      onAndrad()
    } catch (e) {
      setFel(felText(e))
    } finally {
      setSparar(false)
    }
  }

  return (
    <div className="p-3 bg-stone-50 dark:bg-stone-800 rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-stone-900 dark:text-stone-100">AI-funktioner för era deltagare</p>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {pa
              ? 'På — deltagare kopplade till era konsulenter kan använda AI-verktygen enligt sina egna val.'
              : 'Av — deltagare kopplade till era konsulenter nekas alla AI-funktioner och ser att organisationen stängt av dem.'}
          </p>
        </div>
        <Button
          size="sm"
          variant={pa ? 'ghost' : 'primary'}
          disabled={sparar}
          onClick={() => void vaxla()}
          aria-pressed={pa}
          aria-label={pa ? `Stäng av AI för ${organisation.name}` : `Slå på AI för ${organisation.name}`}
        >
          {sparar ? 'Sparar…' : pa ? 'Stäng av AI' : 'Slå på AI'}
        </Button>
      </div>
      {fel && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{fel}</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// En rad i caseload-tabellen, med överlämning för rader som har deltagare
// ---------------------------------------------------------------------------

function CaseloadRad({
  rad: r,
  mottagare,
  harHandlaggare,
  visaOrg,
  orgKind,
  visaKapacitet,
  onKlar,
  onFel,
}: {
  rad: CaseloadRow
  mottagare: Colleague[]
  harHandlaggare: boolean
  visaOrg: boolean
  orgKind: OrgKind | null
  visaKapacitet: boolean
  onKlar: (besked: string) => void
  onFel: (fel: string) => void
}) {
  const { confirm } = useConfirmDialog()
  const [oppen, setOppen] = useState(false)
  const [tillId, setTillId] = useState('')
  const [sparar, setSparar] = useState(false)
  // CH6/CH13: 'alla' = hela caseloaden (som förut), 'en' = en utpekad deltagare.
  const [lage, setLage] = useState<'alla' | 'en'>('alla')
  const [deltagare, setDeltagare] = useState<OverlamningsDeltagare[] | null>(null)
  const [deltagarFel, setDeltagarFel] = useState<string | null>(null)
  const [deltagarId, setDeltagarId] = useState('')
  const panelId = `overlamning-${r.org_id}-${r.consultant_id}`
  const vald = mottagare.find((k) => k.user_id === tillId) ?? null

  const valjLage = async (nytt: 'alla' | 'en') => {
    setLage(nytt)
    setDeltagarId('')
    if (nytt === 'en' && deltagare === null && !deltagarFel) {
      try {
        setDeltagare(await orgApi.overlamningsdeltagare(r.org_id, r.consultant_id))
      } catch (e) {
        setDeltagarFel(felText(e))
      }
    }
  }
  const valdDeltagare = deltagare?.find((d) => d.participant_id === deltagarId) ?? null

  const overlamnaEn = async () => {
    if (!vald || !valdDeltagare) return
    const ok = await confirm({
      title: `Överlämna ${valdDeltagare.namn} till ${namn(vald)}?`,
      message: `${valdDeltagare.namn} flyttas från ${namn(r)} till ${namn(vald)}. Deltagaren får en notis och en ny samtyckesfråga. Journal, mål och möten stannar hos den tidigare konsulenten tills ett beslut om arkivering finns.`,
      confirmText: 'Överlämna deltagaren',
      cancelText: 'Avbryt',
      variant: 'warning',
    })
    if (!ok) return
    setSparar(true)
    try {
      await orgApi.handoverParticipant(r.org_id, valdDeltagare.participant_id, r.consultant_id, vald.user_id)
      setOppen(false)
      setTillId('')
      setDeltagarId('')
      setDeltagare(null)
      setLage('alla')
      onKlar(`${valdDeltagare.namn} överlämnad till ${namn(vald)}. ${BLAD_TIPS}`)
    } catch (e) {
      onFel(felText(e))
    } finally {
      setSparar(false)
    }
  }

  const overlamna = async () => {
    if (!vald) return
    const ok = await confirm({
      title: `Överlämna deltagarna hos ${namn(r)} till ${namn(vald)}?`,
      message: `Alla ${r.antal_deltagare} deltagare flyttas till ${namn(vald)}. Deltagarna får en notis och en ny samtyckesfråga. Journal, mål och möten stannar hos den tidigare konsulenten tills ett beslut om arkivering finns.`,
      confirmText: `Överlämna ${r.antal_deltagare} deltagare`,
      cancelText: 'Avbryt',
      variant: 'warning',
    })
    if (!ok) return
    setSparar(true)
    try {
      const antal = await orgApi.handover(r.org_id, r.consultant_id, vald.user_id)
      setOppen(false)
      setTillId('')
      onKlar(`${antal} deltagare överlämnade till ${namn(vald)}. ${BLAD_TIPS}`)
    } catch (e) {
      onFel(felText(e))
    } finally {
      setSparar(false)
    }
  }

  return (
    <>
      <tr className="border-t border-stone-200 dark:border-stone-700">
        <td className="py-2 pr-3 text-stone-900 dark:text-stone-100">
          {namn(r)}
          <span className="block text-xs text-stone-500 dark:text-stone-400">
            {ORG_ROLL_ETIKETT[r.role]}
            {visaOrg ? ` · ${r.org_name}` : ''}
          </span>
        </td>
        <td className="py-2 pr-3 tabular-nums text-stone-900 dark:text-stone-100">
          {r.antal_deltagare === 0 ? <span className="text-stone-500 dark:text-stone-400">Inga deltagare än</span> : r.antal_deltagare}
        </td>
        <td className="py-2 pr-3 tabular-nums text-stone-900 dark:text-stone-100">{r.antal_aktiva_planer}</td>
        <td
          className={cn(
            'py-2 pr-3 tabular-nums',
            r.ogiltig_franvaro_30d > 0 ? 'text-red-700 dark:text-red-300 font-medium' : 'text-stone-900 dark:text-stone-100',
          )}
        >
          {r.ogiltig_franvaro_30d}
        </td>
        {visaKapacitet && <KapacitetsCell antal={antalMotTaket(r)} uppfoljning={r.antal_uppfoljning ?? 0} kind={orgKind} namn={namn(r)} />}
        <td className="py-2">
          {r.antal_deltagare > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setOppen((o) => !o)}
              aria-expanded={oppen}
              aria-controls={panelId}
              disabled={sparar}
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
              Överlämna deltagare…
            </Button>
          )}
        </td>
      </tr>
      {oppen && r.antal_deltagare > 0 && (
        <tr className="bg-stone-50 dark:bg-stone-800">
          <td colSpan={visaKapacitet ? 6 : 5} className="p-3">
            <div id={panelId} className="space-y-2">
              {mottagare.length === 0 ? (
                <p className="text-sm text-stone-600 dark:text-stone-400">
                  Ingen annan arbetskonsulent, chef eller administratör i organisationen att lämna över till. Lägg till en kollega först.
                </p>
              ) : (
                <>
                  <div role="group" aria-label="Vem ska lämnas över" className="flex flex-wrap gap-2">
                    <Button size="sm" variant={lage === 'alla' ? 'primary' : 'ghost'} aria-pressed={lage === 'alla'} onClick={() => void valjLage('alla')} disabled={sparar}>
                      Alla deltagare
                    </Button>
                    <Button size="sm" variant={lage === 'en' ? 'primary' : 'ghost'} aria-pressed={lage === 'en'} onClick={() => void valjLage('en')} disabled={sparar}>
                      En deltagare
                    </Button>
                  </div>
                  {lage === 'en' && deltagarFel && (
                    <p role="alert" className="text-sm text-red-700 dark:text-red-300">{deltagarFel}</p>
                  )}
                  {lage === 'en' && !deltagarFel && deltagare !== null && (
                    <Select
                      id={`${panelId}-deltagare`}
                      label="Deltagare"
                      value={deltagarId}
                      onChange={(e) => setDeltagarId(e.target.value)}
                      disabled={sparar}
                      fullWidth={false}
                      options={[{ value: '', label: 'Välj deltagare' }, ...deltagare.map((d) => ({ value: d.participant_id, label: d.namn }))]}
                    />
                  )}
                  <div className="flex flex-wrap items-end gap-2">
                    <Select
                      id={`${panelId}-till`}
                      label="Lämna över till"
                      value={tillId}
                      onChange={(e) => setTillId(e.target.value)}
                      disabled={sparar}
                      fullWidth={false}
                      options={[{ value: '', label: 'Välj kollega' }, ...mottagare.map((k) => ({ value: k.user_id, label: `${namn(k)} · ${ORG_ROLL_ETIKETT[k.role]}` }))]}
                    />
                    {lage === 'alla' ? (
                      <Button size="sm" onClick={() => void overlamna()} disabled={!vald || sparar}>
                        {sparar ? 'Överlämnar…' : `Överlämna ${r.antal_deltagare} deltagare`}
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => void overlamnaEn()} disabled={!vald || !valdDeltagare || sparar}>
                        {sparar ? 'Överlämnar…' : 'Överlämna deltagaren'}
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setOppen(false)} disabled={sparar}>
                      Avbryt
                    </Button>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400">
                    {lage === 'en'
                      ? `${valdDeltagare?.namn ?? 'Deltagaren du väljer'} flyttas till ${vald ? namn(vald) : 'den du väljer'}. `
                      : vald
                        ? `Alla ${r.antal_deltagare} deltagare flyttas till ${namn(vald)}. `
                        : `Alla ${r.antal_deltagare} deltagare flyttas till den du väljer. `}
                    Deltagarna får en notis och en ny samtyckesfråga. Journal, mål och möten stannar hos den tidigare konsulenten tills ett beslut om arkivering finns.
                  </p>
                  {harHandlaggare && (
                    <p className="text-xs text-stone-600 dark:text-stone-400">
                      Handläggare finns inte i listan: de tar inte över ett ärende, bara arbetskonsulent, chef och administratör.
                    </p>
                  )}
                </>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

function KapacitetsCell({ antal, uppfoljning = 0, kind, namn: vem }: { antal: number; uppfoljning?: number; kind: OrgKind | null; namn: string }) {
  const k = kapacitet(antal, kind)
  if (!k.visas) {
    return <td className="py-2 pr-3 text-xs text-stone-500 dark:text-stone-400">Inget tak</td>
  }
  const procent = Math.min(100, Math.round(k.andel * 100))
  return (
    <td className="py-2 pr-3 min-w-[9rem]">
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={k.tak}
        aria-valuenow={k.antal}
        aria-valuetext={k.text}
        aria-label={`Deltagare hos ${vem} mot taket`}
        className="h-2 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden"
      >
        <div
          className={cn(
            'h-full rounded-full',
            k.lage === 'over' ? 'bg-red-600' : k.lage === 'nara' ? 'bg-amber-500' : 'bg-emerald-600',
          )}
          style={{ width: `${procent}%` }}
        />
      </div>
      <span
        className={cn(
          'block mt-1 text-xs tabular-nums',
          k.lage === 'over' ? 'text-red-700 dark:text-red-300 font-medium' : 'text-stone-600 dark:text-stone-400',
        )}
      >
        {k.text}
      </span>
      {/* Beslut 2026-10-11: placerade i uppföljning räknas inte mot taket — men syns. */}
      {uppfoljning > 0 && (
        <span className="block text-xs text-stone-500 dark:text-stone-400" data-testid="kapacitet-uppfoljning">
          + {uppfoljning} i uppföljning, räknas inte
        </span>
      )}
    </td>
  )
}

// ---------------------------------------------------------------------------
// En organisation: rubrik, kollegor, och för chef/admin självbetjäningen
// ---------------------------------------------------------------------------

function Organisation({
  medlemskap: m,
  kollegor,
  onAndrad,
}: {
  medlemskap: Medlemskap
  kollegor: Colleague[]
  onAndrad: () => void
}) {
  const { confirm } = useConfirmDialog()
  const jagArLedning = arLedning(m.role)
  const jagArAdmin = m.role === 'admin'
  const [fel, setFel] = useState<string | null>(null)
  const [besked, setBesked] = useState<string | null>(null)
  const [sparar, setSparar] = useState<string | null>(null)

  const bytRoll = async (k: Colleague, roll: OrgRole) => {
    setFel(null)
    setBesked(null)
    setSparar(k.id)
    try {
      await orgApi.setColleagueRole(k.id, roll)
      setBesked(`${namn(k)} är nu ${ORG_ROLL_ETIKETT[roll].toLowerCase()}.`)
      onAndrad()
    } catch (e) {
      setFel(felText(e))
    } finally {
      setSparar(null)
    }
  }

  const taBort = async (k: Colleague) => {
    const ok = await confirm({
      title: `Ta bort ${namn(k)} ur ${m.organization.name}?`,
      message: 'Personen förlorar tillgången till organisationens mallar, katalog och caseload. Deltagarkopplingar påverkas inte.',
      confirmText: 'Ta bort',
      cancelText: 'Avbryt',
      variant: 'danger',
    })
    if (!ok) return
    setFel(null)
    setBesked(null)
    setSparar(k.id)
    try {
      await orgApi.removeColleague(k.id)
      setBesked(`${namn(k)} är borttagen.`)
      onAndrad()
    } catch (e) {
      setFel(felText(e))
    } finally {
      setSparar(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="font-medium text-stone-900 dark:text-stone-100">{m.organization.name}</p>
        <span className="text-sm text-stone-500 dark:text-stone-400">
          {ORG_KIND_ETIKETT[m.organization.kind]}
          {m.organization.org_number ? ` · org.nr ${m.organization.org_number}` : ''}
        </span>
        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--c-bg)] text-[var(--c-text)] dark:bg-[var(--c-bg)]/40 dark:text-[var(--c-solid)]">
          Din roll: {ORG_ROLL_ETIKETT[m.role]}
        </span>
      </div>

      {jagArLedning && (
        <AiBrytare organisation={m.organization} onAndrad={onAndrad} />
      )}

      <ul className="space-y-2" aria-label={`Kollegor i ${m.organization.name}`}>
        {kollegor.map((k) => {
          const arJag = k.user_id === m.user_id
          const farAndra = jagArLedning && !arJag && (jagArAdmin || k.role !== 'admin')
          return (
            <li
              key={k.id}
              className="flex flex-wrap items-center justify-between gap-2 p-3 bg-stone-50 dark:bg-stone-800 rounded-xl"
            >
              <div>
                <p className="font-medium text-stone-900 dark:text-stone-100">
                  {namn(k)}
                  {arJag && <span className="text-stone-500 dark:text-stone-400 font-normal"> (du)</span>}
                </p>
                {k.email && (
                  <a href={`mailto:${k.email}`} className="text-sm text-[var(--c-text)] dark:text-[var(--c-solid)] hover:underline">
                    {k.email}
                  </a>
                )}
              </div>
              {farAndra ? (
                <div className="flex items-center gap-2">
                  <Select
                    aria-label={`Roll för ${namn(k)}`}
                    value={k.role}
                    disabled={sparar === k.id}
                    onChange={(e) => void bytRoll(k, e.target.value as OrgRole)}
                    fullWidth={false}
                    options={rollerForOrg(m.organization.kind, ORG_ROLLER, k.role).filter((r) => r !== 'arbetsgivare' && (jagArAdmin || r !== 'admin')).map((r) => ({ value: r, label: ORG_ROLL_ETIKETT[r] }))}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={sparar === k.id}
                    onClick={() => void taBort(k)}
                    aria-label={`Ta bort ${namn(k)}`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    Ta bort
                  </Button>
                </div>
              ) : (
                <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-300">
                  {ORG_ROLL_ETIKETT[k.role]}
                </span>
              )}
            </li>
          )
        })}
      </ul>

      {jagArLedning && (
        <LaggTillKollega
          orgId={m.org_id}
          orgNamn={m.organization.name}
          orgKind={m.organization.kind}
          jagArAdmin={jagArAdmin}
          onTillagd={() => {
            setFel(null)
            setBesked(null)
            onAndrad()
          }}
        />
      )}

      {fel && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {fel}
        </p>
      )}
      {besked && !fel && (
        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">
          {besked}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Formuläret "Lägg till kollega"
// ---------------------------------------------------------------------------

function LaggTillKollega({
  orgId,
  orgNamn,
  orgKind,
  jagArAdmin,
  onTillagd,
}: {
  orgId: string
  orgNamn: string
  orgKind: OrgKind
  jagArAdmin: boolean
  onTillagd: () => void
}) {
  const [epost, setEpost] = useState('')
  const [roll, setRoll] = useState<OrgRole>('konsulent')
  const [fel, setFel] = useState<string | null>(null)
  const [sparar, setSparar] = useState(false)
  // Adressen saknade konto: erbjud inbjudan via mejl för just den adressen och rollen.
  const [erbjudan, setErbjudan] = useState<{ adress: string; roll: OrgRole } | null>(null)
  const [utfall, setUtfall] = useState<KollegaInbjudanUtfall | null>(null)
  const [tillagd, setTillagd] = useState<string | null>(null)
  const [inbjudningsomgang, setInbjudningsomgang] = useState(0)

  // 'arbetsgivare' finns bara i företagskonton (AG6) — triggern nekar den här, så visa den inte.
  const roller = rollerForOrg(orgKind, ORG_ROLLER).filter((r) => r !== 'arbetsgivare' && (jagArAdmin || r !== 'admin'))

  const skicka = async (e: FormEvent) => {
    e.preventDefault()
    const adress = epost.trim()
    if (!adress || !adress.includes('@')) {
      setFel('Skriv en e-postadress.')
      return
    }
    setFel(null)
    setErbjudan(null)
    setUtfall(null)
    setTillagd(null)
    setSparar(true)
    try {
      await orgApi.addColleagueByEmail(orgId, adress, roll)
      setEpost('')
      setTillagd(adress)
      onTillagd()
    } catch (err) {
      const text = felText(err)
      if (saknarKonto(text)) {
        setErbjudan({ adress, roll })
      } else {
        setFel(text)
      }
    } finally {
      setSparar(false)
    }
  }

  const bjudIn = async () => {
    if (!erbjudan) return
    setFel(null)
    setSparar(true)
    try {
      const u = await orgApi.inviteColleagueByEmail(orgId, erbjudan.adress, erbjudan.roll)
      setUtfall(u)
      setErbjudan(null)
      setEpost('')
      setInbjudningsomgang((n) => n + 1)
    } catch (err) {
      // Databasen nekade — då finns ingen inbjudan.
      setFel(felText(err))
    } finally {
      setSparar(false)
    }
  }

  return (
    <form onSubmit={(e) => void skicka(e)} className="pt-3 border-t border-stone-200 dark:border-stone-700 space-y-3" aria-label={`Lägg till kollega i ${orgNamn}`}>
      <div className="flex items-center gap-2">
        <UserPlus className="w-4 h-4 text-stone-500" aria-hidden="true" />
        <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Lägg till kollega</h4>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_220px_auto] gap-2 items-end">
        <Input
          id={`kollega-epost-${orgId}`}
          label="E-post"
          type="email"
          autoComplete="off"
          value={epost}
          onChange={(e) => {
            setEpost(e.target.value)
            setErbjudan(null)
          }}
          placeholder={epostPlatshallare(orgKind)}
          disabled={sparar}
        />
        <Select
          id={`kollega-roll-${orgId}`}
          label="Roll"
          value={roll}
          onChange={(e) => {
            setRoll(e.target.value as OrgRole)
            setErbjudan(null)
          }}
          disabled={sparar}
          options={roller.map((r) => ({ value: r, label: ORG_ROLL_ETIKETT[r] }))}
        />
        <Button type="submit" disabled={sparar}>
          {sparar && !erbjudan ? 'Lägger till…' : 'Lägg till'}
        </Button>
      </div>
      <p className="text-xs text-stone-500 dark:text-stone-400">
        Bjud in kollegan innan hen skapar ett konto: då får hen konsulentvyn. Ett konto som redan finns kan läggas till i
        organisationen, men personen måste själv säga ja till konsulentvyn på sin översikt.
      </p>

      {tillagd && (
        <p role="status" className="text-sm text-amber-800 dark:text-amber-300">
          {tillagd} är tillagd i {orgNamn}. Be personen logga in: saknar kontot konsulentvyn finns en fråga om den på
          Översikt, och bara personen själv kan svara ja. Ett konto som är kopplat som deltagare kan inte bli
          konsulentkonto. Fungerar det inte, mejla{' '}
          <a href="mailto:support@jobin.se" className="underline">support@jobin.se</a>.
        </p>
      )}

      {erbjudan && (
        <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800 space-y-2" aria-live="polite">
          <p className="text-sm text-stone-900 dark:text-stone-100">
            <strong>{erbjudan.adress}</strong> har inget konto på Jobin än. Vill du skicka en inbjudan via mejl? När personen
            skapat kontot via länken blir hen {ORG_ROLL_ETIKETT[erbjudan.roll].toLowerCase()} i {orgNamn} och får
            konsulentvyn. Länken gäller i 14 dagar.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={() => void bjudIn()} disabled={sparar}>
              <Mail className="w-4 h-4" aria-hidden="true" />
              {sparar ? 'Skickar…' : 'Skicka inbjudan via mejl'}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setErbjudan(null)} disabled={sparar}>
              Avbryt
            </Button>
          </div>
        </div>
      )}

      {utfall && <InbjudanUtfall utfall={utfall} />}

      {fel && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {fel}
        </p>
      )}

      <VantandeInbjudningar orgId={orgId} omgang={inbjudningsomgang} />
    </form>
  )
}

/** Ärlig status efter en inbjudan. "Skickad" bara när email_sent lästs tillbaka som true. */
function InbjudanUtfall({ utfall: u }: { utfall: KollegaInbjudanUtfall }) {
  if (u.mejl === 'skickat') {
    return (
      <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">
        Inbjudan är skickad till {u.email}. Personen blir medlem när kontot skapats.
      </p>
    )
  }
  const orsak = u.mejl === 'obekraftat'
    ? 'men vi kan inte bekräfta att mejlet gick iväg'
    : 'men mejlet kunde inte skickas'
  return (
    <p role="alert" className="text-sm text-amber-800 dark:text-amber-300">
      Inbjudan till {u.email} är sparad, {orsak}{u.detalj ? ` (${u.detalj})` : ''}. Kontakta personen själv, eller hör av
      dig till Jobin om det upprepas.
    </p>
  )
}

type InbjudningsLage =
  | { status: 'laddar' }
  | { status: 'fel'; fel: string }
  | { status: 'klart'; rader: KollegaInbjudan[]; nu: number }

/** Obesvarade kolleginbjudningar som jag skickat. Tre lägen; tom lista ritar ingenting. */
function VantandeInbjudningar({ orgId, omgang }: { orgId: string; omgang: number }) {
  const [lage, setLage] = useState<InbjudningsLage>({ status: 'laddar' })

  useEffect(() => {
    let aktiv = true
    orgApi
      .pendingColleagueInvites(orgId)
      .then((rader) => {
        // Klockan läses när svaret kommer, inte under render (react-hooks/purity).
        if (aktiv) setLage({ status: 'klart', rader, nu: Date.now() })
      })
      .catch((e: unknown) => {
        if (aktiv) setLage({ status: 'fel', fel: felText(e) })
      })
    return () => {
      aktiv = false
    }
  }, [orgId, omgang])

  if (lage.status === 'laddar') return null
  if (lage.status === 'fel') {
    return (
      <p className="text-xs text-stone-500 dark:text-stone-400">
        Obesvarade inbjudningar kunde inte hämtas: {lage.fel}
      </p>
    )
  }
  if (lage.rader.length === 0) return null

  return (
    <div className="space-y-2">
      <h5 className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">Obesvarade inbjudningar</h5>
      <ul className="space-y-1" aria-label="Obesvarade inbjudningar">
        {lage.rader.map((i) => {
          const utgangen = i.expires_at !== null && new Date(i.expires_at).getTime() < lage.nu
          return (
            <li key={i.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-stone-700 dark:text-stone-300">
              <span className="font-medium text-stone-900 dark:text-stone-100">{i.email}</span>
              {i.org_role && <span>{ORG_ROLL_ETIKETT[i.org_role]}</span>}
              <span className={i.email_sent ? 'text-stone-500 dark:text-stone-400' : 'text-amber-800 dark:text-amber-300'}>
                {i.email_sent ? 'Mejlet skickat' : 'Mejlet inte skickat'}
              </span>
              {i.expires_at && (
                <span className="text-stone-500 dark:text-stone-400">
                  {utgangen ? 'Länken har gått ut' : `Gäller till ${new Date(i.expires_at).toLocaleDateString('sv-SE')}`}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
