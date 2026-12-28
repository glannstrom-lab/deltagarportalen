import { create } from 'zustand'
import { persist, devtools } from 'zustand/middleware'
import { supabase } from '@/lib/supabase'
import {
  clearUserScopedStorage,
  rensaVidAgarbyte,
  rensaFlikenVidSessionsslut,
  avslutaDemolage,
  sattDataAgareOmSaknas,
} from '@/utils/safeStorage'
import type { User, Session, AuthChangeEvent } from '@supabase/supabase-js'
import { rensaAllCache, avbrytAllaFragor } from '@/lib/queryClient'
import { rensaVidUtloggning } from '@/lib/rensaVidUtloggning'
import { careerOfflineCache } from '@/services/offlineStorage'
import { sparaOAuthMal, sparaBekraftelseMal, rensaOAuthMal, rensaSparadeMal } from '@/lib/returnTo'

// E9: lazy-import Sentry istället för statisk — håller @sentry/react SDK
// (~80KB) ute ur entry-bundlen tills cookie-consent finns.
async function setSentryUser(user: { id: string; email?: string; role?: string } | null) {
  try {
    const { setUser } = await import('@/lib/sentry')
    setUser(user)
  } catch {
    // Sentry-modulen kan inte laddas — tyst skip (telemetri är best-effort)
  }
}

// NOTE: Cross-store syncing (settings, energy, preferences) is now handled
// in useAuthInit hook to avoid circular dependencies between stores

export type UserRole = 'USER' | 'CONSULTANT' | 'ADMIN' | 'SUPERADMIN' | 'ARBETSTERAPEUT'

export interface Profile {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
  role: UserRole  // Huvudroll (bakåtkompatibel)
  roles: UserRole[]  // Alla roller användaren har
  /**
   * Den riktiga kolumnen i `profiles`. Läses in och skrivs som snake_case,
   * precis som alla andra kolumner här.
   */
  active_role?: UserRole | null
  /**
   * HÄRLETT fält, finns inte i databasen. Sätts vid inläsning ur
   * `active_role` och används av hela UI:t. Skicka det ALDRIG till
   * `.update()` — PostgREST svarar 400 PGRST204 (bevisat mot prod
   * 2026-09-15). `updateProfile` rensar bort det åt anroparen.
   */
  activeRole: UserRole
  phone: string | null
  avatar_url: string | null
  consultant_id: string | null
  created_at: string
  updated_at: string
  // Extended profile data
  bio: string | null
  location: string | null
  employment_status: string | null
  /**
   * Önskade yrken — strukturerad lista (DesiredOccupation[]).
   * Hanteras i sin helhet via useProfileStore.preferences.desired_jobs;
   * fältet exponeras här för läsning från andra context (t.ex. AI-team).
   */
  desired_jobs: Array<{
    conceptId?: string
    ssyk?: string
    label: string
    priority: number
  }> | null
  career_goals: {
    shortTerm?: string
    longTerm?: string
    skills?: string[]
  } | null
  work_preferences: {
    remote?: boolean
    hybrid?: boolean
    onsite?: boolean
    partTime?: boolean
    fullTime?: boolean
    flexible?: boolean
  } | null
  availability: {
    startDate?: string
    noticePeriod?: string
    hoursPerWeek?: number
  } | null
  mobility: {
    canRelocate?: boolean
    maxCommute?: number
    driversLicense?: boolean
    ownCar?: boolean
  } | null
  salary: {
    minimum?: number
    desired?: number
    currency?: string
  } | null
  support_goals: {
    goals?: string[]
    challenges?: string[]
    strengths?: string[]
  } | null
  interests: string[] | null
  // Global welcome-flow status (separat från onboarding_progress / onboarded_hubs
  // som spårar checklistan respektive hub-besök)
  onboarding_completed: boolean
  // GDPR Consent timestamps
  terms_accepted_at: string | null
  privacy_accepted_at: string | null
  ai_consent_at: string | null
  marketing_consent_at: string | null
  // GDPR Art 21 — Rätt att invända mot profilering / AI utan att återkalla consent
  ai_enabled?: boolean
  // GDPR Art. 9 - Sensitive data consent
  health_consent_at: string | null
  wellness_consent_at: string | null
  // Arbetsmarknadsprojekt (Steg till arbete / Rusta och Matcha). NULL = inget valt.
  // Slug-värden definieras i client/src/lib/programs.ts.
  program: string | null
}

