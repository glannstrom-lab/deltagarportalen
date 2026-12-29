/** AIX19: fasta regler. Hellre inget förslag än fel datum. */
import { describe, it, expect } from 'vitest'
import { hittaLoften } from './journalLoftesRegler'

const tisdag = new Date(2026, 11, 29, 10, 0) // tisdag 29 december 2026
const datum = (text: string, relativa = true) => hittaLoften(text, tisdag, relativa).map((l) => l.datum)

describe('hittaLoften', () => {
  it.each([
    ['Ska ringa arbetsgivaren på torsdag.', '2026-12-31'],
    ['Jag ska mejla CV:t i morgon.', '2026-12-30'],
    ['Lovade att skicka blanketten i övermorgon.', '2026-12-31'],
    ['Ringer henne nästa vecka.', '2027-01-04'],
    ['Ska följa upp på torsdag nästa vecka.', '2027-01-07'],
    ['Nästa vecka på fredag ska vi gå igenom planen.', '2027-01-08'],
    ['Ska boka besöket den 14 januari.', '2027-01-14'],
    ['Ska kontakta Anna 14/1.', '2027-01-14'],
    ['Ska ringa senast på måndag.', '2027-01-04'],
    ['Ska ringa torsdag 14/1.', '2027-01-14'],
  ])('%s → %s', (text, d) => {
    expect(datum(text)).toEqual([d])
  })

  it.each([
    'Ska eventuellt ringa på torsdag.',
    'Ska inte ringa på torsdag.',
    'Ska ringa på torsdag om hon svarar.',
    'Ska ringa på torsdag eller fredag.',
    'Ska ringa nästa torsdag.',
    'Ska ringa före den 14 januari.',
    'Ska ringa efter nyår.',
    'Ska ringa på tisdag.', // samma veckodag som anteckningen
    'Ska ringa om två veckor.',
    'Ska ringa den 31 februari.',
    'Ska ringa den 14 december.', // nästan ett år bort = troligen förflutet
    'Ska ringa på torsdag den 14/1 2027.'.replace('14/1 2027', '15/1'), // veckodagen stämmer inte
    'Ska söka jobb 1/2 dag.',
    'Ska ringa på torsdag om intervjun den 14 januari.',
    'Intervjun är på torsdag, Anna ska förbereda sig.',
    'Ringde arbetsgivaren på torsdag.',
    'Ska vi ringa på torsdag?',
    'Ska ringa arbetsgivaren.',
    'Träffades på torsdag i förra veckan.',
  ])('inget förslag: %s', (text) => {
    expect(datum(text)).toEqual([])
  })

  it('när skrivdagen är oklar räknas bara utskrivna datum', () => {
    expect(datum('Ska ringa i morgon.', false)).toEqual([])
    expect(datum('Ska ringa den 14 januari.', false)).toEqual(['2027-01-14'])
  })

  it('flera meningar ger ett förslag var, med meningen ordagrant', () => {
    expect(hittaLoften('Bra möte. Ska ringa på torsdag.\nHon ska skicka CV:t den 5 jan.', tisdag)).toEqual([
      { mening: 'Ska ringa på torsdag.', datum: '2026-12-31', uttryck: 'på torsdag' },
      { mening: 'Hon ska skicka CV:t den 5 jan.', datum: '2027-01-05', uttryck: 'den 5 jan' },
    ])
  })
})
