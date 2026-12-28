/**
 * Spara ett färdigt intressetest på kontot. Enda vägen: TestTab (inloggad) och
 * gästsvaren efter registreringen går båda hit.
 */
import {
  calculateUserProfile,
  calculateJobMatches,
  ICF_FRAGE_IDN,
} from '@/services/interestGuideData'
import { interestGuideApi } from '@/services/cloudStorage'
import { userApi } from '@/services/userApi'

/** `false` = resultatet är INTE sparat. */
export async function sparaIntresseResultat(
  answers: Record<string, number>,
  currentStep: number,
  harHalsosamtycke: boolean
): Promise<boolean> {
  const calculatedProfile = calculateUserProfile(answers)

  // Calculate job matches for history
  const jobMatches = calculateJobMatches(calculatedProfile)
  const topOccupations = jobMatches.slice(0, 5).map(m => ({
    name: m.occupation.name,
    matchPercentage: m.matchPercentage
  }))

  // Markera klart — men bara om skrivningen faktiskt gick igenom.
  // Tidigare navigerade vi till resultatsidan oavsett utfall.
  const sparat = await interestGuideApi.saveProgress({
    current_step: currentStep,
    answers: answers,
    is_completed: true
  })
  if (!sparat) return false

  /*
    ART. 9-GRIND PÅ SKRIVNINGEN.

    `HealthConsentGate` omslöt bara ICF-avsnittets RENDERING i
    ResultsView. Datan skrevs ovillkorligt: `icf_profile` plus de åtta
    råa ICF-svaren hamnade i `interest_guide_history` oavsett samtycke.
    I prod fanns 10 sådana rader men bara EN profil med
    `health_consent_at` satt — nio personers självskattade kognition,
    koncentration, motorik, sensorik och ork lagrade utan uttryckligt
    samtycke. Grinden som fanns satt dessutom på `interest_results`,
    en tabell koden aldrig skriver till.

    Utan samtycke sparas resultatet ändå — men utan hälsodelen. Fail
    closed: kan vi inte läsa samtycket sparar vi inte ICF.
  */
  const svarUtanIcf = harHalsosamtycke
    ? answers
    : Object.fromEntries(
        Object.entries(answers).filter(([id]) => !ICF_FRAGE_IDN.includes(id))
      )
  // Utan svar på hälsofrågorna finns ingen hälsoprofil att spara — bara
  // beräkningens mittvärden. De får inte se ut som personens svar.
  const harIcfSvar = ICF_FRAGE_IDN.some(id => answers[id] !== undefined)

  // Save to history for comparison over time
  await interestGuideApi.saveToHistory({
    answers: svarUtanIcf,
    riasec_profile: calculatedProfile.riasec,
    bigfive_profile: calculatedProfile.bigFive,
    icf_profile: harHalsosamtycke && harIcfSvar ? calculatedProfile.icf : null,
    strong_interest: calculatedProfile.strongInterest,
    top_occupations: topOccupations
  }).catch(err => {
    console.error('Error saving to history:', err)
  })

  // Mark onboarding step as complete in cloud
  await userApi.updateOnboardingStep('interest', true).catch(err => {
    console.error('Error updating onboarding progress:', err)
  })

  // Also set localStorage for backwards compatibility
  localStorage.setItem('interest-result', 'true')
  return true
}
