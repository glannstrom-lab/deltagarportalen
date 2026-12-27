/** BX4 — ISO-veckans år: 1–3 januari 2027 hör till vecka 53, 2026. */
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@/test/utils'
import { CalendarHeader } from './CalendarHeader'

afterEach(cleanup)

describe('CalendarHeader — veckorubriken (BX4)', () => {
  it.each([
    [new Date(2027, 0, 1), 'Vecka 53, 2026'],
    [new Date(2027, 0, 3), 'Vecka 53, 2026'],
    [new Date(2027, 0, 4), 'Vecka 1, 2027'],
    [new Date(2025, 11, 29), 'Vecka 1, 2026'],
  ])('%s → %s', (datum, rubrik) => {
    render(<CalendarHeader currentDate={datum} view="week" onViewChange={() => {}} onNavigate={() => {}} />)
    expect(screen.getByText(rubrik)).toBeInTheDocument()
  })
})
