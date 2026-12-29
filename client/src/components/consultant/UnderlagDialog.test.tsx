/**
 * UnderlagDialog (F10) — det som lämnas till handläggaren är det som visas,
 * och ingenting går att skicka utan mottagare eller utan pass i perioden.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { screen, fireEvent, cleanup } from '@testing-library/react'
import { render } from '@/test/utils'
import { UnderlagDialog } from './UnderlagDialog'

vi.mock('@/services/aktivitetApi', async (importOriginal) => {
  const orig = await importOriginal<typeof import('@/services/aktivitetApi')>()
  return {
    ...orig,
    underlagApi: { lamna: vi.fn(), angra: vi.fn(), list: vi.fn() },
    aktivitetsplanApi: { listSessions: vi.fn() },
  }
})
vi.mock('@/services/orgApi', () => ({ orgApi: { colleagues: vi.fn().mockResolvedValue([]), myMemberships: vi.fn().mockResolvedValue([]) } }))
vi.mock('@/services/manadsunderlagPdf', () => ({ laddaNerManadsunderlag: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/lib/toast', () => ({ notifications: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/services/underlagspaketPdf', () => ({ laddaNerUnderlagspaket: vi.fn().mockResolvedValue(undefined) }))

const plan = { id: 'plan1', participant_id: 'p1', org_id: 'org1', start_date: '2026-10-01', end_date: null, weekly_hours_target: 11, jobsearch_hours_per_week: 3, status: 'active' as const, case_reference: null }
const pass = (date: string, attendance: string | null, extra: Record<string, unknown> = {}) => ({ date, attendance, ...extra })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 20, 10, 0, 0)) // 20 okt 2026
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

describe('UnderlagDialog — lämna', () => {
  it('räknar närvaron i perioden ur passen och visar den innan något skickas', async () => {
    render(
      <UnderlagDialog
        lage="lamna"
        plan={plan}
        sessions={[
          pass('2026-10-05', 'present'), pass('2026-10-06', 'absent_invalid'), pass('2026-10-07', null, { absence_reported_at: '2026-10-06T10:00:00Z' }),
          pass('2026-09-28', 'present'), // före perioden — räknas inte
        ] as never}
        onClose={vi.fn()}
        onSparat={vi.fn()}
      />,
    )
    // Perioden defaultar till innevarande månad (1–20 okt)
    expect(screen.getByRole('status')).toHaveTextContent(/3 pass: 1 närvarande, 0 giltig frånvaro, 1 ogiltig frånvaro/)
    expect(screen.getByRole('status')).toHaveTextContent(/1 ej markerade, 1 anmälda i förväg/)
  })

  it('går inte att skicka utan mottagare, och skickar sammanfattningen när mottagaren finns', async () => {
    const { underlagApi } = await import('@/services/aktivitetApi')
    vi.mocked(underlagApi.lamna).mockResolvedValue({ id: 'h1', recipient: 'Anna', period_from: '2026-10-01', period_to: '2026-10-20', handed_over_at: '2026-10-20T08:00:00Z', withdrawn_at: null } as never)
    const onSparat = vi.fn()
    render(<UnderlagDialog lage="lamna" plan={plan} sessions={[pass('2026-10-05', 'present')] as never} onClose={vi.fn()} onSparat={onSparat} />)

    const skicka = screen.getByRole('button', { name: 'Markera som lämnat' })
    expect(skicka).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/Mottagare/), { target: { value: 'Anna Andersson, Försörjningsstöd' } })
    expect(skicka).toBeEnabled()
    fireEvent.click(skicka)

    await vi.waitFor(() => expect(underlagApi.lamna).toHaveBeenCalledTimes(1))
    const arg = vi.mocked(underlagApi.lamna).mock.calls[0][0]
    expect(arg.recipient).toBe('Anna Andersson, Försörjningsstöd')
    expect(arg.period_from).toBe('2026-10-01')
    expect(arg.period_to).toBe('2026-10-20')
    expect(arg.summary).toMatchObject({ pass: 1, present: 1, absent_invalid: 0 })
    // RK8: dialogen stannar kvar med nedladdningen; raden lämnas till föräldern när den stängs.
    await screen.findByRole('button', { name: 'Ladda ner underlaget (PDF)' })
    expect(onSparat).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Klar' }))
    expect(onSparat).toHaveBeenCalledTimes(1)
  })

  it('RK8: efter att underlaget lämnats går det att ladda ner som PDF — för det lämnade underlaget', async () => {
    const { underlagApi } = await import('@/services/aktivitetApi')
    const { laddaNerUnderlagspaket } = await import('@/services/underlagspaketPdf')
    const h = { id: 'h1', recipient: 'Anna', period_from: '2026-10-01', period_to: '2026-10-20', handed_over_at: '2026-10-20T08:00:00Z', withdrawn_at: null }
    vi.mocked(underlagApi.lamna).mockResolvedValue(h as never)
    render(<UnderlagDialog lage="lamna" plan={plan} participantName="Omar Deltagare" sessions={[pass('2026-10-05', 'present')] as never} onClose={vi.fn()} onSparat={vi.fn()} />)
    fireEvent.change(screen.getByLabelText(/Mottagare/), { target: { value: 'Anna' } })
    fireEvent.click(screen.getByRole('button', { name: 'Markera som lämnat' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Ladda ner underlaget (PDF)' }))
    await vi.waitFor(() => expect(laddaNerUnderlagspaket).toHaveBeenCalledTimes(1))
    expect(vi.mocked(laddaNerUnderlagspaket).mock.calls[0][0]).toMatchObject({ plan, underlag: h, participantName: 'Omar Deltagare' })
  })

  it('går inte att skicka när perioden saknar pass — säger det i stället för att lämna ett tomt underlag', () => {
    render(<UnderlagDialog lage="lamna" plan={plan} sessions={[pass('2026-11-05', 'present')] as never} onClose={vi.fn()} onSparat={vi.fn()} />)
    fireEvent.change(screen.getByLabelText(/Mottagare/), { target: { value: 'Anna' } })
    expect(screen.getByRole('status')).toHaveTextContent(/Inga pass i perioden/)
    expect(screen.getByRole('button', { name: 'Markera som lämnat' })).toBeDisabled()
  })
})

describe('UnderlagDialog — månadsunderlag med faktaredogörelse (AIX12)', () => {
  const lamnaUnderlag = async (from = '2026-10-01') => {
    const { underlagApi } = await import('@/services/aktivitetApi')
    vi.mocked(underlagApi.lamna).mockResolvedValue({ id: 'h1', recipient: 'Anna', period_from: from, period_to: '2026-10-20', handed_over_at: '2026-10-20T08:00:00Z', withdrawn_at: null } as never)
    render(<UnderlagDialog lage="lamna" plan={plan} participantName="Omar Deltagare" sessions={[pass('2026-10-05', 'present')] as never} onClose={vi.fn()} onSparat={vi.fn()} />)
    fireEvent.change(screen.getByLabelText(/Mottagare/), { target: { value: 'Anna' } })
    fireEvent.click(screen.getByRole('button', { name: 'Markera som lämnat' }))
    await screen.findByRole('heading', { name: 'Månadsunderlag' })
  }
  const oktoberPass = [{ date: '2026-10-05', start_time: '09:00', end_time: '12:00', activity_type: 'jobsearch', attendance: 'present' }]

  it('visar texten ur månadens pass och skickar med den i PDF:en', async () => {
    const { aktivitetsplanApi } = await import('@/services/aktivitetApi')
    const { laddaNerManadsunderlag } = await import('@/services/manadsunderlagPdf')
    vi.mocked(aktivitetsplanApi.listSessions).mockResolvedValue(oktoberPass as never)
    await lamnaUnderlag()

    await screen.findByText('Närvaro är registrerad på 1 pass, sammanlagt 3 timmar: 3 timmar anvisad aktivitet och 0 timmar eget jobbsökande.')
    expect(aktivitetsplanApi.listSessions).toHaveBeenCalledWith('plan1', '2026-10-01', '2026-10-31')
    fireEvent.click(screen.getByRole('button', { name: 'Ladda ner månadsunderlag för oktober 2026 (PDF)' }))
    await vi.waitFor(() => expect(laddaNerManadsunderlag).toHaveBeenCalledWith({ plan, ym: '2026-10', participantName: 'Omar Deltagare', medRedogorelse: true }))
  })

  it('går att välja bort', async () => {
    const { aktivitetsplanApi } = await import('@/services/aktivitetApi')
    const { laddaNerManadsunderlag } = await import('@/services/manadsunderlagPdf')
    vi.mocked(aktivitetsplanApi.listSessions).mockResolvedValue(oktoberPass as never)
    await lamnaUnderlag()
    fireEvent.click(screen.getByRole('checkbox', { name: /Ta med faktaredogörelsen/ }))
    expect(screen.queryByRole('region', { name: /Faktaredogörelse/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Ladda ner månadsunderlag/ }))
    await vi.waitFor(() => expect(laddaNerManadsunderlag).toHaveBeenCalledWith(expect.objectContaining({ medRedogorelse: false })))
  })

  it('går passen inte att hämta kan texten inte följa med osedd', async () => {
    const { aktivitetsplanApi } = await import('@/services/aktivitetApi')
    vi.mocked(aktivitetsplanApi.listSessions).mockRejectedValue(new Error('nät'))
    await lamnaUnderlag()
    await screen.findByText(/Passen kunde inte hämtas/, undefined, { timeout: 5000 })
    expect(screen.getByRole('button', { name: /Ladda ner månadsunderlag/ })).toBeDisabled()
  })

  it('en period över två månader får ett månadsval', async () => {
    const { aktivitetsplanApi } = await import('@/services/aktivitetApi')
    vi.mocked(aktivitetsplanApi.listSessions).mockResolvedValue([])
    await lamnaUnderlag('2026-09-15')
    expect(screen.getByLabelText('Stödmånad')).toHaveValue('2026-09')
    await screen.findByText('Inga pass är registrerade i september 2026. Det finns därför inga timmar att redovisa.')
  })
})

describe('UnderlagDialog — ångra', () => {
  it('kräver ett skäl och skickar det', async () => {
    const { underlagApi } = await import('@/services/aktivitetApi')
    vi.mocked(underlagApi.angra).mockResolvedValue({ id: 'h1', withdrawn_at: '2026-10-20T09:00:00Z', withdrawn_reason: 'Fel period' } as never)
    const onSparat = vi.fn()
    render(
      <UnderlagDialog
        lage="angra"
        underlag={{ id: 'h1', handed_over_at: '2026-10-20T08:00:00Z', withdrawn_at: null } as never}
        onClose={vi.fn()}
        onSparat={onSparat}
      />,
    )
    const knapp = screen.getByRole('button', { name: 'Ångra underlaget' })
    expect(knapp).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/Varför ångras/), { target: { value: 'Fel period' } })
    fireEvent.click(knapp)
    await vi.waitFor(() => expect(underlagApi.angra).toHaveBeenCalledWith('h1', 'Fel period'))
    await vi.waitFor(() => expect(onSparat).toHaveBeenCalledTimes(1))
  })
})
