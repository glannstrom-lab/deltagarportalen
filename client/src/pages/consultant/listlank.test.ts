import { describe, it, expect } from 'vitest'
import { listState, tillbakaTillListan } from './listlank'

describe('listlank (KA2)', () => {
  it('återger listans parametrar', () => {
    const state = listState(new URLSearchParams('q=anna+b&filter=utan-plan&status=ACTIVE&sort=name'))
    expect(tillbakaTillListan(state)).toBe('/consultant/participants?q=anna+b&filter=utan-plan&status=ACTIVE&sort=name')
  })

  it.each([
    undefined, null, 'x', 42, {}, { listfraga: 5 }, { listfraga: '' },
    { listfraga: 'next=https://ond.example&x=1' },
  ])('faller tillbaka på listan för %o', (state) => {
    expect(tillbakaTillListan(state)).toBe('/consultant/participants')
  })

  it('kan aldrig byta sökväg', () => {
    for (const listfraga of ['https://ond.example', '//ond.example', '/../admin', '#/x', 'q=//ond.example&url=javascript:alert(1)']) {
      const mal = tillbakaTillListan({ listfraga })
      expect(mal === '/consultant/participants' || mal.startsWith('/consultant/participants?')).toBe(true)
      expect(mal).not.toContain('url=')
      expect(mal).not.toContain('//')
    }
  })
})
