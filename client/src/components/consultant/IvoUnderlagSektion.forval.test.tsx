/**
 * BX1 — IVO-underlaget förväljer det kvartal som ska rapporteras: under
 * kvartalets första månad det föregående. Stödmånaden förväljer föregående
 * månad till och med den 15:e.
 * Motprov: förvälj innevarande kvartal igen → januarifallen faller.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { IvoUnderlagSektion } from './IvoUnderlagSektion'

vi.mock('@/services/aktivitetApi', () => ({
  aktivitetsplanApi: { listAll: vi.fn(async () => []), listSessionsBetween: vi.fn(async () => []), update: vi.fn() },
  underlagApi: { listIPeriod: vi.fn(async () => []) },
  FORSORJNINGSHINDER: [],
  FORSORJNINGSHINDER_ETIKETT: {},
}))
vi.mock('@/pages/consultant/consultantParticipantsQuery', () => ({
  fetchCachedConsultantParticipants: vi.fn(async () => []),
}))

afterEach(() => { cleanup(); vi.useRealTimers() })

function renderaDen(ar: number, manad: number, dag: number) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(ar, manad - 1, dag, 10, 0, 0))
  render(<QueryClientProvider client={new QueryClient()}><IvoUnderlagSektion /></QueryClientProvider>)
}

const varde = (etikett: string) => (screen.getByLabelText(etikett) as HTMLSelectElement).value

describe('IvoUnderlagSektion — förvalt kvartal (BX1)', () => {
  it.each([
    [2026, 12, 27, '2026', '4'],
    [2027, 1, 4, '2026', '4'],
    [2027, 1, 31, '2026', '4'],
    [2027, 2, 1, '2027', '1'],
    [2027, 4, 2, '2027', '1'],
  ])('%i-%i-%i förväljer %s kvartal %s', (ar, manad, dag, valtAr, kvartal) => {
    renderaDen(ar, manad, dag)
    expect(varde('År')).toBe(valtAr)
    expect(varde('Kvartal')).toBe(kvartal)
  })

  it.each([
    [2027, 1, 4, '2026-12'],
    [2027, 1, 15, '2026-12'],
    [2027, 1, 16, '2027-01'],
    [2026, 12, 27, '2026-12'],
  ])('%i-%i-%i förväljer stödmånad %s', async (ar, manad, dag, vald) => {
    renderaDen(ar, manad, dag)
    await screen.findByLabelText('Stödmånad')
    expect(varde('Stödmånad')).toBe(vald)
  })
})
