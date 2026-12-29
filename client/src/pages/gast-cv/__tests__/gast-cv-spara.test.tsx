/** G14: efter registreringen — aldrig skriva över, aldrig tappa det skrivna. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@/i18n/config'
import Register from '@/pages/Register'
import { SparaGastCv } from '../SparaGastCv'
import { GAST_CV_NYCKEL } from '../gastCvNyckel'
import { GAST_NYCKEL } from '../../interest-guide/gast/gastNyckel'
import { GAST_FRAGOR } from '../../interest-guide/gast/gastSvar'

const getCV = vi.fn()
const updateCV = vi.fn()
const saveVersion = vi.fn()
const signUp = vi.fn()
vi.mock('@/services/cvApi', () => ({
  cvApi: {
    getCV: () => getCV(),
    updateCV: (d: unknown) => updateCV(d),
    saveVersion: (n: string, d: unknown) => saveVersion(n, d),
  },
}))
vi.mock('@/services/consentApi', () => ({ saknadeGrundsamtycken: () => [] }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel?: (s: unknown) => unknown) => {
    const s = { profile: { id: 'u1' }, signUp: (d: unknown) => signUp(d), signInWithGoogle: vi.fn() }
    return sel ? sel(s) : s
  },
}))

const utkast = JSON.stringify({ cv: { firstName: 'Sara', title: 'Lagerarbetare' }, steg: 3, klar: true, tid: Date.now() })

const visa = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/prova-cv']}>
        <Routes>
          <Route path="/prova-cv" element={<SparaGastCv />} />
          <Route path="/cv" element={<p>CV-byggaren</p>} />
          <Route path="/cv/my-cvs" element={<p>Mina CV</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  vi.clearAllMocks()
  getCV.mockResolvedValue(null)
  updateCV.mockResolvedValue({})
  saveVersion.mockResolvedValue({})
})
afterEach(cleanup)

describe('SparaGastCv', () => {
  it('sparar som första CV när kontot är tomt, och rensar webbläsaren', async () => {
    sessionStorage.setItem(GAST_CV_NYCKEL, utkast)
    visa()
    expect(await screen.findByText('CV-byggaren')).toBeInTheDocument()
    expect(updateCV).toHaveBeenCalledWith(expect.objectContaining({ firstName: 'Sara', template: 'minimal' }))
    expect(saveVersion).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(GAST_CV_NYCKEL)).toBeNull()
  })

  it('skriver aldrig över ett befintligt CV — sparar en version om man vill', async () => {
    sessionStorage.setItem(GAST_CV_NYCKEL, utkast)
    getCV.mockResolvedValue({ firstName: 'Sara', workExperience: [] })
    visa()
    fireEvent.click(await screen.findByRole('button', { name: 'Spara som egen version' }))
    expect(await screen.findByText('Mina CV')).toBeInTheDocument()
    expect(saveVersion).toHaveBeenCalledWith(expect.stringContaining('CV utan konto'), expect.objectContaining({ title: 'Lagerarbetare' }))
    expect(updateCV).not.toHaveBeenCalled()
  })

  it('frågar först när utkastet kommer från en annan flik', async () => {
    localStorage.setItem(GAST_CV_NYCKEL, utkast)
    visa()
    expect(await screen.findByText('Spara CV:t på ditt konto?')).toBeInTheDocument()
    expect(updateCV).not.toHaveBeenCalled()
  })

  it('behåller utkastet och säger till när sparandet misslyckas', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    sessionStorage.setItem(GAST_CV_NYCKEL, utkast)
    updateCV.mockRejectedValue(new Error('nät'))
    visa()
    expect(await screen.findByRole('alert')).toHaveTextContent('Vi kunde inte spara ditt CV')
    expect(sessionStorage.getItem(GAST_CV_NYCKEL)).not.toBeNull()
  })

  it('säger till om ett yrkestest också väntar', async () => {
    sessionStorage.setItem(GAST_CV_NYCKEL, utkast)
    const answers = Object.fromEntries(GAST_FRAGOR.map((q) => [q.id, 3]))
    sessionStorage.setItem(GAST_NYCKEL, JSON.stringify({ answers, index: 0, klar: true }))
    visa()
    const lank = await screen.findByRole('link', { name: 'Spara yrkestestet' })
    expect(lank.getAttribute('href')).toBe('/prova-yrkestest')
    expect(sessionStorage.getItem(GAST_NYCKEL)).not.toBeNull()
  })
})

describe('Register från gäst-CV:t', () => {
  async function registrera(url: string) {
    const { container } = render(<MemoryRouter initialEntries={[url]}><Register /></MemoryRouter>)
    const falt = (namn: string, varde: string) =>
      fireEvent.change(container.querySelector(`[name="${namn}"]`)!, { target: { value: varde } })
    falt('firstName', 'Test')
    falt('email', 'test@example.com')
    falt('password', 'Riktigt-Bra-Ord7!')
    fireEvent.click(container.querySelector('[name="acceptTerms"]')!)
    fireEvent.click(container.querySelector('[name="acceptPrivacy"]')!)
    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() => expect(signUp).toHaveBeenCalled())
  }

  it('kopierar både CV och yrkestest när e-posten måste bekräftas', async () => {
    signUp.mockResolvedValue({ error: null, needsConfirmation: true })
    sessionStorage.setItem(GAST_CV_NYCKEL, utkast)
    sessionStorage.setItem(GAST_NYCKEL, JSON.stringify({ answers: { r1: 3 }, index: 0, klar: false }))
    await registrera('/register?returnTo=%2Fprova-cv')
    await waitFor(() => expect(localStorage.getItem(GAST_CV_NYCKEL)).not.toBeNull())
    expect(localStorage.getItem(GAST_NYCKEL)).not.toBeNull()
  })

  it('skriver ingen kopia när registreringen gäller något annat', async () => {
    signUp.mockResolvedValue({ error: null, needsConfirmation: true })
    sessionStorage.setItem(GAST_CV_NYCKEL, utkast)
    await registrera('/register?returnTo=%2Fcv')
    expect(localStorage.getItem(GAST_CV_NYCKEL)).toBeNull()
  })
})
