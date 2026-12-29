import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from './stores/authStore'
import { useAuthInit } from './hooks/useAuthInit'
import { medReturnTo, safeReturnTo, taSparatMal } from './lib/returnTo'
import { rensaGammalGastKopia } from './pages/interest-guide/gast/gastNyckel'
import { rensaGammalGastCvKopia } from './pages/gast-cv/gastCvNyckel'
import { RouteErrorBoundary, RouteLoadingFallback } from './components/RouteErrorBoundary'
import { Loader2 } from '@/components/ui/icons'

// Eager-loaded kritiska komponenter
import Layout, { ForetagskontoProvider } from './components/Layout'
// AG6 (2026-09-13): företagskontot är en organisation (kind='arbetsgivare'),
// personen är USER. Startsidan och skalet måste därför fråga medlemskapen.
import { useForetagskonto } from './hooks/useForetagskonto'
// E10 (2026-07-23): Landing/Login/Register lazy-laddas som alla andra sidor —
// de var de enda 3 av ~50 som låg kvar i entry (~33 kB gzip), och inloggade
// återkommande användare (majoriteten) renderar dem aldrig
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
// TT3/G14: yrkestestet utan konto — det de publika sidornas besökare kom för.
const GastYrkestest = lazy(() => import('./pages/GastYrkestest'))
// G14: CV-byggaren utan konto.
const GastCv = lazy(() => import('./pages/GastCv'))
const Landing = lazy(() => import('./pages/Landing'))
// Statiska info-sidor lazy-laddas (E6, 2026-07-10) — låg trafik, ~90 kB ur entry
const Privacy = lazy(() => import('./pages/Privacy'))
const Terms = lazy(() => import('./pages/Terms'))
const AiPolicy = lazy(() => import('./pages/AiPolicy'))
const Accessibility = lazy(() => import('./pages/Accessibility'))
const Driftstatus = lazy(() => import('./pages/Driftstatus'))
import CookieConsent from './components/CookieConsent'
import { EnergySaveMode } from './components/EnergySaveMode'
import { FocusModeProvider } from './components/FocusModeProvider'
import { FocusExitButton } from './components/focus/shell/FocusExitButton'
// UX34 (2026-08-05): sätter <title> per rutt och annonserar ruttbyten i en
// visuellt dold aria-live-region. Ligger utanför <Routes> så den täcker
// samtliga rutter — även login/register/landning.
import { RouteAnnouncer } from './components/layout/RouteAnnouncer'
import { ScrollTillToppen } from './components/layout/ScrollTillToppen'
import { KonsulentSamtyckeFraga } from '@/components/consultant/KonsulentSamtyckeFraga'
import { saknadeGrundsamtycken } from '@/services/consentApi'
import { TyckTillDialog } from '@/components/tyck-till/TyckTillDialog'