interface AuthState {
  // State
  user: User | null
  profile: Profile | null
  session: Session | null
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null
  isSigningOut: boolean
  
  // Actions
  initialize: () => Promise<void>
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  /** TT1: `returnTo` sparas före resan till Google och hämtas i App efteråt. */
  signInWithGoogle: (returnTo?: string | null) => Promise<{ error: string | null }>
  signUp: (data: {
    email: string
    password: string
    firstName: string
    lastName: string
    role?: UserRole
    /** TT1: sparas bara när kontot måste bekräftas via mejl. */
    returnTo?: string | null
    consent?: {
      terms: boolean
      privacy: boolean
      aiProcessing?: boolean
    }
  }) => Promise<{
    error: string | null
    /**
     * ON4: kontot är skapat men Supabase kräver e-postbekräftelse innan det
     * går att logga in. INTE ett fel — sidan ska visa nästa steg, inte en
     * röd ruta. Saknas (undefined) när sessionen kom direkt.
     */
    needsConfirmation?: boolean
  }>
  signOut: () => Promise<void>
  updateProfile: (updates: Partial<Profile>) => Promise<{ error: string | null }>
  setActiveRole: (role: UserRole) => void
  clearError: () => void
  setSigningOut: (value: boolean) => void
}

export const useAuthStore = create<AuthState>()(
  devtools(
    persist(
      (set, get) => ({
      // Initial state
      user: null,
      profile: null,
      session: null,
      isAuthenticated: false,
      isLoading: true,
      error: null,
      isSigningOut: false,

      // Initialize auth state from Supabase session
      initialize: async () => {
        if (get().isSigningOut) {
          return
        }

        try {
          set({ isLoading: true, error: null })
          
          const { data: { session }, error: sessionError } = await supabase.auth.getSession()
          
          if (sessionError) {
            throw sessionError
          }

          if (session) {
            // E7 (2026-05-15): parallellisera getUser + select profile.
            // getSession() läser localStorage så är snabb. getUser() är ett
            // nätverkscall (verifierar token mot Supabase) och profile-select
            // är ett till — vi kan göra dem samtidigt eftersom select bara
            // behöver session.user.id (finns redan från getSession).
            // Sparar ~150-300ms TTI.
            const userId = session.user?.id
            const [userResult, profileResult] = await Promise.all([
              supabase.auth.getUser(),
              userId
                ? supabase.from('profiles').select('*').eq('id', userId).single()
                : Promise.resolve({ data: null, error: null }),
            ])

            const { data: { user }, error: userError } = userResult
            if (userError) {
              throw userError
            }

            const { data: profile, error: profileError } = profileResult

            if (profileError && profileError.code !== 'PGRST116') {
              console.warn('Could not fetch profile:', profileError)
            }

            // Se till att nya fält finns (bakåtkompatibilitet)
            const enrichedProfile = profile ? {
              ...profile,
              roles: profile.roles || [profile.role || 'USER'],
              activeRole: profile.active_role || profile.role || 'USER',
            } : null

            set({
              user: user || null,
              profile: enrichedProfile,
              session: session,
              isAuthenticated: !!user,
              isLoading: false,
            })

            // NOTE: Settings/energy sync is now handled in useAuthInit hook
            // to avoid circular store dependencies
          } else {
            set({
              user: null,
              profile: null,
              session: null,
              isAuthenticated: false,
              isLoading: false,
            })
          }
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Kunde inte initiera autentisering'
          console.error('Auth initialization error:', error)
          set({
            user: null,
            profile: null,
            session: null,
            isAuthenticated: false,
            isLoading: false,
            error: message,
          })
        }
      },

      // Sign in with email and password
      signIn: async (email: string, password: string) => {
        try {
          set({ isLoading: true, error: null, isSigningOut: false })
          rensaOAuthMal()
          avslutaDemolage()
          
          const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password,
          })

          if (error) {
            let message = error.message
            if (error.message === 'Invalid login credentials') {
              message = 'Fel e-post eller lösenord'
            } else if (error.message.includes('Email not confirmed')) {
              message = 'E-postadressen är inte bekräftad'
            } else if (error.message.includes('User not found')) {
              message = 'Användaren finns inte'
            }
            throw new Error(message)
          }

          // maybeSingle() + explicit felkontroll — samma mönster som
          // initializeAuth ovan (rad 199/208-212). `.single()` här läste
          // aldrig ut `error`: en momentant saknad profilrad (dokumenterad
          // race, se unifiedProfileApi.ts) eller ett annat transient fel gav
          // `profile: null` för en användare appen just sagt "du är
          // inloggad" till — utan felmeddelande, utan loggning.
          const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', data.user.id)
            .maybeSingle()

          if (profileError && profileError.code !== 'PGRST116') {
            console.warn('Could not fetch profile after sign in:', profileError)
          }

          // Se till att nya fält finns
          const enrichedProfile = profile ? {
            ...profile,
            roles: profile.roles || [profile.role || 'USER'],
            activeRole: profile.active_role || profile.role || 'USER',
          } : null

          set({
            user: data.user,
            profile: enrichedProfile,
            session: data.session,
            isAuthenticated: true,
            isLoading: false,
          })

          // Set Sentry user context for error tracking
          setSentryUser({
            id: data.user.id,
            email: data.user.email,
            role: enrichedProfile?.role,
          })

          // NOTE: Settings/energy sync and last login update are handled
          // by useAuthInit hook to avoid circular store dependencies

          return { error: null }
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Inloggning misslyckades'
          set({
            isLoading: false,
            error: message,
          })
          return { error: message }
        }
      },

      // Sign in with Google OAuth
      signInWithGoogle: async (returnTo) => {
        try {
          set({ isLoading: true, error: null, isSigningOut: false })
          // Utan mål rensas ett gammalt, så att det inte följer med.
          sparaOAuthMal(returnTo)
          avslutaDemolage()

          const { error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
              redirectTo: `${window.location.origin}/`,
              queryParams: {
                access_type: 'offline',
                prompt: 'consent',
              },
            },
          })

          if (error) {
            throw error
          }

          // OAuth redirects, so we won't reach here normally
          return { error: null }
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Google-inloggning misslyckades'
          set({
            isLoading: false,
            error: message,
          })
          return { error: message }
        }
      },

      // Sign up new user
      signUp: async (userData) => {
        try {
          set({ isLoading: true, error: null })
          rensaOAuthMal()
          avslutaDemolage()

          const role = userData.role || 'USER'
          const consent = userData.consent || { terms: false, privacy: false, aiProcessing: false }

          const { data, error } = await supabase.auth.signUp({
            email: userData.email,
            password: userData.password,
            options: {
              data: {
                first_name: userData.firstName,
                last_name: userData.lastName,
                role: role,
                // GDPR consent flags - stored in user metadata
                terms_accepted: consent.terms,
                privacy_accepted: consent.privacy,
                ai_consent: consent.aiProcessing || false,
              },
            },
          })

          if (error) {
            throw error
          }

          if (!data.session) {
            // ON4: bekräftelse via e-post är på i Supabase. Det här stod
            // tidigare som `error: 'Konto skapat! …'` och renderades som ett
            // rött fel i Register.tsx — ett lyckat resultat i felets kläder.
            sparaBekraftelseMal(userData.returnTo, data.user?.id)
            set({ isLoading: false })
            return { error: null, needsConfirmation: true }
          }

          // maybeSingle() + explicit felkontroll, samma rättning som signIn
          // ovan. Detta är dessutom fönstret direkt efter `handle_new_user`-
          // triggern på auth.users — den mest sannolika platsen för en
          // race mellan triggerns commit och den här uppföljande SELECT:en.
          // `data.user?.id` kan i teorin vara undefined; skydda mot att
          // skicka ett odefinierat filter till Postgrest.
          const userId = data.user?.id
          const { data: profile, error: profileError } = userId
            ? await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
            : { data: null, error: null }

          if (profileError && profileError.code !== 'PGRST116') {
            console.warn('Could not fetch profile after sign up:', profileError)
          }

          // Se till att nya fält finns
          const enrichedProfile = profile ? {
            ...profile,
            roles: profile.roles || [profile.role || 'USER'],
            activeRole: profile.active_role || profile.role || 'USER',
          } : null

          set({
            user: data.user,
            profile: enrichedProfile,
            session: data.session,
            isAuthenticated: true,
            isLoading: false,
          })

          return { error: null }
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Registrering misslyckades'
          set({
            isLoading: false,
            error: message,
          })
          return { error: message }
        }
      },

      // Sign out
      signOut: async () => {
        // Ögonblicksbild av inloggningen, för att kunna återställa den om
        // Supabase-anropet misslyckas (sessionen finns då kvar på servern).
        const { user, profile, session, isAuthenticated } = get()
        let utloggad = false

        try {
          set({ isSigningOut: true })

          // A31: rensa deltagarens CV/personliga brev/verktygsinnehåll ur
          // localStorage FÖRST — oavsett om Supabase-anropet nedan lyckas.
          // Målgruppen sitter ofta på delade datorer; innehållet ska inte
          // överleva utloggningen bara för att API-anropet failar.
          clearUserScopedStorage()
          rensaSparadeMal()

          /*
            ORDNINGEN NEDAN ÄR POÄNGEN (2026-09-24). Tidigare tömdes
            React Query-cachen medan sidan fortfarande var monterad och
            `user` fanns kvar i den här storen. Varje omrendering efter
            tömningen byggde om frågorna och hämtade på nytt — och när
            `supabase.auth.signOut()` sedan tagit bort sessionen gick de
            hämtningarna som anon: ~20 frågor per utloggning i prod-loggarna,
            varav 5 med 401. Hubbhookarna (useOversiktHubSummary m.fl.) har
            `enabled: !!userId`, så det som stoppar dem är att `user` är null
            INNAN cachen töms och sessionen försvinner:

              1. avbryt det som är i luften
              2. nollställ inloggningen här → frågorna slås av, skyddade
                 rutter lämnar sidan
              3. logga ut hos Supabase
              4. töm cachen (inga monterade frågor kan längre hämta om)
          */
          await avbrytAllaFragor()

          set({
            user: null,
            profile: null,
            session: null,
            isAuthenticated: false,
          })

          // ...och samma sak för de andra Zustand-storesens EGNA in-memory
          // state (aiTeamStore.messages, profileStore.preferences m.fl.) —
          // de ligger kvar tills fliken laddas om. Se
          // `lib/rensaVidUtloggning.ts`. Efter steg 2, så att omrenderingen
          // det utlöser inte har någon inloggad användare att hämta åt.
          rensaVidUtloggning()

          // ...och IndexedDB. Offline-lagret höll karriärplan, milstolpar,
          // nätverkskontakter och kompetensanalysens CV-text i sju dygn —
          // ingenting rörde det vid utloggning.
          await careerOfflineCache.rensaAllt()

          const { error } = await supabase.auth.signOut()

          if (error) {
            throw error
          }
          utloggad = true

          // Clear Sentry user context
          setSentryUser(null)
        } catch (error: unknown) {
          console.error('Sign out error:', error)
        } finally {
          // React Query-cachen töms ALLTID, även när Supabase-anropet
          // failar: A31 rensade localStorage men lämnade cachen orörd, och
          // utloggningen navigerar bara (`navigate('/login')`) — ingen
          // omladdning tömmer den åt oss. Cachenycklar utan användar-id
          // matchar nästa inloggade person i samma flik.
          await rensaAllCache()

          if (utloggad) {
            set({ isLoading: false, isSigningOut: false })
          } else {
            // Sessionen finns kvar hos Supabase — visa inte utloggat läge
            // för en inloggning som fortfarande gäller.
            set({ user, profile, session, isAuthenticated, isSigningOut: false })
          }
        }
      },

      // Update profile
      updateProfile: async (updates: Partial<Profile>) => {
        try {
          const { user } = get()
          if (!user) {
            return { error: 'Inte inloggad' }
          }

          // `activeRole` är härlett och finns inte som kolumn — skickas det
          // med svarar PostgREST 400 och HELA uppdateringen faller, inte bara
          // det fältet. Mappas till den riktiga kolumnen i stället för att
          // tyst kastas bort.
          const { activeRole, ...kolumner } = updates
          const nyttVarde = activeRole ? { ...kolumner, active_role: activeRole } : kolumner

          const { error } = await supabase
            .from('profiles')
            .update(nyttVarde)
            .eq('id', user.id)

          if (error) {
            throw error
          }

          // Update local state
          set({
            profile: get().profile ? { ...get().profile!, ...updates } : null,
          })

          return { error: null }
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Kunde inte uppdatera profil'
          return { error: message }
        }
      },

      // Set active role
      setActiveRole: (role: UserRole) => {
        const { profile } = get()
        if (!profile) return

        // Verify user has this role
        const userRoles = profile.roles || [profile.role]
        if (!userRoles.includes(role)) {
          console.error('User does not have role:', role)
          return
        }

        // Update local state immediately for responsive UI
        set({
          profile: { ...profile, activeRole: role },
        })

        // Persist to database
        //
        // `.then(onFulfilled, onRejected)` i stället för `.then().catch()`:
        // PostgREST-byggaren implementerar bara `PromiseLike`, inte hela
        // `Promise` — `.catch()` finns inte på den (TS2339). Tvåparameters-
        // formen av `.then()` är del av `PromiseLike` och fångar avvisningen
        // utan att gå via ett riktigt Promise-objekt.
        supabase
          .from('profiles')
          .update({ active_role: role })
          .eq('id', profile.id)
          .then(
            ({ error }) => {
              if (error) {
                console.error('Kunde inte spara aktiv roll:', error)
              }
            },
            (err: unknown) => {
              console.error('Kunde inte spara aktiv roll:', err)
            }
          )
      },

      // Clear error
      clearError: () => {
        set({ error: null })
      },

      // Set signing out flag
      setSigningOut: (value: boolean) => {
        set({ isSigningOut: value })
      },
      }),
      {
        name: 'auth-storage',
        // SECURITY: Only persist non-sensitive state
        // Session tokens are managed by Supabase's own secure storage
        partialize: (state) => ({
          profile: state.profile,
          isAuthenticated: state.isAuthenticated,
        }),
      }
    ),
    { name: 'AuthStore', enabled: process.env.NODE_ENV === 'development' }
  )
)

