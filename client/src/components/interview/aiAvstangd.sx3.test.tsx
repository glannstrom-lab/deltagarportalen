/** SX3: med AI avstängt ska felets egen förklaring visas, inte "försök igen". */
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const FORKLARING = 'AI-funktionerna är avstängda av Testkommun.'
const avstangd = () => Promise.reject(Object.assign(new Error(FORKLARING), { code: 'AI_CONSENT_REQUIRED' }))

vi.mock('@/services/berattelseApi', async (orig) => ({
  ...(await orig<typeof import('@/services/berattelseApi')>()),
  byggBerattelse: () => avstangd(),
}))
vi.mock('@/services/rattstavningApi', async (orig) => ({
  ...(await orig<typeof import('@/services/rattstavningApi')>()),
  foreslaRattningar: () => avstangd(),
}))
vi.mock('@/services/talApi', async (orig) => ({
  ...(await orig<typeof import('@/services/talApi')>()),
  rensaTal: () => avstangd(),
}))
vi.mock('@/services/matchskalApi', () => ({ hamtaMatchskal: () => avstangd() }))
vi.mock('@/hooks/useVoiceInput', () => ({
  useVoiceInput: ({ onTranscript }: { onTranscript: (t: string) => void }) => ({
    isRecording: false,
    isSupported: true,
    toggleRecording: () => onTranscript('jag har jobbat på lager'),
    stopRecording: () => {},
  }),
}))

import { BerattelseByggare } from './BerattelseByggare'
import { Rattstavning } from '@/components/cover-letter/Rattstavning'
import { PrataSaSkriverVi } from '@/components/tal/PrataSaSkriverVi'
import { AnnonsMatchning } from '@/components/jobs/AnnonsMatchning'

describe('SX3: avstängd AI', () => {
  it('rättstavningen', async () => {
    render(<Rattstavning text="Hej jag söker jobbet" onApply={() => {}} />)
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText(FORKLARING)).toBeInTheDocument()
    expect(screen.queryByText(/Försök igen/)).toBeNull()
  })

  it('Prata, så skriver vi', async () => {
    render(<PrataSaSkriverVi text="" onApply={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /Prata in text/ }))
    fireEvent.click(screen.getByRole('button', { name: /Städa texten/ }))
    expect(await screen.findByText(FORKLARING)).toBeInTheDocument()
  })

  it('berättelsebyggaren', async () => {
    render(<MemoryRouter><BerattelseByggare onOva={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { expanded: false }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'En gång hjälpte jag en kund att hitta rätt vara.' } })
    fireEvent.click(screen.getByRole('button', { name: /Gå vidare/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(FORKLARING)
  })

  it('annonsmatchningen erbjuder inget nytt försök', async () => {
    render(<MemoryRouter><AnnonsMatchning annons={{ id: '1', text: 'x'.repeat(60) }} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByRole('alert')).toHaveTextContent(FORKLARING)
    expect(screen.queryByRole('button', { name: /Försök igen/ })).toBeNull()
  })
})
