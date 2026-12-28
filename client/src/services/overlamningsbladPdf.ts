/**
 * AIX15 — överlämningsbladet som PDF. Samma rader som i förhandsvisningen
 * (services/overlamningsblad.ts); inget läggs till här. jsPDF:s Helvetica
 * skriver inte tankstreck (se aktivitetsplanPdf.ts), därför vanligt bindestreck.
 */
import type { jsPDF } from 'jspdf'
import { loadJsPDFWithAutoTable } from './pdfLazyLoad'
import { INGET, KUNDE_INTE_LASAS, type Blad } from './overlamningsblad'

const ren = (s: string) => s.replace(/[–—]/g, '-')

export async function genereraOverlamningsbladPDF(blad: Blad): Promise<jsPDF> {
  const { jsPDF: JsPDF, autoTable } = await loadJsPDFWithAutoTable()
  const doc = new JsPDF('p', 'mm', 'a4')
  const marg = 18
  const bredd = doc.internal.pageSize.getWidth()

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text(ren(`Överlämningsblad: ${blad.deltagare}`), marg, marg, { maxWidth: bredd - marg * 2 })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(`Framtaget ${blad.framtaget} ur jobin.se. Innehåller personuppgifter.`, marg, marg + 7)

  const body: string[][] = []
  for (const a of blad.avsnitt) {
    if (a.status === 'fel') body.push([a.rubrik, KUNDE_INTE_LASAS, '-', '-'])
    else if (a.rader.length === 0) body.push([a.rubrik, INGET, '-', '-'])
    else for (const r of a.rader) body.push([a.rubrik, ren(r.text), ren(r.kalla), r.datum ?? '-'])
    if (a.not) body.push(['', ren(a.not), '', ''])
  }

  autoTable(doc, {
    startY: marg + 12,
    head: [['Område', 'Uppgift', 'Källa', 'Datum']],
    body,
    styles: { fontSize: 9, cellPadding: 1.8, valign: 'top' },
    headStyles: { fillColor: [68, 83, 78], textColor: 255 },
    columnStyles: { 0: { cellWidth: 32, fontStyle: 'bold' }, 2: { cellWidth: 34 }, 3: { cellWidth: 22 } },
    margin: { left: marg, right: marg },
  })
  return doc
}

export async function laddaNerOverlamningsblad(blad: Blad): Promise<void> {
  const doc = await genereraOverlamningsbladPDF(blad)
  const namn = blad.deltagare.trim().toLowerCase().replace(/[^a-z0-9åäö]+/g, '-').replace(/^-|-$/g, '') || 'deltagare'
  doc.save(`overlamningsblad-${namn}-${blad.framtaget}.pdf`)
}
