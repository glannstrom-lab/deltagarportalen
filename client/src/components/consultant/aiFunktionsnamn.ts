/**
 * Läsbara namn på AI-funktionerna i chefens AI-logg. Nyckeln är
 * `ai_usage_logs.function_name`. aiFunktionsnamn.test.ts fäller om en funktion
 * i api/_prompts eller en edge-funktion saknar namn här.
 */
export const FUNKTIONSNAMN: Record<string, string> = {
  // Personal
  'konsulent-rapportutkast': 'Rapportutkast (personal)',
  'konsulent-lagesbild': 'Lägesbild (personal)',
  'konsulent-journalpost': 'Journalpost från stolpar (personal)',
  'konsulent-namndtext': 'Text till nämnd (personal)',
  'konsulent-aktivitetsforslag': 'Aktivitetsförslag (personal)',
  // Deltagare, /api/ai
  'ai-team-chat': 'AI-teamets chatt',
  chatbot: 'Chattassistenten',
  'personligt-brev': 'Personligt brev',
  'cv-import': 'CV-import',
  'cv-import-erfarenhet': 'CV-import, erfarenheter',
  'cv-writing': 'Skrivhjälp i CV',
  'cv-jobbmatchning': 'Matchning mellan CV och jobb',
  'profile-summary': 'Profiltext',
  'linkedin-optimering': 'LinkedIn-texter',
  'ratta-stavning': 'Stavningskontroll',
  'rensa-tal': 'Städning av inläst tal',
  'intervju-simulator': 'Intervjuövning',
  'intervju-sammanfattning': 'Sammanfattning av intervjuövning',
  'intervju-berattelse': 'Berättelse inför intervju',
  'annons-forklaring': 'Förklaring av jobbannons',
  'annons-matchning': 'Matchning mot jobbannons',
  samtalsmanus: 'Manus till telefonsamtal',
  uppfoljningsmejl: 'Uppföljningsmejl',
  myndighetsbrev: 'Förklaring av myndighetsbrev',
  'gor-mindre': 'Uppgift delad i mindre steg',
  'vad-har-jag-med-mig': 'Vad har jag med mig',
  'vecko-reflektion': 'Veckans reflektion',
  karriarplan: 'Karriärplan',
  kompetensgap: 'Kompetensanalys',
  'adaptation-recommendations': 'Förslag på anpassningar',
  'adaptation-conversation': 'Samtal om anpassningar',
  // Deltagare, edge-funktioner
  'career-assistant-interview-prep': 'Intervjuförberedelse',
  'career-assistant-networking-help': 'Hjälp med nätverkande',
  'career-assistant-salary-compass': 'Lönekompassen',
  'career-assistant-education-guide': 'Utbildningsvägledning',
  'commute-planner': 'Pendlingsplanering',
  'company-analysis': 'Företagsanalys',
  'company-search': 'Företagssökning',
  'company-search-orgnr': 'Företagssökning på organisationsnummer',
  'industry-radar': 'Branschöversikt',
}
