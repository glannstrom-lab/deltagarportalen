/**
 * TT3/G14: yrkestestet utan konto. Vaktar att inga hälsofrågor ställs, att
 * svaren överlever omladdning, och att sparandet efter inloggning varken
 * skriver över ett befintligt test eller tappar svaren när det misslyckas.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@/test/utils'
import GastYrkestest from '@/pages/GastYrkestest'
import { allQuestions, ICF_FRAGE_IDN } from '@/services/interestGuideData'
import { GAST_FRAGOR, GAST_NYCKEL, lasGastLage, gastAttSpara } from '../gast/gastSvar'
import { sparaGastKopia, rensaGammalGastKopia } from '../gast/gastNyckel'

const auth = { isAuthenticated: false, profile: null as Record<string, unknown> | null }
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (selector?: (s: typeof auth) => unknown) => (selector ? selector(auth) : auth),
}))
vi.mock('@/components/layout/LanguageSwitcher', () => ({ LanguageSwitcher: () => null }))

const getProgress = vi.fn()
const saveProgress = vi.fn()
const saveToHistory = vi.fn()
vi.mock('@/services/cloudStorage', () => ({
  interestGuideApi: {
    getProgress: (...a: unknown[]) => getProgress(...a),
    saveProgress: (...a: unknown[]) => saveProgress(...a),
    saveToHistory: (...a: unknown[]) => saveToHistory(...a),
  },
}))
vi.mock('@/services/userApi', () => ({ userApi: { updateOnboardingStep: vi.fn().mockResolvedValue(undefined) } }))

const svar = Object.fromEntries(GAST_FRAGOR.map((q) => [q.id, 4]))
const klart = { answers: svar, index: GAST_FRAGOR.length - 1, klar: true }
const inloggad = () => {
  auth.isAuthenticated = true
  auth.profile = { id: 'u1', terms_accepted_at: '2026-01-01', privacy_accepted_at: '2026-01-01', health_consent_at: '2026-01-01' }
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  auth.isAuthenticated = false
  auth.profile = null
  getProgress.mockReset().mockResolvedValue(null)
  saveProgress.mockReset().mockResolvedValue(true)
  saveToHistory.mockReset().mockResolvedValue({})
})
afterEach(cleanup)

describe('gästläget: frågorna', () => {
  it('ställer alla frågor utom hälsofrågorna: 26 av 34', () => {
    expect(allQuestions).toHaveLength(34)
    expect(GAST_FRAGOR).toHaveLength(26)
    expect(GAST_FRAGOR.filter((q) => q.section === 'icf' || ICF_FRAGE_IDN.includes(q.id))).toEqual([])
  })

  it('ett hälsosvar i lagringen följer inte med', () => {
    sessionStorage.setItem(GAST_NYCKEL, JSON.stringify({ ...klart, answers: { ...svar, [ICF_FRAGE_IDN[0]]: 1 } }))
    expect(Object.keys(lasGastLage()!.answers)).not.toContain(ICF_FRAGE_IDN[0])
  })

  it('går hela vägen, överlever omladdning och visar resultat utan procent och utan serveranrop', () => {
    const forsta = render(<GastYrkestest />)
    fireEvent.click(screen.getByRole('button', { name: /starta|börja|start/i }))
    const svara = (antal: number) => {
      for (let i = 0; i < antal; i++) {
        fireEvent.click(screen.getAllByRole('radio')[3])
        fireEvent.submit(screen.getByRole('radiogroup').closest('form')!)
      }
    }
    svara(10)
    forsta.unmount()

    render(<GastYrkestest />)
    expect(screen.getByText('Fråga 11 av 26')).toBeInTheDocument()
    svara(16)

    expect(screen.getByRole('link', { name: 'Spara ditt resultat – skapa gratis konto' })).toHaveAttribute(
      'href',
      expect.stringContaining('/register?returnTo=%2Fprova-yrkestest'),
    )
    expect(document.body.textContent).not.toContain('%')
    expect(getProgress).not.toHaveBeenCalled()
    expect(saveProgress).not.toHaveBeenCalled()
    // Ingen kopia förrän registreringen kräver e-postbekräftelse (Register.tsx).
    fireEvent.click(screen.getByRole('link', { name: 'Spara ditt resultat – skapa gratis konto' }))
    expect(localStorage.getItem(GAST_NYCKEL)).toBeNull()
  })
})

describe('gästläget: sparandet efter inloggning', () => {
  beforeEach(() => {
    inloggad()
    sessionStorage.setItem(GAST_NYCKEL, JSON.stringify(klart))
  })

  it('sparar klart test utan hälsoprofil och tömmer lagringen', async () => {
    render(<GastYrkestest />)
    await waitFor(() => expect(sessionStorage.getItem(GAST_NYCKEL)).toBeNull())
    expect(saveProgress).toHaveBeenCalledWith(expect.objectContaining({ is_completed: true, answers: svar }))
    // Samtycke finns, men frågorna har inte ställts: ingen påhittad profil.
    expect(saveToHistory.mock.calls[0][0].icf_profile).toBeNull()
  })

  it('skriver inte över ett befintligt test utan att fråga', async () => {
    getProgress.mockResolvedValue({ answers: { r1: 2 }, is_completed: true })
    render(<GastYrkestest />)
    expect(await screen.findByText('Det finns redan ett test på ditt konto')).toBeInTheDocument()
    expect(saveProgress).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Byt till de nya svaren' }))
    await waitFor(() => expect(saveProgress).toHaveBeenCalledTimes(1))
  })

  it('behåller svaren och visar felet när sparandet misslyckas', async () => {
    saveProgress.mockResolvedValue(false)
    render(<GastYrkestest />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Vi kunde inte spara resultatet')
    expect(sessionStorage.getItem(GAST_NYCKEL)).not.toBeNull()
  })

  it('sparar inte när kontot inte går att läsa', async () => {
    getProgress.mockRejectedValue(new Error('nät'))
    render(<GastYrkestest />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(saveProgress).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(GAST_NYCKEL)).not.toBeNull()
  })

  it('mejlvägen: kopian bär svaren till en ny flik, frågar först och tas bort efter sparandet', async () => {
    sparaGastKopia()
    sessionStorage.clear()
    render(<GastYrkestest />)
    expect(await screen.findByText('Spara testet på ditt konto?')).toBeInTheDocument()
    expect(saveProgress).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Spara svaren' }))
    await waitFor(() => expect(localStorage.getItem(GAST_NYCKEL)).toBeNull())
    expect(saveProgress).toHaveBeenCalledWith(expect.objectContaining({ answers: svar }))
  })

  it('en kopia äldre än ett dygn räknas inte', () => {
    sessionStorage.clear()
    localStorage.setItem(GAST_NYCKEL, JSON.stringify({ ...klart, tid: Date.now() - 25 * 3_600_000 }))
    expect(gastAttSpara()).toBeNull()
    expect(localStorage.getItem(GAST_NYCKEL)).toBeNull()

    localStorage.setItem(GAST_NYCKEL, JSON.stringify({ ...klart, tid: Date.now() - 25 * 3_600_000 }))
    rensaGammalGastKopia()
    expect(localStorage.getItem(GAST_NYCKEL)).toBeNull()
  })
})
