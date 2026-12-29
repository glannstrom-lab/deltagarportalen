/**
 * Webbläsarens egen utskrift av gäst-CV:t. Samma layout som PDF-vägen
 * (CVPrintLayout), lagd direkt under <body>, osynlig på skärmen och ensam på
 * pappret. Då fungerar både knappen och Ctrl+P, och inget CV behöver skickas
 * någonstans.
 */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CVPrintLayout } from '@/components/cv/CVPrintLayout'
import type { CVData } from '@/services/supabaseApi'

const CSS = `
  @media screen { .gast-cv-utskrift { display: none; } }
  @media print {
    body > *:not(.gast-cv-utskrift) { display: none !important; }
    /* Förhandsvisningen på skärmen (CVPreview) har egna globala utskriftsregler
       som gör varje .cv-preview absolut placerad. Då försvinner marginalerna på
       sida 2 — så de tas tillbaka här. */
    .gast-cv-utskrift .cv-preview { position: static !important; }
  }
`

export function GastCvUtskrift({ data }: { data: CVData }) {
  // CVPrintLayout sätter vit bakgrund direkt på html/body/#root (den är byggd
  // för en egen sida). Här lever skärmsidan kvar, så vi återställer — annars
  // blir mörkt läge vitt. Läses före barnets effekter.
  const [fore] = useState(() =>
    [document.documentElement, document.body, document.getElementById('root')].map(
      (el) => [el, el?.getAttribute('style') ?? null] as const,
    ),
  )
  useEffect(() => {
    // Barnets effekt har redan körts när förälderns körs.
    for (const [el, stil] of fore) {
      if (!el) continue
      if (stil === null) el.removeAttribute('style')
      else el.setAttribute('style', stil)
    }
  }, [fore])

  return createPortal(
    <div className="gast-cv-utskrift">
      <style>{CSS}</style>
      <CVPrintLayout data={data} />
    </div>,
    document.body,
  )
}
