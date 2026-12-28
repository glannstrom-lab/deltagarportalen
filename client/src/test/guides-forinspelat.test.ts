/** AIX30: guidesidans Lyssna-knapp använder klippet bara när texten stämmer. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { renderGuide } = require('../../scripts/lib/guide-template.cjs') as {
  renderGuide: (a: Record<string, unknown>, relaterade: unknown[]) => string
}
const snapshot = JSON.parse(
  readFileSync(resolve(__dirname, '../../content/articles.snapshot.json'), 'utf8')
) as { articles: (Record<string, unknown> & { slug: string; content: string })[] }
const artikel = snapshot.articles.find((a) => a.slug === 'lattsvenska-a-kassa')!

describe('guidesidans uppläsning', () => {
  it('pekar på klippet och dess spelare när texten stämmer', () => {
    const html = renderGuide(artikel, [])
    expect(html).toContain('data-klipp="/upplasning/lattsvenska-a-kassa-sv.mp3"')
    expect(html).toContain('/guider/lyssna-klipp.js')
  })

  it('faller tillbaka på webbläsarens röst när texten ändrats', () => {
    const html = renderGuide({ ...artikel, content: `${artikel.content}\n\nNy mening.` }, [])
    expect(html).not.toContain('data-klipp')
    expect(html).toContain('/guider/lyssna.js')
  })
})
