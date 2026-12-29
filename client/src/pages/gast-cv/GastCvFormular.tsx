/** Fyra korta steg: kontakt, om dig, erfarenhet, utbildning och kompetenser. */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { inputBase, labelBase } from '@/styles/design-system'
import { Post, Textruta } from './GastCvFalt'
import {
  ANTAL_STEG, SPRAKNIVAER, harPersonnummer, nyKompetens, nyUtbildning, nyttJobb, nyttSprak,
  type GastCvFalt, type GastCvLage,
} from './gastCvData'
import type { Education, Language, WorkExperience } from '@/types/cv'

const RUBRIKER = [
  ['kontakt', 'Kontakt'],
  ['omDig', 'Om dig'],
  ['erfarenhet', 'Erfarenhet'],
  ['utbildning', 'Utbildning och kompetenser'],
] as const

const byt = <T extends { id: string }>(rader: T[], radId: string, nytt: Partial<T>): T[] =>
  rader.map((r) => (r.id === radId ? { ...r, ...nytt } : r))

export function GastCvFormular({ lage, onChange }: { lage: GastCvLage; onChange: (nytt: GastCvLage) => void }) {
  const { t } = useTranslation()
  const { cv, steg } = lage
  const [kompetens, setKompetens] = useState('')
  const kompetensId = useId()
  const rubrikRef = useRef<HTMLHeadingElement>(null)
  const forraSteget = useRef(steg)

  // Nytt steg: flytta fokus till rubriken så att skärmläsare och tangentbord följer med.
  useEffect(() => {
    if (forraSteget.current !== steg) rubrikRef.current?.focus()
    forraSteget.current = steg
  }, [steg])

  const andra = (nytt: Partial<GastCvFalt>) => onChange({ ...lage, cv: { ...cv, ...nytt } })

  const laggTillKompetens = () => {
    const namn = kompetens.trim()
    if (!namn) return
    andra({ skills: [...cv.skills, nyKompetens(namn)] })
    setKompetens('')
  }

  const vidare = (e: FormEvent) => {
    e.preventDefault()
    // En halvskriven kompetens i fältet ska inte försvinna.
    const namn = kompetens.trim()
    const skills = namn ? [...cv.skills, nyKompetens(namn)] : cv.skills
    setKompetens('')
    onChange(
      steg < ANTAL_STEG - 1
        ? { ...lage, cv: { ...cv, skills }, steg: steg + 1 }
        : { ...lage, cv: { ...cv, skills }, klar: true },
    )
  }

  const [nyckel, svensk] = RUBRIKER[steg]

  return (
    <form
      onSubmit={vidare}
      noValidate
      className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-4 sm:p-6 space-y-4"
    >
      <div>
        <p className="text-sm text-stone-700 dark:text-stone-300" role="status">
          {t('cvBuilder.gast.steg', 'Steg {{nu}} av {{totalt}}', { nu: steg + 1, totalt: ANTAL_STEG })}
        </p>
        <h2 ref={rubrikRef} tabIndex={-1} className="text-xl font-bold text-stone-900 dark:text-stone-100 focus:outline-none">
          {t(`cvBuilder.gast.rubriker.${nyckel}`, svensk)}
        </h2>
        <p className="mt-1 text-sm text-stone-700 dark:text-stone-300">
          {t('cvBuilder.gast.allaValfria', 'Fyll i det du vill. Inget fält måste vara ifyllt.')}
        </p>
      </div>

      {harPersonnummer(cv) && (
        <p role="alert" className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-3 text-sm text-amber-900 dark:text-amber-200">
          {t('cvBuilder.gast.personnummerVarning', 'Det ser ut som ett personnummer. Ta bort det — det hör inte hemma i ett CV.')}
        </p>
      )}

      {steg === 0 && (
        <>
          <Input label={t('cvBuilder.gast.fornamn', 'Förnamn')} autoComplete="given-name" value={cv.firstName} onChange={(e) => andra({ firstName: e.target.value })} />
          <Input label={t('cvBuilder.gast.efternamn', 'Efternamn')} autoComplete="family-name" value={cv.lastName} onChange={(e) => andra({ lastName: e.target.value })} />
          <Input type="email" label={t('cvBuilder.gast.epost', 'E-post')} autoComplete="email" value={cv.email} onChange={(e) => andra({ email: e.target.value })} />
          <Input type="tel" label={t('cvBuilder.gast.telefon', 'Telefon')} autoComplete="tel" value={cv.phone} onChange={(e) => andra({ phone: e.target.value })} />
          <Input label={t('cvBuilder.gast.ort', 'Ort')} autoComplete="address-level2" value={cv.location} onChange={(e) => andra({ location: e.target.value })} />
          <p className="text-sm text-stone-700 dark:text-stone-300">
            {t('cvBuilder.gast.ingetPersonnummer', 'Skriv inte ditt personnummer. Det behövs inte i ett CV.')}
          </p>
        </>
      )}

      {steg === 1 && (
        <>
          <Input label={t('cvBuilder.gast.yrke', 'Jobb eller yrkesroll')} hint={t('cvBuilder.gast.yrkeHint', 'Till exempel Butikssäljare eller Lagerarbetare.')} value={cv.title} onChange={(e) => andra({ title: e.target.value })} />
          <Textruta label={t('cvBuilder.gast.omMig', 'Kort om dig')} hint={t('cvBuilder.gast.omMigHint', 'Två eller tre meningar: vad du kan och vad du vill göra.')} value={cv.summary} onChange={(summary) => andra({ summary })} />
        </>
      )}

      {steg === 2 && (
        <>
          <p className="text-sm text-stone-700 dark:text-stone-300">
            {t('cvBuilder.gast.erfarenhetHint', 'Jobb, praktik och uppdrag räknas. Har du inget ännu kan du hoppa över steget.')}
          </p>
          {cv.workExperience.map((jobb, i) => {
            const satt = (nytt: Partial<WorkExperience>) => andra({ workExperience: byt(cv.workExperience, jobb.id, nytt) })
            return (
              <Post key={jobb.id} rubrik={t('cvBuilder.gast.jobbNr', 'Jobb {{nr}}', { nr: i + 1 })} onTaBort={() => andra({ workExperience: cv.workExperience.filter((r) => r.id !== jobb.id) })}>
                <Input label={t('cvBuilder.gast.jobbtitel', 'Jobbtitel')} value={jobb.title} onChange={(e) => satt({ title: e.target.value })} />
                <Input label={t('cvBuilder.gast.arbetsplats', 'Arbetsplats')} value={jobb.company} onChange={(e) => satt({ company: e.target.value })} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input type="month" label={t('cvBuilder.gast.borjade', 'Började')} placeholder="ÅÅÅÅ-MM" value={jobb.startDate} onChange={(e) => satt({ startDate: e.target.value })} />
                  <Input type="month" label={t('cvBuilder.gast.slutade', 'Slutade')} placeholder="ÅÅÅÅ-MM" disabled={jobb.current} value={jobb.endDate ?? ''} onChange={(e) => satt({ endDate: e.target.value })} />
                </div>
                <label className="flex items-center gap-3 min-h-[44px] text-sm text-stone-800 dark:text-stone-200">
                  <input type="checkbox" className="h-5 w-5" checked={!!jobb.current} onChange={(e) => satt({ current: e.target.checked, endDate: '' })} />
                  {t('cvBuilder.gast.jobbarHar', 'Jag jobbar här nu')}
                </label>
                <Textruta rows={3} label={t('cvBuilder.gast.gjorde', 'Vad gjorde du?')} value={jobb.description ?? ''} onChange={(description) => satt({ description })} />
              </Post>
            )
          })}
          <Button type="button" variant="outline" className="w-full min-h-[44px]" onClick={() => andra({ workExperience: [...cv.workExperience, nyttJobb()] })}>
            {t('cvBuilder.gast.laggTillJobb', 'Lägg till ett jobb')}
          </Button>
        </>
      )}

      {steg === 3 && (
        <>
          {cv.education.map((utb, i) => {
            const satt = (nytt: Partial<Education>) => andra({ education: byt(cv.education, utb.id, nytt) })
            return (
              <Post key={utb.id} rubrik={t('cvBuilder.gast.utbildningNr', 'Utbildning {{nr}}', { nr: i + 1 })} onTaBort={() => andra({ education: cv.education.filter((r) => r.id !== utb.id) })}>
                <Input label={t('cvBuilder.gast.utbildningNamn', 'Utbildning eller kurs')} value={utb.degree} onChange={(e) => satt({ degree: e.target.value })} />
                <Input label={t('cvBuilder.gast.skola', 'Skola')} value={utb.school} onChange={(e) => satt({ school: e.target.value })} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input type="month" label={t('cvBuilder.gast.borjade', 'Började')} placeholder="ÅÅÅÅ-MM" value={utb.startDate} onChange={(e) => satt({ startDate: e.target.value })} />
                  <Input type="month" label={t('cvBuilder.gast.slutade', 'Slutade')} placeholder="ÅÅÅÅ-MM" value={utb.endDate ?? ''} onChange={(e) => satt({ endDate: e.target.value })} />
                </div>
              </Post>
            )
          })}
          <Button type="button" variant="outline" className="w-full min-h-[44px]" onClick={() => andra({ education: [...cv.education, nyUtbildning()] })}>
            {t('cvBuilder.gast.laggTillUtbildning', 'Lägg till en utbildning')}
          </Button>

          <div>
            <label htmlFor={kompetensId} className={labelBase}>
              {t('cvBuilder.gast.kompetens', 'Något du är bra på')}
            </label>
            <div className="flex gap-2">
              <input
                id={kompetensId}
                className={inputBase}
                value={kompetens}
                onChange={(e) => setKompetens(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  e.preventDefault()
                  laggTillKompetens()
                }}
              />
              <Button type="button" variant="outline" className="min-h-[44px]" onClick={laggTillKompetens}>
                {t('cvBuilder.gast.laggTill', 'Lägg till')}
              </Button>
            </div>
            {cv.skills.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {cv.skills.map((s) => (
                  <li key={s.id}>
                    <Button type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-[44px] border border-stone-300 dark:border-stone-600"
                      aria-label={t('cvBuilder.gast.taBortPost', 'Ta bort {{namn}}', { namn: s.name })}
                      onClick={() => andra({ skills: cv.skills.filter((r) => r.id !== s.id) })}
                    >
                      {s.name} <span aria-hidden="true">×</span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {cv.languages.map((sprak, i) => {
            const satt = (nytt: Partial<Language>) => andra({ languages: byt(cv.languages, sprak.id, nytt) })
            const rubrik = t('cvBuilder.gast.sprakNr', 'Språk {{nr}}', { nr: i + 1 })
            return (
              <Post key={sprak.id} rubrik={rubrik} onTaBort={() => andra({ languages: cv.languages.filter((r) => r.id !== sprak.id) })}>
                <Input label={t('cvBuilder.gast.sprak', 'Språk')} value={sprak.language} onChange={(e) => satt({ language: e.target.value })} />
                <label className="block">
                  <span className={labelBase}>{t('cvBuilder.gast.niva', 'Nivå')}</span>
                  <select className={inputBase} value={sprak.level} onChange={(e) => satt({ level: e.target.value as Language['level'] })}>
                    {SPRAKNIVAER.map((n, j) => (
                      <option key={n} value={n}>{t(`cvBuilder.gast.nivaer.${j}`, n)}</option>
                    ))}
                  </select>
                </label>
              </Post>
            )
          })}
          <Button type="button" variant="outline" className="w-full min-h-[44px]" onClick={() => andra({ languages: [...cv.languages, nyttSprak()] })}>
            {t('cvBuilder.gast.laggTillSprak', 'Lägg till ett språk')}
          </Button>
        </>
      )}

      <div className="flex gap-3 pt-2">
        {steg > 0 && (
          <Button type="button" variant="outline" size="lg" onClick={() => onChange({ ...lage, steg: steg - 1 })}>
            {t('cvBuilder.gast.tillbaka', 'Tillbaka')}
          </Button>
        )}
        <Button type="submit" size="lg" className="flex-1">
          {steg < ANTAL_STEG - 1 ? t('cvBuilder.gast.nasta', 'Nästa') : t('cvBuilder.gast.visaMittCv', 'Visa mitt CV')}
        </Button>
      </div>
    </form>
  )
}