// Lazy-loaded sidor
const CVPage = lazy(() => import('./pages/CVPage'))
const TemplateSnapshot = lazy(() => import('./pages/TemplateSnapshot'))
const PrintCV = lazy(() => import('./pages/PrintCV'))
const CoverLetterPage = lazy(() => import('./pages/CoverLetterPage'))
const InterestGuide = lazy(() => import('./pages/InterestGuide'))
const KnowledgeBase = lazy(() => import('./pages/KnowledgeBase'))
const Article = lazy(() => import('./pages/Article'))
const Profile = lazy(() => import('./pages/Profile'))
const SharedProfile = lazy(() => import('./pages/SharedProfile'))
// JobTracker removed - using JobSearch instead
const JobSearch = lazy(() => import('./pages/JobSearch'))
const Career = lazy(() => import('./pages/Career'))
const Diary = lazy(() => import('./pages/Diary'))
const Wellness = lazy(() => import('./pages/Wellness'))
const Exercises = lazy(() => import('./pages/Exercises'))
const Settings = lazy(() => import('./pages/Settings'))
const Resources = lazy(() => import('./pages/Resources'))
const Help = lazy(() => import('./pages/Help'))
const Consultant = lazy(() => import('./pages/Consultant'))
// AG6: företagskontots sida — egna <Routes> under /foretag/*, som Consultant.
const Foretag = lazy(() => import('./pages/foretag/Foretag'))
const VisaSom = lazy(() => import('./pages/VisaSom'))
const SuperAdminPanel = lazy(() => import('./components/admin/SuperAdminPanel'))
const InviteHandler = lazy(() => import('./components/auth/InviteHandler'))
// PUB-1 (skarpt test 2026-09-28): glömt lösenord — fanns inte alls.
const GlomtLosenord = lazy(() => import('./pages/GlomtLosenord'))
const NyttLosenord = lazy(() => import('./pages/NyttLosenord'))
const LoggaInMedKod = lazy(() => import('./pages/LoggaInMedKod'))
// New feature pages
const Salary = lazy(() => import('./pages/Salary'))
const International = lazy(() => import('./pages/International'))
const PersonalBrand = lazy(() => import('./pages/PersonalBrand'))
const LinkedInOptimizer = lazy(() => import('./pages/LinkedInOptimizer'))
const SkillsGapAnalysis = lazy(() => import('./pages/SkillsGapAnalysis'))
const InterviewSimulator = lazy(() => import('./pages/InterviewSimulator'))
const Calendar = lazy(() => import('./pages/Calendar'))
const MinVecka = lazy(() => import('./pages/MinVecka'))
const Education = lazy(() => import('./pages/Education'))
const Applications = lazy(() => import('./pages/Applications'))
const Spontaneous = lazy(() => import('./pages/Spontaneous'))
const MyConsultant = lazy(() => import('./pages/MyConsultant'))
const AITeam = lazy(() => import('./pages/AITeam'))
const Network = lazy(() => import('./pages/Network'))
const ExternalResources = lazy(() => import('./pages/ExternalResources'))

// Hub pages (Phase 1 — navigation shell)
const HubOverview = lazy(() => import('./pages/hubs/HubOverview'))
const HubOverviewHistory = lazy(() => import('./pages/hubs/HubOverviewHistory'))
const JobsokHub = lazy(() => import('./pages/hubs/JobsokHub'))
const KarriarHub = lazy(() => import('./pages/hubs/KarriarHub'))
const ResurserHub = lazy(() => import('./pages/hubs/ResurserHub'))
const MinVardagHub = lazy(() => import('./pages/hubs/MinVardagHub'))

// STA (Steg till arbete) arkiverades 2026-09-12 — archive/2026-09-sta/. Ingen route.

/**
 * TR2 (2026-09-24): en gäst som klickar på ett verktyg från en guide skickades
 * alltid till inloggningen ("Välkommen tillbaka!") — även första gången hon
 * någonsin var här. Hon ska till registreringen, men den som redan har konto
 * ska fortfarande till inloggningen.
 *
 * Det fanns ingen befintlig signal som överlever utloggning: Supabase-sessionen
 * (`supabase.auth.token`) tas bort vid signOut, och `auth-storage` m.fl. rensas
 * av `clearUserScopedStorage()` (utils/safeStorage.ts). Därför en egen flagga,
 * satt i `App` varje gång `isAuthenticated` blir sann — det täcker lösenord,
 * Google, inbjudan och återställd session. Den bär ingen identitet, bara "någon
 * har loggat in i den här webbläsaren", och får därför INTE läggas i
 * USER_SCOPED_STORAGE_KEYS (vaktat av App.returnTo.test.tsx).
 *
 * Den som loggade ut innan flaggan fanns hamnar en gång på registreringen, där
 * "Har du redan ett konto? Logga in" tar henne vidare med returnTo i behåll.
 */
export const HAR_LOGGAT_IN_KEY = 'jobin_har_loggat_in'

// eslint-disable-next-line react-refresh/only-export-components -- hjälpare testas direkt
export function harLoggatInForut(): boolean {
  try {
    return localStorage.getItem(HAR_LOGGAT_IN_KEY) === '1'
  } catch {
    return false
  }
}