/**
 * KA2 — centralt cacheskydd vid utloggning och kontobyte.
 *
 * `signOut()` ovan tömmer React Query-cachen, men det är bara en av vägarna
 * ut: en utgången session, ett `signOut` från en annan flik (Supabase
 * synkar via storage-event) eller ett kontobyte i samma flik går aldrig
 * genom knappen. 40 av 40 cachenycklar saknar användar-id (mätt 2026-09-07),
 * så allt som ligger kvar matchar nästa inloggade person. Sedan uppdraget
 * 2026-09-22 gäller samma sak för Zustand-storesens in-memory state —
 * `rensaVidUtloggning()` körs här av precis samma skäl som `rensaAllCache()`.
 *
 * Därför lyssnar store-modulen själv på `onAuthStateChange` — på modulnivå,
 * inte i en hook, för `useAuth` i `hooks/useSupabase.ts` monteras bara på
 * hubbsidorna och `useAuthInit` nås inte från `main.tsx` alls. `authStore`
 * importeras av `App.tsx` och är därmed laddad i alla lägen.
 *
 * Policyn: töm vid `SIGNED_OUT`, och töm när `session.user.id` byter till ett
 * annat id än det senast kända. Tokenförnyelse och `USER_UPDATED` för samma
 * id rör inte cachen.
 *
 * SX6: det senast kända id:t sparas också lokalt (utils/safeStorage.ts,
 * `rensaVidAgarbyte`), så att ett annat konto upptäcks även efter omladdning.
 * Då rensas dessutom den förras utkast i localStorage och sessionStorage. Att per-nyckel-userId fortfarande saknas är ett eget
 * arbete (35 filer) — det här är golvet under det.
 *
 * Fabrik i stället för en fri funktion så tester kan få en färsk hanterare
 * utan att dela "senast kända id" med varandra.
 */
