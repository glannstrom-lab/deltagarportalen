/**
 * aktivitetTidslinjeApi (KC12): fel kastar (aldrig tom lista), okända typer
 * filtreras bort, och frågan är filtrerad på deltagaren och sorterad nyast först.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const resultat = vi.fn()
const order = vi.fn()
const eq = vi.fn()
const select = vi.fn()
const from = vi.fn()

vi.mock('@/lib/supabase', () => ({
  supabase: { from: (...a: unknown[]) => from(...a) },
}))

import { hamtaAktivitetTidslinje, aktivitetDatum } from './aktivitetTidslinjeApi'

beforeEach(() => {
  resultat.mockReset()
  order.mockReset().mockImplementation(() => resultat())
  eq.mockReset().mockImplementation(() => ({ order }))
  select.mockReset().mockImplementation(() => ({ eq }))
  from.mockReset().mockImplementation(() => ({ select }))
})

describe('hamtaAktivitetTidslinje', () => {
  it('kastar vid fel — ett fel får aldrig se ut som tom aktivitet', async () => {
    resultat.mockResolvedValue({ data: null, error: { message: 'nätfel' } })
    await expect(hamtaAktivitetTidslinje('p1')).rejects.toThrow('nätfel')
  })

  it('returnerar [] först när det verkligen är tomt, utan fel', async () => {
    resultat.mockResolvedValue({ data: [], error: null })
    await expect(hamtaAktivitetTidslinje('p1')).resolves.toEqual([])
  })

  it('filtrerar bort okända typer (mood_logged, diary_entry, vad som helst)', async () => {
    resultat.mockResolvedValue({
      data: [
        { dag: '2026-12-12', typ: 'cv_updated', antal: 3, senast: '2026-12-12T10:00:00+00:00' },
        { dag: '2026-12-12', typ: 'mood_logged', antal: 1, senast: '2026-12-12T09:00:00+00:00' },
        { dag: '2026-12-11', typ: 'diary_entry', antal: 2, senast: '2026-12-11T08:00:00+00:00' },
        { dag: '2026-12-10', typ: 'okand_typ', antal: 1, senast: '2026-12-10T08:00:00+00:00' },
      ],
      error: null,
    })
    const ut = await hamtaAktivitetTidslinje('p1')
    expect(ut).toHaveLength(1)
    expect(ut[0]).toMatchObject({ dag: '2026-12-12', typ: 'cv_updated', antal: 3 })
  })

  it('frågar vyn filtrerat på deltagaren, med rätt kolumner, nyast först', async () => {
    resultat.mockResolvedValue({ data: [], error: null })
    await hamtaAktivitetTidslinje('deltagare-42')
    expect(from).toHaveBeenCalledWith('deltagare_tidslinje')
    expect(select).toHaveBeenCalledWith('dag, typ, antal, senast')
    expect(eq).toHaveBeenCalledWith('participant_id', 'deltagare-42')
    expect(order).toHaveBeenCalledWith('dag', { ascending: false })
  })

  it('behåller databasens ordning (nyast först) och rör inte ordningen', async () => {
    resultat.mockResolvedValue({
      data: [
        { dag: '2026-12-14', typ: 'job_saved', antal: 1, senast: 'x' },
        { dag: '2026-12-12', typ: 'cv_updated', antal: 2, senast: 'y' },
        { dag: '2026-12-01', typ: 'article_read', antal: 1, senast: 'z' },
      ],
      error: null,
    })
    const ut = await hamtaAktivitetTidslinje('p1')
    expect(ut.map((r) => r.dag)).toEqual(['2026-12-14', '2026-12-12', '2026-12-01'])
  })
})

describe('aktivitetDatum', () => {
  it('tolkar YYYY-MM-DD som lokal dag, inte UTC-midnatt', () => {
    const d = aktivitetDatum('2026-12-12')
    expect(d.getFullYear()).toBe(2026)
    expect(d.getMonth()).toBe(11)
    expect(d.getDate()).toBe(12)
  })
})
