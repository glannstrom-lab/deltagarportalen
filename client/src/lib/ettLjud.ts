/**
 * Bara en röst åt gången. Rådgivarens hälsning startar själv, och uppläsningen
 * startas av läsaren. Utan det här talade de i mun på varandra, bland annat i
 * krisstödet (hittat i webbläsaren 2026-12-28).
 */
const HANDELSE = 'jobin-ljud-startar'

/** Anropas när en röst börjar. Alla andra tystnar. */
export function taOverLjudet(agare: object): void {
  window.dispatchEvent(new CustomEvent(HANDELSE, { detail: agare }))
}

/** `tystna` körs när någon annan börjar. Returnerar avregistreringen. */
export function narAnnatLjudStartar(agare: object, tystna: () => void): () => void {
  const lyssna = (e: Event) => {
    if ((e as CustomEvent<object>).detail !== agare) tystna()
  }
  window.addEventListener(HANDELSE, lyssna)
  return () => window.removeEventListener(HANDELSE, lyssna)
}