function markeraInloggning(): void {
  try {
    localStorage.setItem(HAR_LOGGAT_IN_KEY, '1')
  } catch {
    // privat läge / blockerad lagring — då blir det registreringen, som länkar vidare
  }
}

/** TR2: sätter flaggan när någon är inloggad. Anropas en gång, i `App`. */
// eslint-disable-next-line react-refresh/only-export-components -- hook testas direkt
export function useMinnsInloggning(): void {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  useEffect(() => {
    if (isAuthenticated) markeraInloggning()
  }, [isAuthenticated])
}

/**
 * TT1: efter Google (eller en bekräftad e-postadress) går hon dit hon var på väg.
 * Först när villkoren är godkända — samtyckessteget ligger i skalet och får
 * aldrig hoppas förbi. Målet hämtas en gång och raderas.
 */
// eslint-disable-next-line react-refresh/only-export-components -- hook testas direkt
export function useGaTillSparatMal(): void {
  const { isAuthenticated, isLoading, profile } = useAuthStore()
  const navigate = useNavigate()
  useEffect(() => {
    if (isLoading || !isAuthenticated || !profile) return
    if (saknadeGrundsamtycken(profile).length > 0) return
    const mal = taSparatMal(profile.id)
    if (mal) navigate(mal, { replace: true })
  }, [isAuthenticated, isLoading, profile, navigate])
}

/**
 * Lazy route wrapper with error boundary
 * Handles chunk loading failures with retry and user-friendly error messages
 */
function LazyRoute({ children }: { children: React.ReactNode }) {
  return (
    <RouteErrorBoundary>
      <Suspense fallback={<RouteLoadingFallback />}>
        {children}
      </Suspense>
    </RouteErrorBoundary>
  )
}

// Private route guard
function PrivateRoute({ 
  children, 
  allowedRoles 
}: { 
  children: React.ReactNode
  allowedRoles?: string[] 
}) {
  const { isAuthenticated, profile, isLoading } = useAuthStore()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--c-solid)]">
        <Loader2 className="animate-spin text-white" size={48} />
      </div>
    )
  }

  // K11: skicka till inloggningen med minne av vart hon skulle, i stället för
  // att tyst dumpa henne på startsidan. Gäller consultant/admin — de publika
  // verktygsrouterna fångas av RootRoute längre ner, inte här.
  if (!isAuthenticated) {
    return <Navigate to={medReturnTo('/login', location.pathname + location.search)} replace />
  }

  // Check both activeRole (current) and roles array for multi-role users
  if (allowedRoles && profile) {
    const hasAccess = allowedRoles.some(role =>
      profile.activeRole === role || profile.roles?.includes(role as typeof profile.activeRole)
    )
    if (!hasAccess) {
      return <Navigate to="/" replace />
    }
  }
  
  return <>{children}</>
}

/**
 * AG6 (2026-09-13): index-routen för inloggade. Deltagare → /oversikt som förut;
 * en kontaktperson i ett företagskonto → /foretag. Medan medlemskapen hämtas
 * visas samma laddare som PrivateRoute — annars blinkar Översikt förbi för
 * företaget ("laddning är inte tomhet", CLAUDE.md). K11:s returnTo rörs inte:
 * den hanteras i PublicRoute/RootRoute före den här komponenten någonsin renderas.
 *
 * IA1 (2026-09-20): konsulent och admin landar i sin arbetsyta, inte i
 * jobbsökarens dashboard. Fram till nu grenade funktionen bara på
 * företagskontot, så den som faktiskt ska arbeta i portalen möttes av
 * Översikt och fick leta upp Konsultportal i sidomenyn vid varje inloggning
 * utan `returnTo`.
 *
 * SUPERADMIN är med flit INTE med i grenen: det är kontot som används för att
 * pröva deltagarvyn i prod (kopplat som testdeltagare), och det ska fortsätta
 * landa på Översikt. Mätt i prod 2026-09-20: 109 USER, 2 CONSULTANT,
 * 1 SUPERADMIN, 0 ADMIN.
 */