export function skapaAuthByteHanterare() {
  let senastKandaAnvandarId: string | null = null

  return async function hanteraAuthByte(event: AuthChangeEvent, session: Session | null): Promise<void> {
    const nyttId = session?.user?.id ?? null

    if (event === 'SIGNED_OUT') {
      senastKandaAnvandarId = null
      rensaFlikenVidSessionsslut()
      await rensaAllCache()
      rensaVidUtloggning()
      await careerOfflineCache.rensaAllt()
      return
    }

    // Före första await: den som loggade in ska inte hinna läsa den förras data.
    const kontobyte = nyttId !== null && rensaVidAgarbyte(nyttId, senastKandaAnvandarId)
    if (nyttId !== null) {
      senastKandaAnvandarId = nyttId
    }
    if (kontobyte) {
      await rensaAllCache()
      rensaVidUtloggning()
      // IndexedDB (careerOfflineCache — karriärplan, milstolpar, nätverks-
      // kontakter, kompetensanalysens CV-text) rensades tidigare BARA i den
      // explicita `signOut()`. Ett kontobyte utan tryck på "logga ut" —
      // utgången session, `onAuthStateChange` med nytt user.id — gick
      // förbi det helt, samma väg förbi knappen som KA2 beskriver för
      // React Query-cachen.
      await careerOfflineCache.rensaAllt()
    }
  }
}

