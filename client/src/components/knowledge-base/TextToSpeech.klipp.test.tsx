/**
 * AIX30: förinspelat klipp i stället för webbläsarens röst, men bara när
 * texten är den som spelades in.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, fireEvent, cleanup } from '@testing-library/react'
import { narAnnatLjudStartar, taOverLjudet } from '@/lib/ettLjud'
import TextToSpeech from './TextToSpeech'
import { textUrMarkdown } from './articleMarkdown'

const SLUG = 'lattsvenska-a-kassa'
const snapshot = JSON.parse(
  readFileSync(resolve(__dirname, '../../../content/articles.snapshot.json'), 'utf8')
) as { articles: { slug: string; content: string }[] }
const content = snapshot.articles.find((a) => a.slug === SLUG)!.content

const rita = (kalla = content, sprak: 'sv' | 'en' = 'sv') =>
  render(<TextToSpeech text={textUrMarkdown(kalla)} kalla={kalla} klipp={SLUG} sprak={sprak} />)

const speak = vi.fn()
const medWebbrost = () => {
  vi.stubGlobal('SpeechSynthesisUtterance', class {})
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: { speak, cancel: vi.fn(), pause: vi.fn(), resume: vi.fn() },
  })
}

let play: ReturnType<typeof vi.fn>
let pause: ReturnType<typeof vi.fn>

beforeEach(() => {
  speak.mockClear()
  play = vi.fn(() => Promise.resolve())
  pause = vi.fn()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play as () => Promise<void>)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause as () => void)
})

afterEach(() => {
  cleanup() // före borttagningen av speechSynthesis, som städningen anropar
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete (window as unknown as Record<string, unknown>).speechSynthesis
})

const knapp = (namn: RegExp) => screen.getByRole('button', { name: namn })

describe('TextToSpeech med förinspelat klipp', () => {
  it('en röst åt gången: rådgivaren tystnar när uppläsningen startar, och tvärtom', () => {
    const radgivare = {}
    const tystna = vi.fn()
    const sluta = narAnnatLjudStartar(radgivare, tystna)
    rita()
    fireEvent.click(knapp(/lyssna/i))
    expect(tystna).toHaveBeenCalledTimes(1)
    expect(pause).not.toHaveBeenCalled()

    act(() => taOverLjudet(radgivare))
    expect(pause).toHaveBeenCalledTimes(1)
    expect(knapp(/lyssna/i)).toBeInTheDocument()
    expect(tystna).toHaveBeenCalledTimes(1)
    sluta()
  })

  it('visar knappen utan webbläsarröst och spelar, pausar och stoppar filen', () => {
    const { container } = rita()
    expect(container.querySelector('audio')?.getAttribute('src')).toBe(`/upplasning/${SLUG}-sv.mp3`)

    fireEvent.click(knapp(/lyssna/i))
    expect(play).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent(/datorröst|spelarDatorrost/i)

    fireEvent.click(knapp(/pausa/i))
    expect(pause).toHaveBeenCalledTimes(1)

    fireEvent.click(knapp(/sluta läsa|stoppa/i))
    expect(pause).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('status')).toHaveTextContent('')
  })

  it('läser med webbläsarens röst när texten ändrats sedan inspelningen', () => {
    medWebbrost()
    const { container } = rita(`${content}\n\nNy mening.`)
    expect(container.querySelector('audio')).toBeNull()
    fireEvent.click(knapp(/lyssna/i))
    expect(speak).toHaveBeenCalledTimes(1)
    expect(play).not.toHaveBeenCalled()
  })

  it('spelar inte ett svenskt klipp för engelsk text, och visar inget utan röst', () => {
    const { container } = rita(content, 'en')
    expect(container).toBeEmptyDOMElement()
  })

  it('går över till webbläsarens röst om filen inte går att spela', () => {
    medWebbrost()
    const { container } = rita()
    fireEvent.error(container.querySelector('audio')!)
    expect(container.querySelector('audio')).toBeNull()
    fireEvent.click(knapp(/lyssna/i))
    expect(speak).toHaveBeenCalledTimes(1)
  })
})