function StartRedirect() {
  // arForetagskonto, inte isEmployer: personal som är medlem i ett
  // företagskonto ska landa på Översikt som vanligt och nå företagsvyn via
  // menyn, precis som konsulentvyn.
  const { isLoading, arForetagskonto } = useForetagskonto()
  // Den aktiva rollen, inte `roles[]`: en användare som växlat till deltagarläge
  // ska landa där hon växlat till.
  const aktivRoll = useAuthStore((state) => state.profile?.activeRole)

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--c-solid)]">
        <Loader2 className="animate-spin text-white" size={48} />
      </div>
    )
  }

  if (arForetagskonto) return <Navigate to="/foretag" replace />
  if (aktivRoll === 'CONSULTANT' || aktivRoll === 'ADMIN') {
    return <Navigate to="/consultant" replace />
  }
  return <Navigate to="/oversikt" replace />
}

/**
 * AG6: fokuslägets utgångsknapp hör till deltagarskalet. Företaget har ingen
 * väg in i fokusläget (varken TopBar-knapp eller Lugnare läge), men en
 * inställning som råkar vara på ska inte heller kunna rita knappen.
 */
function FokusUtgang() {
  const { isEmployer } = useForetagskonto()
  if (isEmployer) return null
  return <FocusExitButton />
}

// Public route - only show content for unauthenticated users
function PublicRoute({ children, redirectTo = "/" }: { children: React.ReactNode, redirectTo?: string }) {
  const { isAuthenticated, isLoading } = useAuthStore()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--c-solid)]">
        <Loader2 className="animate-spin text-white" size={48} />
      </div>
    )
  }

  if (isAuthenticated) {
    // Redan inloggad och landar på /login?returnTo=/cv — t.ex. via en gammal
    // flik eller en delad länk. Då ska hon till /cv, inte till startsidan.
    const returnTo = safeReturnTo(new URLSearchParams(location.search).get('returnTo'))
    return <Navigate to={returnTo || redirectTo} replace />
  }

  return <>{children}</>
}

// Root route - shows Landing for guests, Layout with Dashboard for authenticated users
// Exporteras för App.returnTo.test.tsx (TR2).
export function RootRoute() {
  const { isAuthenticated, isLoading } = useAuthStore()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--c-solid)]">
        <Loader2 className="animate-spin text-white" size={48} />
      </div>
    )
  }

  if (!isAuthenticated) {
    /*
     * K11: en gäst som klickade "Bygg ditt CV" på en guidesida fick TIDIGARE
     * B2B-säljsidan renderad här — medan adressfältet fortfarande sa `/#/cv`.
     * Ingen omdirigering, ingen förklaring, ingen väg tillbaka till det hon
     * ville göra. Reproducerat i prod 2026-08-12 på fyra verktygsrouter.
     *
     * Observera att `ProtectedRoute` inte var inblandad: den här komponenten
     * renderar aldrig <Outlet/> för gäster, så vakten längre upp i filen
     * kördes aldrig för verktygsrouterna. Den vaktar bara consultant/admin.
     *
     * Landningssidan är rätt svar för `/` — men bara för `/`.
     */
    if (location.pathname !== '/') {
      // TR2: ny besökare → registreringen, återkommande → inloggningen.
      const mal = harLoggatInForut() ? '/login' : '/register'
      return <Navigate to={medReturnTo(mal, location.pathname + location.search)} replace />
    }

    return (
      <Suspense fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--c-solid)]">
          <Loader2 className="animate-spin text-white" size={48} />
        </div>
      }>
        <Landing />
      </Suspense>
    )
  }

  // Authenticated users see the dashboard inside the layout.
  // AG6: providern är enda stället skalet anropar useForetagskonto — se
  // kommentaren vid ForetagskontoProvider i Layout.tsx.
  return (
    <ForetagskontoProvider>
      <Layout />
    </ForetagskontoProvider>
  )
}

