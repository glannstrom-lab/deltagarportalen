/**
 * Förinspelade uppläsningar (AIX30). Webbläsarens svenska röst saknas ofta på
 * Android, så de viktigaste fasta texterna finns som mp3 i public/upplasning/.
 *
 * Klippen är gjorda en gång med ElevenLabs ur fast text. Ingen användardata
 * går dit, och inget syntetiseras när sidan visas (samma regel som
 * radgivarHalsningar.ts).
 *
 * `hash` är källtexten vid inspelningen: artikelns `content`, eller texten i
 * pages/wellness/krisstodText.ts. Stämmer den inte spelas klippet inte.
 * Grinden src/test/upplasningar-grind.test.ts fäller då, och klippet ska
 * spelas in igen. Uttalet är inte avlyssnat av en människa.
 *
 * Datan ligger i upplasningar.json så att även bygget (scripts/lib/upplasning.cjs)
 * kan läsa den.
 */
import data from './upplasningar.json'

export interface Klipp {
  fil: string
  /** Sekunder. */
  langd: number
  hash: string
}

export const UPPLASNINGAR = data.klipp as Record<string, Klipp>
export const UPPLASNINGSROST = { ...data.rost, modell: data.modell }

/** FNV-1a, 32 bitar. Måste ge samma svar som scripts/lib/upplasning.cjs. */
export function kallhash(text: string): string {
  const s = String(text || '').replace(/\r\n/g, '\n').trim()
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

export function hittaKlipp(nyckel: string, kalltext: string): Klipp | null {
  const klipp = UPPLASNINGAR[nyckel]
  return klipp && klipp.hash === kallhash(kalltext) ? klipp : null
}