// SX6: första besöket efter deploy saknar markering. Den sparade profilen
// säger vem som var inloggad, och måste läsas innan initialize() nollar den.
const sparadAgare = useAuthStore.getState().profile?.id
if (sparadAgare) sattDataAgareOmSaknas(sparadAgare)

/** Den levande hanteraren — registrerad en gång när modulen laddas. */
export const hanteraAuthByte = skapaAuthByteHanterare()

/**
 * Registrerar lyssnaren. Returnerar `false` om klienten saknar
 * `auth.onAuthStateChange` — det händer aldrig i drift, men tre testfiler
 * mockar `@/lib/supabase` med ett `auth`-objekt utan metoden och importerar
 * den här storen; ett modulnivå-anrop utan vakt fällde dem vid import.
 * Vakten är alltså till för mockar, inte för produktion, och den är tyst
 * bara i test — i drift loggas det, för då är något på riktigt fel.
 */
export function registreraAuthLyssnare(): boolean {
  if (typeof supabase.auth?.onAuthStateChange !== 'function') {
    if (import.meta.env.MODE !== 'test') {
      console.error('authStore: supabase.auth.onAuthStateChange saknas — cachen töms inte vid utloggning via andra vägar än knappen')
    }
    return false
  }
  supabase.auth.onAuthStateChange(hanteraAuthByte)
  return true
}

registreraAuthLyssnare()

// useActiveRole, useUserRoles, useHasRole, useIsSuperAdmin, useIsAdmin,
// useIsConsultant och useIsArbetsterapeut RADERADE 2026-09-22 — noll
// anropare. Rollstyrningen i UI:t läser `profile.role`/`roles` direkt
// (`PrivateRoute allowedRoles` i App.tsx m.fl.); den verkliga grinden är RLS.
