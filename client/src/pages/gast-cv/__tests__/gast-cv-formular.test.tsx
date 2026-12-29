/** G14: CV utan konto — formuläret, lagringen och att inget lämnar webbläsaren. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import '@/i18n/config'
import GastCv from '@/pages/GastCv'
import { GAST_CV_NYCKEL, rensaGammalGastCvKopia, sparaGastCvKopia } from '../gastCvNyckel'
import { byggCvData, gastCvAttSpara, lasGastCv, liknarPersonnummer, skrivGastCv, tomtCv } from '../gastCvData'

vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: { isAuthenticated: boolean }) => unknown) => sel({ isAuthenticated: false }),
}))
vi.mock('@/components/layout/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }))

const visa = () => render(<MemoryRouter><GastCv /></MemoryRouter>)
const skriv = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const nasta = () => fireEvent.click(screen.getByRole('button', { name: 'Nästa' }))

beforeEach(() => {
  // jsdom saknar ResizeObserver, som CVPreview använder.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  sessionStorage.clear()
  localStorage.clear()
})
afterEach(cleanup)

describe('GastCv', () => {
  it('säger från början vad som händer och att PDF kräver konto', () => {
    visa()
    expect(screen.getByText(/stannar i den här webbläsaren/)).toBeInTheDocument()
    expect(screen.getByText(/PDF-nedladdning kräver konto/)).toBeInTheDocument()
  })

  it('går genom fyra steg, sparar i fliken och erbjuder utskrift och konto', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const forsta = visa()
    skriv('Förnamn', 'Sara')
    nasta()
    skriv('Jobb eller yrkesroll', 'Lagerarbetare')
    nasta()
    fireEvent.click(screen.getByRole('button', { name: 'Lägg till ett jobb' }))
    skriv('Jobbtitel', 'Plockare')
    // Omladdning mitt i: allt finns kvar.
    forsta.unmount()
    visa()
    expect(screen.getByLabelText('Jobbtitel')).toHaveValue('Plockare')
    nasta()
    // Kompetens som står kvar i fältet följer med.
    skriv('Något du är bra på', 'Truckkort')
    fireEvent.click(screen.getByRole('button', { name: 'Visa mitt CV' }))

    expect(screen.getByRole('button', { name: 'Skriv ut' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Skapa konto/ }).getAttribute('href')).toBe(
      '/register?returnTo=%2Fprova-cv',
    )
    expect(lasGastCv()?.cv.skills).toEqual([
      { id: expect.any(String), name: 'Truckkort', level: 3, category: 'other' },
    ])
    // Utskriften ligger direkt under body, och skalet har kvar sin egen bakgrund.
    expect(document.body.querySelector(':scope > .gast-cv-utskrift .cv-print-root')).not.toBeNull()
    expect(document.body.style.background).toBe('')
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(localStorage.getItem(GAST_CV_NYCKEL)).toBeNull()
  })

  it('tar bort allt först efter att man bekräftat', () => {
    visa()
    skriv('Förnamn', 'Sara')
    fireEvent.click(screen.getByRole('button', { name: 'Ta bort det jag skrivit' }))
    expect(sessionStorage.getItem(GAST_CV_NYCKEL)).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ja, ta bort' }))
    expect(sessionStorage.getItem(GAST_CV_NYCKEL)).toBeNull()
    expect(screen.getByLabelText('Förnamn')).toHaveValue('')
  })

  it('varnar för personnummer men inte för telefonnummer', () => {
    visa()
    skriv('Telefon', '070-123 45 67')
    expect(screen.queryByRole('alert')).toBeNull()
    skriv('Ort', '850101-1234')
    expect(screen.getByRole('alert')).toHaveTextContent('personnummer')
    expect(liknarPersonnummer('198501011234')).toBe(true)
    expect(liknarPersonnummer('0701234567')).toBe(false)
  })
})

describe('gäst-CV:ts lagring', () => {
  const lage = { cv: { ...tomtCv(), firstName: 'Sara' }, steg: 0, klar: false }

  it('släpper inte igenom okända fält eller fel typer', () => {
    sessionStorage.setItem(GAST_CV_NYCKEL, JSON.stringify({
      cv: { firstName: 'Sara', profileImage: 'x', user_id: 'u', skills: ['fel', { name: 'Ok' }], phone: 7 },
      steg: 99,
    }))
    const last = lasGastCv()!
    expect(last.steg).toBe(3)
    expect(last.cv).not.toHaveProperty('profileImage')
    expect(last.cv).not.toHaveProperty('user_id')
    expect(last.cv.phone).toBe('')
    expect(last.cv.skills.map((s) => s.name)).toEqual(['Ok'])
  })

  it('tar bort tomma rader innan något sparas', () => {
    const cv = { ...tomtCv(), workExperience: [{ id: '1', title: '', company: '', startDate: '' }] }
    expect(byggCvData(cv).workExperience).toEqual([])
    expect(byggCvData(cv).template).toBe('minimal')
  })

  it('en kopia äldre än ett dygn används inte och rensas', () => {
    skrivGastCv(lage)
    sparaGastCvKopia()
    sessionStorage.clear()
    expect(gastCvAttSpara()?.kalla).toBe('kopia')
    const post = JSON.parse(localStorage.getItem(GAST_CV_NYCKEL)!)
    localStorage.setItem(GAST_CV_NYCKEL, JSON.stringify({ ...post, tid: Date.now() - 25 * 3600_000 }))
    rensaGammalGastCvKopia()
    expect(localStorage.getItem(GAST_CV_NYCKEL)).toBeNull()
  })
})