function App() {
  /**
   * `useAuthInit` initierar auth OCH synkar inställningar, energinivå och
   * senaste inloggning från molnet när användaren är inloggad. Fram till
   * 2026-09-10 anropade App bara `initialize()` själv, och hooken hade ingen
   * konsument — så `settingsStore.syncWithServer` kördes aldrig i drift:
   * varje inställning sparades till `user_preferences` men lästes aldrig
   * tillbaka, och på en ny enhet var allt default igen. Upptäckt när
   * grafikstilen (sparad som 'action', verifierat i databasen) kom tillbaka
   * som 'mjuk' vid ny inloggning. Samma väg bär `updateLastLogin`, så
   * `last_login_at` skrevs aldrig heller.
   */
  const { isLoading } = useAuthInit()

  useMinnsInloggning()
  // TT3: kopian av gästsvar (e-postvägen) får inte ligga kvar längre än ett dygn.
  useEffect(rensaGammalGastKopia, [])
  useEffect(rensaGammalGastCvKopia, [])
  useGaTillSparatMal()
  const profilForSamtycke = useAuthStore((state) => state.profile)

  // Show loading screen while auth initializes
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--c-solid)]">
        <div className="text-center">
          <Loader2 className="animate-spin text-white mx-auto mb-4" size={48} />
          <p className="text-white/80">Laddar...</p>
        </div>
      </div>
    )
  }

  const saknarGrundsamtycke = saknadeGrundsamtycken(profilForSamtycke).length > 0

  // Full routing restored
  return (
    <>
      <RouteAnnouncer />
      <ScrollTillToppen />
      {/* FN15: Tyck till — en dialog för hela portalen, öppnas via useTyckTillStore. */}
      <TyckTillDialog />
      {/* KS3: efterhandsfrågan om konsulentkopplingen. Ligger utanför <Routes> för
          att de 13 deltagare som kopplades utan samtycke ska mötas av den oavsett
          vilken sida de landar på — den renderar null för alla andra. */}
      {/* DP1 (2026-09-24): SamtyckeSteg (villkor/integritet) går först. Utan den här
          grinden staplades två modaler med var sin aktiv fokusfälla. */}
      {!saknarGrundsamtycke && <KonsulentSamtyckeFraga />}
      <Routes>
        {/* Publik för gäster. Inloggad med väntande gästsvar sparar dem här — därför inte PublicRoute. */}
        <Route path="/prova-yrkestest" element={<LazyRoute><GastYrkestest /></LazyRoute>} />
        <Route path="/prova-cv" element={<LazyRoute><GastCv /></LazyRoute>} />

        {/* Auth routes - redirect if already logged in */}
        <Route path="/login" element={
          <PublicRoute redirectTo="/">
            <LazyRoute><Login /></LazyRoute>
          </PublicRoute>
        } />
        <Route path="/register" element={
          <PublicRoute redirectTo="/">
            <LazyRoute><Register /></LazyRoute>
          </PublicRoute>
        } />
        <Route path="/glomt-losenord" element={
          <PublicRoute redirectTo="/">
            <LazyRoute><GlomtLosenord /></LazyRoute>
          </PublicRoute>
        } />
        {/* KC6: inloggning med engångskod via e-post. */}
        <Route path="/logga-in-med-kod" element={
          <PublicRoute redirectTo="/">
            <LazyRoute><LoggaInMedKod /></LazyRoute>
          </PublicRoute>
        } />
        {/* Inte PublicRoute: länken loggar in (verifyOtp) och sidan ska stå kvar tills lösenordet är valt. */}
        <Route path="/nytt-losenord" element={<LazyRoute><NyttLosenord /></LazyRoute>} />
        <Route path="/invite/:code" element={
          <LazyRoute>
            <InviteHandler />
          </LazyRoute>
        } />

        {/* Legal pages - always accessible */}
        <Route path="/privacy" element={<LazyRoute><Privacy /></LazyRoute>} />
        <Route path="/terms" element={<LazyRoute><Terms /></LazyRoute>} />
        <Route path="/ai-policy" element={<LazyRoute><AiPolicy /></LazyRoute>} />
        {/* Superadmin "Visa som" (2026-09-27): engångsinloggning som demo-/testkonto. */}
        <Route path="/visa-som" element={<LazyRoute><VisaSom /></LazyRoute>} />
        <Route path="/tillganglighet" element={<LazyRoute><Accessibility /></LazyRoute>} />
        <Route path="/accessibility" element={<LazyRoute><Accessibility /></LazyRoute>} />
        <Route path="/driftstatus" element={<LazyRoute><Driftstatus /></LazyRoute>} />
        <Route path="/template-snapshot/:templateId" element={<LazyRoute><TemplateSnapshot /></LazyRoute>} />
        <Route path="/print/cv" element={<LazyRoute><PrintCV /></LazyRoute>} />

        {/* Public profile sharing */}
        <Route path="/profile/shared/:shareCode" element={<LazyRoute><SharedProfile /></LazyRoute>} />

        {/* Root route - shows Landing or Layout based on auth */}
        <Route path="/" element={<RootRoute />}>
          {/* Nested routes for authenticated users */}
          {/* Hub-nav är permanent sedan 2026-07-10 (C3) — index går till Översikt,
              utom för företagskontot som går till /foretag (AG6, StartRedirect). */}
          <Route index element={<StartRedirect />} />
          <Route path="cv/*" element={<LazyRoute><RouteErrorBoundary><CVPage /></RouteErrorBoundary></LazyRoute>} />
          <Route path="cover-letter/*" element={<LazyRoute><RouteErrorBoundary><CoverLetterPage /></RouteErrorBoundary></LazyRoute>} />
          <Route path="interest-guide/*" element={<LazyRoute><RouteErrorBoundary><InterestGuide /></RouteErrorBoundary></LazyRoute>} />
          <Route path="knowledge-base/*" element={<LazyRoute><RouteErrorBoundary><KnowledgeBase /></RouteErrorBoundary></LazyRoute>} />
          <Route path="knowledge-base/article/:id" element={<LazyRoute><RouteErrorBoundary><Article /></RouteErrorBoundary></LazyRoute>} />
          <Route path="profile" element={<LazyRoute><RouteErrorBoundary><Profile /></RouteErrorBoundary></LazyRoute>} />
          <Route path="my-consultant" element={<LazyRoute><RouteErrorBoundary><MyConsultant /></RouteErrorBoundary></LazyRoute>} />
          <Route path="job-search/*" element={<LazyRoute><RouteErrorBoundary><JobSearch /></RouteErrorBoundary></LazyRoute>} />
          <Route path="applications/*" element={<LazyRoute><RouteErrorBoundary><Applications /></RouteErrorBoundary></LazyRoute>} />
          <Route path="career/*" element={<LazyRoute><RouteErrorBoundary><Career /></RouteErrorBoundary></LazyRoute>} />
          <Route path="diary" element={<LazyRoute><RouteErrorBoundary><Diary /></RouteErrorBoundary></LazyRoute>} />
          <Route path="wellness/*" element={<LazyRoute><RouteErrorBoundary><Wellness /></RouteErrorBoundary></LazyRoute>} />
          <Route path="settings" element={<LazyRoute><RouteErrorBoundary><Settings /></RouteErrorBoundary></LazyRoute>} />
          <Route path="resources" element={<LazyRoute><RouteErrorBoundary><Resources /></RouteErrorBoundary></LazyRoute>} />
          <Route path="help" element={<LazyRoute><RouteErrorBoundary><Help /></RouteErrorBoundary></LazyRoute>} />
          <Route path="salary/*" element={<LazyRoute><RouteErrorBoundary><Salary /></RouteErrorBoundary></LazyRoute>} />
          <Route path="education/*" element={<LazyRoute><RouteErrorBoundary><Education /></RouteErrorBoundary></LazyRoute>} />
          <Route path="calendar" element={<LazyRoute><RouteErrorBoundary><Calendar /></RouteErrorBoundary></LazyRoute>} />
          <Route path="min-vecka" element={<LazyRoute><RouteErrorBoundary><MinVecka /></RouteErrorBoundary></LazyRoute>} />
          <Route path="spontanansökan/*" element={<LazyRoute><RouteErrorBoundary><Spontaneous /></RouteErrorBoundary></LazyRoute>} />
          <Route path="nätverk" element={<LazyRoute><RouteErrorBoundary><Network /></RouteErrorBoundary></LazyRoute>} />
          <Route path="personal-brand/*" element={<LazyRoute><RouteErrorBoundary><PersonalBrand /></RouteErrorBoundary></LazyRoute>} />
          <Route path="linkedin-optimizer" element={<LazyRoute><RouteErrorBoundary><LinkedInOptimizer /></RouteErrorBoundary></LazyRoute>} />
          <Route path="skills-gap-analysis" element={<LazyRoute><RouteErrorBoundary><SkillsGapAnalysis /></RouteErrorBoundary></LazyRoute>} />
          <Route path="interview-simulator" element={<LazyRoute><RouteErrorBoundary><InterviewSimulator /></RouteErrorBoundary></LazyRoute>} />
          <Route path="ai-team" element={<LazyRoute><RouteErrorBoundary><AITeam /></RouteErrorBoundary></LazyRoute>} />
          <Route path="exercises" element={<LazyRoute><RouteErrorBoundary><Exercises /></RouteErrorBoundary></LazyRoute>} />
          <Route path="international/*" element={<LazyRoute><RouteErrorBoundary><International /></RouteErrorBoundary></LazyRoute>} />
          <Route path="externa-resurser" element={<LazyRoute><RouteErrorBoundary><ExternalResources /></RouteErrorBoundary></LazyRoute>} />
          {/* Hub routes (Phase 1 — navigation shell) */}
          <Route path="oversikt" element={<LazyRoute><RouteErrorBoundary><HubOverview /></RouteErrorBoundary></LazyRoute>} />
          <Route path="oversikt/historik" element={<LazyRoute><RouteErrorBoundary><HubOverviewHistory /></RouteErrorBoundary></LazyRoute>} />
          <Route path="jobb" element={<LazyRoute><RouteErrorBoundary><JobsokHub /></RouteErrorBoundary></LazyRoute>} />
          <Route path="karriar" element={<LazyRoute><RouteErrorBoundary><KarriarHub /></RouteErrorBoundary></LazyRoute>} />
          <Route path="resurser" element={<LazyRoute><RouteErrorBoundary><ResurserHub /></RouteErrorBoundary></LazyRoute>} />
          <Route path="min-vardag" element={<LazyRoute><RouteErrorBoundary><MinVardagHub /></RouteErrorBoundary></LazyRoute>} />

          <Route path="consultant/*" element={
            <PrivateRoute allowedRoles={['CONSULTANT', 'ADMIN', 'SUPERADMIN']}>
              <LazyRoute><RouteErrorBoundary><Consultant /></RouteErrorBoundary></LazyRoute>
            </PrivateRoute>
          } />
          {/* AG6: ingen PrivateRoute med roller — kontaktpersonen är USER. Sidan
              själv visar "inte kopplad" när useForetagskonto säger nej. */}
          <Route path="foretag/*" element={<LazyRoute><RouteErrorBoundary><Foretag /></RouteErrorBoundary></LazyRoute>} />
          <Route path="admin" element={
            <PrivateRoute allowedRoles={['ADMIN', 'SUPERADMIN']}>
              <LazyRoute><RouteErrorBoundary><SuperAdminPanel /></RouteErrorBoundary></LazyRoute>
            </PrivateRoute>
          } />
        </Route>

        {/* Legacy redirects */}
        <Route path="/dashboard" element={<Navigate to="/" replace />} />
        <Route path="/dashboard/*" element={<Navigate to="/" replace />} />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <EnergySaveMode />
      <FocusModeProvider />
      <FokusUtgang />
      <CookieConsent />
    </>
  )
}

export default App
