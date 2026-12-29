import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Check,
  ArrowRight,
  FileText,
  Lightbulb,
  Briefcase,
  Mic,
  Heart,
  Menu,
  ChevronDown,
  ChevronRight,
  Mail,
  Search,
  X,
  LayoutDashboard,
  Compass,
  BookOpen,
  Shield,
  Lock,
  Zap,
} from '@/components/ui/icons'
import { useState, useEffect } from 'react'
import { OptimizedImage } from '@/components/ui/OptimizedImage'
import { SkipLinks } from '@/components/SkipLinks'

// FAQ Item Component
function FAQItem({ question, answer, isOpen, onClick }: {
  question: string
  answer: string
  isOpen: boolean
  onClick: () => void
}) {
  return (
    <div className={`border-b border-stone-100 dark:border-stone-700 transition-colors ${isOpen ? 'bg-white dark:bg-stone-800' : ''}`}>
      <button
        onClick={onClick}
        className="w-full px-5 sm:px-6 py-5 sm:py-6 text-left flex justify-between items-start sm:items-center group"
        aria-expanded={isOpen}
      >
        <span className="font-semibold text-stone-800 dark:text-stone-100 pr-4 text-base sm:text-lg leading-snug">{question}</span>
        <ChevronDown className={`w-5 h-5 sm:w-6 sm:h-6 text-stone-400 dark:text-stone-500 transition-transform duration-300 flex-shrink-0 mt-0.5 sm:mt-0 ${isOpen ? 'rotate-180 text-[var(--c-text)] dark:text-[var(--c-solid)]' : ''}`} />
      </button>
      <div
        className={`overflow-hidden transition-all duration-300 ${isOpen ? 'max-h-96 pb-6' : 'max-h-0'}`}
      >
        <p className="text-stone-600 dark:text-stone-300 leading-relaxed text-base sm:text-base px-5 sm:px-6">{answer}</p>
      </div>
    </div>
  )
}

// Trust-chip för säkerhet/regelefterlevnad-baren
function TrustChip({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ElementType
  title: string
  description: string
}) {
  return (
    <div className="flex items-start gap-3 p-4 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
      <div className="w-10 h-10 rounded-lg bg-stone-100 dark:bg-stone-700 flex items-center justify-center flex-shrink-0">
        <Icon className="w-5 h-5 text-stone-600 dark:text-stone-300" />
      </div>
      <div className="min-w-0">
        <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100 mb-0.5">
          {title}
        </h4>
        <p className="text-xs text-stone-600 dark:text-stone-400 leading-snug">
          {description}
        </p>
      </div>
    </div>
  )
}

// Hub Card för Landing — visar en av portalens 5 hubbar med dess unika färg.
// DESIGN.md §4 tillåter Landing att visa flera hub-färger samtidigt
// (samma undantag som Översikt-sidan i den inloggade vyn).
function HubLandingCard({
  icon: Icon,
  accentVar,
  title,
  description,
}: {
  icon: React.ElementType
  accentVar: 'action' | 'activity' | 'coaching' | 'info' | 'wellbeing'
  title: string
  description: string
}) {
  return (
    <div
      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-700 p-5 sm:p-6 transition-all hover:shadow-md flex flex-col"
      style={{ borderTopWidth: '4px', borderTopColor: `var(--${accentVar}-solid)` }}
    >
      <div
        className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
        style={{ backgroundColor: `var(--${accentVar}-bg)` }}
      >
        <Icon className="w-5 h-5" style={{ color: `var(--${accentVar}-text)` }} />
      </div>
      <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100 mb-2">
        {title}
      </h3>
      <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed flex-1">
        {description}
      </p>
    </div>
  )
}

// Simple Feature Card
function FeatureCard({
  icon: Icon,
  title,
  description
}: {
  icon: React.ElementType
  title: string
  description: string
}) {
  return (
    <div className="group p-6 rounded-2xl bg-white dark:bg-stone-800 sm:bg-transparent sm:dark:bg-transparent border border-stone-100 dark:border-stone-700 sm:border-0 shadow-sm sm:shadow-none transition-all hover:shadow-md sm:hover:shadow-none">
      <div className="w-12 h-12 sm:w-14 sm:h-14 bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/40 rounded-2xl flex items-center justify-center mb-4 sm:mb-5 group-hover:bg-[var(--c-accent)]/40 dark:group-hover:bg-[var(--c-bg)]/60 transition-colors shadow-sm">
        <Icon className="w-6 h-6 sm:w-7 sm:h-7 text-[var(--c-text)] dark:text-[var(--c-solid)]" />
      </div>
      <h3 className="text-lg sm:text-xl font-bold text-stone-800 dark:text-stone-100 mb-2 sm:mb-3">{title}</h3>
      <p className="text-stone-600 dark:text-stone-300 leading-relaxed text-base">{description}</p>
    </div>
  )
}

export default function Landing() {
  const { t } = useTranslation()
  const [openFAQ, setOpenFAQ] = useState<number | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false)
    // Small delay to allow menu to close before scrolling
    setTimeout(() => {
      const element = document.getElementById(sectionId)
      if (element) {
        const offset = 80 // Account for fixed navbar
        const elementPosition = element.getBoundingClientRect().top
        const offsetPosition = elementPosition + window.pageYOffset - offset

        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth'
        })
      }
    }, 100)
  }

  const faqs = [
    { question: t('landing.faq.q1'), answer: t('landing.faq.a1') },
    { question: t('landing.faq.q2'), answer: t('landing.faq.a2') },
    { question: t('landing.faq.q3'), answer: t('landing.faq.a3') },
    { question: t('landing.faq.q4'), answer: t('landing.faq.a4') },
    { question: t('landing.faq.q5'), answer: t('landing.faq.a5') },
    { question: t('landing.faq.q6'), answer: t('landing.faq.a6') }
  ]

  return (
    <div className="min-h-screen bg-white dark:bg-stone-900">
      {/* WCAG 2.4.1: skip-link även på publika landningen (Layout har sin egen) */}
      <SkipLinks links={[{ id: 'main-content', label: 'Hoppa till huvudinnehåll' }]} />

      {/* Mobile Menu Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-stone-900/20 dark:bg-black/40 backdrop-blur-sm z-40 md:hidden transition-opacity duration-300"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Navigation */}
      <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled || mobileMenuOpen ? 'bg-white/95 dark:bg-stone-900/95 backdrop-blur-md shadow-sm dark:shadow-stone-950/50' : 'bg-transparent'
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 sm:h-20">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2 sm:gap-3">
              <OptimizedImage
                src="/logo-icon.svg"
                alt="jobin.se"
                loading="eager"
                className="w-9 h-9 sm:w-11 sm:h-11 object-contain"
              />
              <span className="text-xl sm:text-2xl font-semibold text-stone-900 dark:text-white">jobin.se</span>
            </Link>

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-7 h-full">
              {/*
                KO4: guiderna först i menyn — det är den arbetssökandes väg in.
                Vanlig <a>, inte <Link>: /guider/ är prerenderad utanför
                HashRoutern (ROADMAP K12).
              */}
              <a
                href="/guider/"
                className="h-full inline-flex items-center text-stone-700 dark:text-stone-300 hover:text-[var(--c-text)] dark:hover:text-[var(--c-solid)] font-medium transition-colors"
              >
                {t('landing.nav.guides', 'Guider')}
              </a>
              <button
                onClick={() => scrollToSection('plattformen')}
                className="h-full inline-flex items-center text-stone-700 dark:text-stone-300 hover:text-[var(--c-text)] dark:hover:text-[var(--c-solid)] font-medium transition-colors"
              >
                {t('landing.nav.platform', 'Plattformen')}
              </button>
              <button
                onClick={() => scrollToSection('hur-det-funkar')}
                className="h-full inline-flex items-center text-stone-700 dark:text-stone-300 hover:text-[var(--c-text)] dark:hover:text-[var(--c-solid)] font-medium transition-colors"
              >
                {t('landing.nav.howItWorks')}
              </button>
              <button
                onClick={() => scrollToSection('for-organisationer')}
                className="h-full inline-flex items-center text-stone-700 dark:text-stone-300 hover:text-[var(--c-text)] dark:hover:text-[var(--c-solid)] font-medium transition-colors"
              >
                {t('landing.nav.organisations', 'För organisationer')}
              </button>
              <Link to="/login" className="h-full inline-flex items-center text-stone-700 dark:text-stone-300 hover:text-[var(--c-text)] dark:hover:text-[var(--c-solid)] font-medium transition-colors">
                {t('landing.nav.login')}
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center bg-[var(--c-solid)] hover:bg-[var(--c-text)] dark:bg-[var(--c-solid)] dark:hover:bg-[var(--c-solid)] text-white px-6 py-2.5 rounded-full font-medium transition-colors"
              >
                {t('landing.nav.getStarted')}
              </Link>
            </div>

            {/* Mobile Menu Button */}
            <button
              className="md:hidden p-2.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 active:bg-stone-200 dark:active:bg-stone-700 transition-colors"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={t('landing.nav.openMenu')}
              aria-expanded={mobileMenuOpen}
              aria-controls="landing-mobilmeny"
            >
              {mobileMenuOpen ? (
                <X className="w-6 h-6 text-stone-700 dark:text-stone-300" />
              ) : (
                <Menu className="w-6 h-6 text-stone-700 dark:text-stone-300" />
              )}
            </button>
          </div>

          {/* Mobile Menu */}
          {/* KC18: stängd meny är `inert` — annars tabbade man genom fem osynliga länkar. */}
          <div id="landing-mobilmeny" inert={!mobileMenuOpen} className={`md:hidden overflow-hidden transition-all duration-300 ease-in-out ${
            mobileMenuOpen ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'
          }`}>
            <div className="space-y-1 pt-4 pb-6 border-t border-stone-100 dark:border-stone-700">
              <a
                href="/guider/"
                className="block w-full text-left text-stone-700 dark:text-stone-300 active:text-[var(--c-text)] dark:active:text-[var(--c-solid)] hover:bg-stone-50 dark:hover:bg-stone-800 active:bg-[var(--c-bg)] dark:active:bg-[var(--c-bg)]/40 py-3.5 px-4 rounded-xl font-medium transition-all"
              >
                {t('landing.nav.guides', 'Guider')}
              </a>
              <button
                onClick={() => scrollToSection('hur-det-funkar')}
                className="block w-full text-left text-stone-700 dark:text-stone-300 active:text-[var(--c-text)] dark:active:text-[var(--c-solid)] hover:bg-stone-50 dark:hover:bg-stone-800 active:bg-[var(--c-bg)] dark:active:bg-[var(--c-bg)]/40 py-3.5 px-4 rounded-xl font-medium transition-all"
              >
                {t('landing.nav.howItWorks')}
              </button>
              <button
                onClick={() => scrollToSection('for-organisationer')}
                className="block w-full text-left text-stone-700 dark:text-stone-300 active:text-[var(--c-text)] dark:active:text-[var(--c-solid)] hover:bg-stone-50 dark:hover:bg-stone-800 active:bg-[var(--c-bg)] dark:active:bg-[var(--c-bg)]/40 py-3.5 px-4 rounded-xl font-medium transition-all"
              >
                {t('landing.nav.organisations', 'För organisationer')}
              </button>
              <Link
                to="/login"
                className="block text-stone-700 dark:text-stone-300 active:text-[var(--c-text)] dark:active:text-[var(--c-solid)] hover:bg-stone-50 dark:hover:bg-stone-800 active:bg-[var(--c-bg)] dark:active:bg-[var(--c-bg)]/40 py-3.5 px-4 rounded-xl font-medium transition-all"
                onClick={() => setMobileMenuOpen(false)}
              >
                {t('landing.nav.login')}
              </Link>
              <div className="pt-2">
                <Link
                  to="/register"
                  className="block bg-[var(--c-solid)] dark:bg-[var(--c-solid)] text-white px-5 py-4 rounded-full font-semibold text-center active:bg-[var(--c-text)] dark:active:bg-[var(--c-solid)] transition-colors shadow-md"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {t('landing.nav.getStartedFree')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      {/* KC18: huvudinnehållet som landmärke — skärmläsare hoppar hit. */}
      <main>
      <section id="main-content" className="relative min-h-[100svh] flex items-center overflow-hidden">
        {/* Hero Image - bakgrund på alla viewports, med olika overlay för mobil/desktop */}
        <div className="absolute inset-0">
          {/* Mjuk pastell-bas under bilden så texten är läsbar oavsett bildens del */}
          <div className="absolute inset-0 bg-gradient-to-br from-[var(--c-bg)] via-white to-stone-50 dark:from-stone-900 dark:via-stone-900 dark:to-stone-800" />
          {/* Sidans LCP-element — preloadas i index.html, se kommentaren där. */}
          <OptimizedImage
            src="/hero-landing.webp"
            alt=""
            className="absolute inset-0 w-full h-full object-cover object-right dark:opacity-60"
            loading="eager"
            fetchPriority="high"
          />
          {/* Fade overlay — starkare och bottom-up på mobil så texten ovanpå alltid är läsbar,
              starkare till vänster på desktop så vänsterspaltens text dominerar. */}
          <div className="sm:hidden absolute inset-0 bg-gradient-to-t from-white/95 via-white/80 to-white/30 dark:from-stone-900/95 dark:via-stone-900/80 dark:to-stone-900/30" />
          <div className="hidden sm:block absolute inset-0 bg-gradient-to-r from-white/95 dark:from-stone-900/95 via-40% to-transparent" />
        </div>

        {/* Content */}
        <div className="relative z-10 w-full max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 pb-16 pt-20 sm:py-32">
          <div className="max-w-xl text-center sm:text-left mx-auto sm:mx-0">
            <p className="text-[var(--c-text)] dark:text-[var(--c-solid)] font-semibold mb-2 sm:mb-4 tracking-wide text-sm sm:text-base uppercase">
              {t('landing.hero.badge')}
            </p>

            <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-stone-900 dark:text-white mb-3 sm:mb-6 leading-[1.15] sm:leading-tight">
              {t('landing.hero.titleStart')}{' '}
              <span className="text-[var(--c-text)] dark:text-[var(--c-solid)]">{t('landing.hero.titleHighlight')}</span>
              {' '}{t('landing.hero.titleEnd')}
            </h1>

            <p className="text-base sm:text-lg text-stone-600 dark:text-stone-300 mb-5 sm:mb-8 leading-relaxed max-w-lg mx-auto sm:mx-0">
              {t('landing.hero.description')}
            </p>

            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 mb-10 sm:mb-10">
              <Link
                to="/register"
                className="group bg-[var(--c-solid)] hover:brightness-110 text-white px-8 py-4 rounded-full font-semibold text-base sm:text-lg inline-flex items-center justify-center gap-2 transition-all shadow-lg"
              >
                {t('landing.hero.ctaPrimary', 'Skapa konto gratis')}
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              {/*
                K13: knappen hette "Boka 30 min demo" och gjorde
                `scrollToSection('audience')` — den skrollade en bit ner på
                sidan. Etiketten lovade en bokning, klicket gav en skroll.
                Två andra instanser av samma etikett på den här sidan öppnar
                en riktig mejlbokning; nu gör alla tre det. En knapp som säger
                vad den gör är inte en detalj i en portal vars återkommande
                felklass är påhittade utfästelser.
              */}
              {/*
                ON2 (2026-09-08): hjälten talar till den arbetssökande (du-form,
                DESIGN.md §2). Demo-knappen — en inköparhandling — bor därför
                inte längre bredvid "Skapa konto gratis" utan i B2B-raden
                under bocklistan. Vanlig <a>, inte <Link>: /guider/ är en
                prerenderad sida utanför HashRoutern (se ROADMAP K12).
              */}
              <a
                href="/guider/"
                className="text-stone-700 dark:text-stone-200 hover:text-stone-900 dark:hover:text-white px-8 py-4 rounded-full font-semibold text-base sm:text-lg inline-flex items-center justify-center gap-2 border-2 border-stone-200 dark:border-stone-600 hover:border-stone-300 dark:hover:border-stone-500 transition-all bg-white dark:bg-stone-800"
              >
                {t('landing.audience.jobseeker.guides', 'Eller läs guiderna först — utan konto')}
              </a>
            </div>

            <div className="flex flex-wrap justify-center sm:justify-start gap-x-5 gap-y-2 sm:gap-6 text-sm text-stone-600 dark:text-stone-300">
              <span className="flex items-center gap-2">
                <Check className="w-5 h-5 text-[var(--c-text)] dark:text-[var(--c-solid)] flex-shrink-0" />
                <span>{t('landing.hero.free')}</span>
              </span>
              <span className="flex items-center gap-2">
                <Check className="w-5 h-5 text-[var(--c-text)] dark:text-[var(--c-solid)] flex-shrink-0" />
                <span>{t('landing.hero.secure')}</span>
              </span>
              <span className="flex items-center gap-2">
                <Check className="w-5 h-5 text-[var(--c-text)] dark:text-[var(--c-solid)] flex-shrink-0" />
                <span>{t('landing.hero.quickStart')}</span>
              </span>
            </div>

            {/*
              ON2: B2B-vinkeln finns på de prerenderade sidorna
              /for-rusta-och-matcha/ och /for-arbetsmarknadsenheter/ — en
              diskret rad hit, inte en hjälte som talar till inköparen medan
              knappen talar till den arbetssökande. <a href>, inte <Link>.
            */}
            <p className="mt-8 text-sm text-stone-600 dark:text-stone-300 flex flex-wrap justify-center sm:justify-start items-center gap-x-3 gap-y-1">
              <span>{t('landing.hero.b2bQuestion')}</span>
              <a href="/for-rusta-och-matcha/" className="underline underline-offset-4 hover:no-underline text-[var(--c-text)] dark:text-[var(--c-solid)] inline-flex items-center min-h-[44px]">
                {t('landing.hero.b2bRusta')}
              </a>
              <span aria-hidden="true">·</span>
              <a href="/for-arbetsmarknadsenheter/" className="underline underline-offset-4 hover:no-underline text-[var(--c-text)] dark:text-[var(--c-solid)] inline-flex items-center min-h-[44px]">
                {t('landing.hero.b2bAme')}
              </a>
              <span aria-hidden="true">·</span>
              <a href="mailto:demo@jobin.se?subject=Boka%20demo" className="underline underline-offset-4 hover:no-underline text-[var(--c-text)] dark:text-[var(--c-solid)] inline-flex items-center min-h-[44px]">
                {t('landing.hero.b2bDemo')}
              </a>
            </p>
          </div>
        </div>
      </section>

      {/* Mission-rad — ersätter påhittade siffror (5 000+ användare / betyg / 30+ kommuner).
          B19 (roadmap 2026-08-09): prod har 92 konton, inget underlag för dessa tal. */}
      <section className="py-10 sm:py-14 bg-stone-50 dark:bg-stone-800/50">
        <div className="max-w-3xl mx-auto px-5 sm:px-6 lg:px-8 text-center">
          <p className="text-stone-700 dark:text-stone-300 text-base sm:text-lg leading-relaxed">
            {t('landing.mission.text', 'Allt du behöver för att ta nästa steg — CV, personligt brev, intervjuträning och jobbsökning, samlat på ett ställe.')}
          </p>
        </div>
      </section>

      {/* Platform Hubs — 5 zoner i hub-färger */}
      <section id="plattformen" className="py-16 sm:py-24 bg-stone-50 dark:bg-stone-800/50 scroll-mt-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
            <p className="text-[var(--c-text)] dark:text-[var(--c-solid)] font-semibold mb-3 text-sm sm:text-base uppercase tracking-wide">
              {t('landing.platform.sectionLabel', 'PLATTFORMEN')}
            </p>
            <h2 className="text-3xl sm:text-3xl md:text-4xl font-bold text-stone-900 dark:text-white mb-4 leading-tight">
              {t('landing.platform.title', 'Fem zoner — en plats för allt')}
            </h2>
            <p className="text-stone-600 dark:text-stone-300 text-base sm:text-lg leading-relaxed">
              {t('landing.platform.description', 'Portalen är organiserad i fem hubbar. Varje hub har sin egen färg och samlar verktyg för ett särskilt skede.')}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <HubLandingCard
              icon={LayoutDashboard}
              accentVar="action"
              title={t('landing.platform.oversikt.title', 'Översikt')}
              description={t('landing.platform.oversikt.description', 'Personlig startsida som samlar dagens viktigaste — aktivitet, mål, konsulent.')}
            />
            <HubLandingCard
              icon={Briefcase}
              accentVar="activity"
              title={t('landing.platform.jobb.title', 'Söka jobb')}
              description={t('landing.platform.jobb.description', 'CV-byggare, personligt brev, intervjuträning, jobbsök och spontanansökningar.')}
            />
            <HubLandingCard
              icon={Compass}
              accentVar="coaching"
              title={t('landing.platform.karriar.title', 'Karriär')}
              description={t('landing.platform.karriar.description', 'Intresseguide, kompetensanalys, karriärmål och personligt varumärke.')}
            />
            <HubLandingCard
              icon={BookOpen}
              accentVar="info"
              title={t('landing.platform.resurser.title', 'Resurser')}
              description={t('landing.platform.resurser.description', 'Kunskapsbank, dokument, AI-team, externa länkar — allt på ett ställe.')}
            />
            <HubLandingCard
              icon={Heart}
              accentVar="wellbeing"
              title={t('landing.platform.vardag.title', 'Min vardag')}
              description={t('landing.platform.vardag.description', 'Mående, dagbok, kalender, övningar och dialog med din konsulent.')}
            />
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="funktioner" className="py-16 sm:py-24 scroll-mt-20 dark:bg-stone-900">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
            <p className="text-[var(--c-text)] dark:text-[var(--c-solid)] font-semibold mb-3 text-sm sm:text-base uppercase tracking-wide">{t('landing.features.sectionLabel')}</p>
            <h2 className="text-3xl sm:text-3xl md:text-4xl font-bold text-stone-900 dark:text-white mb-4 sm:mb-4 leading-tight">
              {t('landing.features.title')}
            </h2>
            <p className="text-stone-600 dark:text-stone-300 text-base sm:text-lg leading-relaxed">
              {t('landing.features.description')}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-10 lg:gap-12">
            <FeatureCard
              icon={FileText}
              title={t('landing.features.cv.title')}
              description={t('landing.features.cv.description')}
            />
            <FeatureCard
              icon={Lightbulb}
              title={t('landing.features.interests.title')}
              description={t('landing.features.interests.description')}
            />
            <FeatureCard
              icon={Briefcase}
              title={t('landing.features.jobs.title')}
              description={t('landing.features.jobs.description')}
            />
            <FeatureCard
              icon={Mic}
              title={t('landing.features.interview.title')}
              description={t('landing.features.interview.description')}
            />
            <FeatureCard
              icon={Heart}
              title={t('landing.features.wellness.title')}
              description={t('landing.features.wellness.description')}
            />
            <FeatureCard
              icon={Search}
              title={t('landing.features.coach.title')}
              description={t('landing.features.coach.description')}
            />
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="hur-det-funkar" className="py-16 sm:py-24 bg-stone-50 dark:bg-stone-800/50 scroll-mt-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
            <p className="text-[var(--c-text)] dark:text-[var(--c-solid)] font-semibold mb-3 text-sm sm:text-base uppercase tracking-wide">{t('landing.steps.sectionLabel')}</p>
            <h2 className="text-3xl sm:text-3xl md:text-4xl font-bold text-stone-900 dark:text-white mb-4 sm:mb-4 leading-tight">
              {t('landing.steps.title')}
            </h2>
            <p className="text-stone-600 dark:text-stone-300 text-base sm:text-lg leading-relaxed">
              {t('landing.steps.description')}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-5 sm:gap-8">
            {[1, 2, 3].map((step) => (
              <div key={step} className="relative">
                <div className="bg-white dark:bg-stone-800 rounded-2xl p-6 sm:p-8 h-full shadow-sm dark:shadow-stone-950/30">
                  <div className="w-12 h-12 bg-[var(--c-solid)] dark:bg-[var(--c-solid)] text-white rounded-full flex items-center justify-center text-xl font-bold mb-5 sm:mb-6 shadow-md ">
                    {step}
                  </div>
                  <h3 className="text-lg sm:text-xl font-semibold text-stone-800 dark:text-stone-100 mb-3 sm:mb-3">
                    {t(`landing.steps.step${step}Title`)}
                  </h3>
                  <p className="text-stone-600 dark:text-stone-300 leading-relaxed text-base sm:text-base">
                    {t(`landing.steps.step${step}Description`)}
                  </p>
                </div>
                {step < 3 && (
                  <div className="hidden md:block absolute top-1/2 -right-4 transform -translate-y-1/2">
                    <ChevronRight className="w-8 h-8 text-stone-300 dark:text-stone-500" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/*
        Guider — spår K12.

        Fram till 2026-08-12 länkade den här sidan inte till en enda av de 161
        prerenderade guidesidorna. De var föräldralösa från roten: en sökmotor
        nådde dem bara via sitemapen, och en besökare aldrig.

        Alla länkar här är vanliga <a>, aldrig <Link>. Appen kör HashRouter, så
        ett <Link to="/guider/"> hade blivit #/guider/ och fångats av
        catch-allen. Sökvägarna motsvarar genererade sidor och kontrolleras av
        en byggrind i scripts/prerender-guides.cjs — en död länk härifrån är en
        mjuk 404 i Search Console, inte ett skönhetsfel.
      */}
      <section className="py-16 sm:py-24 dark:bg-stone-900">
        <div className="max-w-5xl mx-auto px-5 sm:px-6">
          <div className="text-center mb-10 sm:mb-12">
            <h2 className="text-3xl sm:text-3xl md:text-4xl font-bold text-stone-900 dark:text-white mb-4 leading-tight">
              {t('landing.guides.title', 'Läs innan du bestämmer dig')}
            </h2>
            <p className="text-stone-600 dark:text-stone-300 text-lg leading-relaxed max-w-2xl mx-auto">
              {t(
                'landing.guides.description',
                'Guider om att söka jobb, klara intervjun, förstå dina rättigheter och orka hela vägen. Gratis att läsa, utan konto.'
              )}
            </p>
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 mb-8">
            {[
              ['/guider/kategori/soka-jobb/', t('landing.guides.jobSearch', 'Söka jobb')],
              ['/guider/kategori/intervju/', t('landing.guides.interview', 'Intervju')],
              ['/guider/kategori/dina-rattigheter/', t('landing.guides.rights', 'Dina rättigheter')],
              [
                '/guider/kategori/stod-och-anpassningar/',
                t('landing.guides.support', 'Stöd och anpassningar'),
              ],
              ['/guider/kategori/orka-och-ma-bra/', t('landing.guides.wellbeing', 'Orka och må bra')],
              ['/guider/lattlast/', t('landing.guides.easySwedish', 'Lätt svenska')],
            ].map(([href, label]) => (
              <li key={href}>
                <a
                  href={href}
                  className="flex items-center justify-between gap-2 min-h-[44px] px-5 py-4 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 hover:border-[var(--c-accent)] text-stone-800 dark:text-stone-100 font-medium transition-colors"
                >
                  {label}
                  <ArrowRight className="w-4 h-4 flex-shrink-0 text-[var(--c-text)] dark:text-[var(--c-solid)]" />
                </a>
              </li>
            ))}
          </ul>

          <div className="text-center">
            <a
              href="/guider/"
              className="inline-flex items-center gap-2 min-h-[44px] text-[var(--c-text)] dark:text-[var(--c-solid)] font-semibold underline underline-offset-4 hover:no-underline"
            >
              {t('landing.guides.all', 'Alla guider')}
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* B20 (roadmap 2026-08-09): Testimonials-sektionen togs bort — tre påhittade
          personer under en rubrik som påstod "verkliga historier" / intervjuer som
          aldrig genomförts. Se docs/ROADMAP.md B20 och B31 (aldrig ett påhittat exempel). */}

      {/* FAQ Section */}
      <section id="faq" className="py-16 sm:py-24 bg-stone-50 dark:bg-stone-800/50">
        <div className="max-w-3xl mx-auto px-5 sm:px-6">
          <div className="text-center mb-10 sm:mb-16">
            <p className="text-[var(--c-text)] dark:text-[var(--c-solid)] font-semibold mb-3 text-sm sm:text-base uppercase tracking-wide">{t('landing.faq.sectionLabel')}</p>
            <h2 className="text-3xl sm:text-3xl md:text-4xl font-bold text-stone-900 dark:text-white mb-4 sm:mb-4 leading-tight">
              {t('landing.faq.title')}
            </h2>
          </div>

          <div className="bg-white dark:bg-stone-800 rounded-2xl shadow-sm dark:shadow-stone-950/30 overflow-hidden">
            {faqs.map((faq, idx) => (
              <div key={idx} className={idx !== 0 ? '' : ''}>
                <FAQItem
                  question={faq.question}
                  answer={faq.answer}
                  isOpen={openFAQ === idx}
                  onClick={() => setOpenFAQ(openFAQ === idx ? null : idx)}
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust Bar — säkerhet och regelefterlevnad */}
      <section className="py-12 sm:py-16 dark:bg-stone-900">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <p className="text-center text-sm font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-8">
            {t('landing.trust.title', 'Säkerhet och regelefterlevnad')}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 max-w-4xl mx-auto">
            <TrustChip
              icon={Shield}
              title={t('landing.trust.gdpr', 'GDPR-kompatibel')}
              description={t('landing.trust.gdprDesc', 'All data hanteras enligt EU:s dataskyddsförordning')}
            />
            <TrustChip
              icon={Lock}
              title={t('landing.trust.eu', 'EU-data')}
              // A24 (2026-08-09): påstod "Ingen data lämnar EES", vilket motsägs av
              // projektets eget docs/HOSTING-REGIONS.md:14 — OpenRouter (all AI) är
              // USA. Hela portalen utom AI-vägen ligger i EU; säg det i stället.
              description={t('landing.trust.euDesc', 'Databas, konto och filer lagras i EU. Använder du AI-funktionerna skickas texten först till Amazon Bedrock i Irland (EU). Är den inte tillgänglig kan en annan leverantör, även i USA, behandla den.')}
            />
            <TrustChip
              icon={Zap}
              title={t('landing.trust.af', 'Jobb från Arbetsförmedlingen')}
              description={t('landing.trust.afDesc', 'Jobbsöket hämtar lediga jobb ur Arbetsförmedlingens öppna data')}
            />
          </div>
        </div>
      </section>

      {/*
        KO4 (2026-09-12): startsidan börjar hos den arbetssökande.

        Den här sektionen hette "Vem är du?" och låg som andra sektion, med tre
        likvärdiga kort — Arbetssökande, Arbetskonsulent, VD/Inköp. En
        guideläsare som klickade loggan landade i ett säljbudskap till
        inköpare. Nu ligger inköparens material sist på sidan, efter guiderna
        och de vanliga frågorna, och den arbetssökandes kort är borta: hjälten
        och slut-CTA:n talar redan till henne. Länkarna till
        /for-arbetsmarknadsenheter/ och /for-rusta-och-matcha/ är kvar —
        prerenderade sidor, därför <a href> och inte <Link> (ROADMAP K12).
      */}
      <section id="for-organisationer" className="py-16 sm:py-24 bg-stone-50 dark:bg-stone-800/50 scroll-mt-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
            <p className="text-[var(--c-text)] dark:text-[var(--c-solid)] font-semibold mb-3 text-sm sm:text-base uppercase tracking-wide">
              {t('landing.audience.sectionLabel', 'FÖR ORGANISATIONER')}
            </p>
            <h2 className="text-3xl sm:text-3xl md:text-4xl font-bold text-stone-900 dark:text-white mb-4 leading-tight">
              {t('landing.audience.title', 'Arbetar du med arbetssökande?')}
            </h2>
            <p className="text-stone-600 dark:text-stone-300 text-base sm:text-lg leading-relaxed">
              {t('landing.audience.description', 'Jobin används av arbetskonsulenter, arbetsmarknadsenheter och Rusta och matcha-leverantörer. Deltagaren behåller sitt eget konto — och bestämmer själv vad konsulenten får se.')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 max-w-4xl mx-auto">
            {/* Konsulent — coaching-färg (rosa) */}
            <div className="rounded-2xl p-6 sm:p-7 bg-[var(--coaching-bg)] border-2 border-[var(--coaching-accent)] flex flex-col">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--coaching-text)] mb-3">
                {t('landing.audience.consultant.tag', 'Arbetskonsulent')}
              </span>
              <h3 className="text-2xl font-bold text-stone-900 dark:text-stone-100 mb-3">
                {t('landing.audience.consultant.title', 'Jag är arbetskonsulent')}
              </h3>
              <p className="text-stone-700 dark:text-stone-300 mb-5 flex-1">
                {t('landing.audience.consultant.description', 'Följ dina deltagare, ge feedback och se framsteg i en samlad konsulent-vy.')}
              </p>
              <ul className="space-y-2 mb-6 text-sm text-stone-700 dark:text-stone-300">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[var(--coaching-solid)] flex-shrink-0 mt-0.5" />
                  {t('landing.audience.consultant.bullet1', 'Översikt över alla deltagare')}
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[var(--coaching-solid)] flex-shrink-0 mt-0.5" />
                  {t('landing.audience.consultant.bullet2', 'Direktdialog och anteckningar')}
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[var(--coaching-solid)] flex-shrink-0 mt-0.5" />
                  {t('landing.audience.consultant.bullet3', 'Rapporter till uppdragsgivare')}
                </li>
              </ul>
              {/*
                K13: knappen hette "Se konsulentvyn" och gjorde
                `scrollToSection('faq')` — den hoppade till vanliga frågor.
                Det finns ingen konsulentvy att visa en gäst, så etiketten
                kunde inte hållas hur knappen än kopplades. Nu erbjuder den
                det vi faktiskt kan ge: en visning. Samma väg som VD-kortets
                demoknapp, med ett ämne som säger vad det gäller.
              */}
              <a
                href="/for-arbetsmarknadsenheter/"
                className="inline-flex items-center justify-center gap-2 bg-[var(--coaching-solid)] hover:brightness-110 text-white px-5 py-3 rounded-full font-semibold transition-all"
              >
                {t('landing.audience.consultant.cta', 'Boka en visning av konsulentvyn')}
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>

            {/* Arbetsmarknadsenhet / leverantör — info-färg (sky) */}
            <div className="rounded-2xl p-6 sm:p-7 bg-[var(--info-bg)] border-2 border-[var(--info-accent)] flex flex-col">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--info-text)] mb-3">
                {t('landing.audience.executive.tag', 'Arbetsmarknadsenhet / leverantör')}
              </span>
              <h3 className="text-2xl font-bold text-stone-900 dark:text-stone-100 mb-3">
                {t('landing.audience.executive.title', 'Vi driver insatser för arbetssökande')}
              </h3>
              <p className="text-stone-700 dark:text-stone-300 mb-5 flex-1">
                {t('landing.audience.executive.description', 'För kommunens arbetsmarknadsenhet och för Rusta och matcha-leverantörer: aktivitetskravet, GDPR-säker drift i EU och koppling till Arbetsförmedlingen.')}
              </p>
              <ul className="space-y-2 mb-6 text-sm text-stone-700 dark:text-stone-300">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[var(--info-solid)] flex-shrink-0 mt-0.5" />
                  {t('landing.audience.executive.bullet1', 'GDPR + EU-data + krypterad lagring')}
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[var(--info-solid)] flex-shrink-0 mt-0.5" />
                  {t('landing.audience.executive.bullet2', 'Schemamallar, individuell plan och närvaro för aktivitetskravet')}
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[var(--info-solid)] flex-shrink-0 mt-0.5" />
                  {t('landing.audience.executive.bullet3', 'Lediga jobb från Arbetsförmedlingens platsbank')}
                </li>
              </ul>
              <a
                href="mailto:demo@jobin.se?subject=Boka%20demo"
                className="inline-flex items-center justify-center gap-2 bg-[var(--info-solid)] hover:brightness-110 text-white px-5 py-3 rounded-full font-semibold transition-all"
              >
                {t('landing.audience.executive.cta', 'Boka 30 min demo')}
                <ArrowRight className="w-4 h-4" />
              </a>
              {/*
                K7/K16: egna landningssidor för de två köparrollerna — inte
                bara ett scroll-mål på den här sidan. Vanlig <a>, inte <Link>,
                av samma skäl som guide-länken i jobbsökarkortet ovan: det är
                prerenderade statiska sidor utanför appens HashRouter.
              */}
              <div className="mt-3 flex flex-col gap-1 text-sm text-[var(--info-text)]">
                <a
                  href="/for-arbetsmarknadsenheter/"
                  className="underline underline-offset-4 hover:no-underline inline-flex items-center min-h-[44px]"
                >
                  {t('landing.audience.executive.forMunicipality', 'Jobin för arbetsmarknadsenheter')}
                </a>
                <a
                  href="/for-rusta-och-matcha/"
                  className="underline underline-offset-4 hover:no-underline inline-flex items-center min-h-[44px]"
                >
                  {t('landing.audience.executive.forRustaOchMatcha', 'Jobin för Rusta och matcha-leverantörer')}
                </a>
              </div>
            </div>
          </div>

          <p className="mt-8 text-center text-sm text-stone-600 dark:text-stone-300 flex flex-wrap justify-center items-center gap-x-3 gap-y-1">
            <span>{t('landing.audience.terms', 'Ingen bindningstid. Inga startavgifter. Kom igång inom 24 timmar.')}</span>
            <button
              type="button"
              onClick={() => scrollToSection('priser')}
              className="underline underline-offset-4 hover:no-underline text-[var(--c-text)] dark:text-[var(--c-solid)] inline-flex items-center min-h-[44px] font-medium"
            >
              {t('landing.audience.pricingLink', 'Se priser')}
            </button>
          </p>
        </div>
      </section>

      {/* Pricing Section — efter organisationssektionen (KO4); priserna är kvar, men sist */}
      <section id="priser" className="py-16 sm:py-24 scroll-mt-20 dark:bg-stone-900">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
            <p className="text-[var(--c-text)] dark:text-[var(--c-solid)] font-semibold mb-3 text-sm sm:text-base uppercase tracking-wide">{t('landing.pricing.sectionLabel')}</p>
            <h2 className="text-3xl sm:text-3xl md:text-4xl font-bold text-stone-900 dark:text-white mb-4 sm:mb-4 leading-tight">
              {t('landing.pricing.title')}
            </h2>
            <p className="text-stone-600 dark:text-stone-300 text-base sm:text-lg leading-relaxed">
              {t('landing.pricing.description')}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-5 sm:gap-8 max-w-5xl mx-auto">
            {/* Free */}
            {/* KO4: gratiskortet först — det är den arbetssökandes rad, och sidan börjar hos henne. */}
            <div className="bg-white dark:bg-stone-800 rounded-2xl p-7 sm:p-8 border-2 border-[var(--c-accent)]/60 dark:border-[var(--c-accent)]/50 sm:col-span-2 md:col-span-1 shadow-lg dark:shadow-stone-950/50">
              <h3 className="text-xl font-bold text-stone-800 dark:text-stone-100 mb-2">
                {t('landing.pricing.participant.title')}
              </h3>
              <p className="text-stone-600 dark:text-stone-300 text-sm mb-5 leading-relaxed">
                {t('landing.pricing.participant.description')}
              </p>
              <div className="mb-6">
                <span className="text-3xl sm:text-4xl font-bold text-[var(--c-text)] dark:text-[var(--c-solid)]">{t('landing.pricing.participant.priceLabel')}</span>
              </div>
              <ul className="space-y-3 mb-8">
                {(t('landing.pricing.participant.features', { returnObjects: true }) as string[]).map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm text-stone-600 dark:text-stone-300">
                    <Check className="w-5 h-5 text-[var(--c-text)] dark:text-[var(--c-solid)] flex-shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <Link
                to="/register"
                className="block w-full bg-stone-900 dark:bg-stone-700 text-white text-center py-3.5 rounded-full font-semibold hover:bg-stone-800 dark:hover:bg-stone-600 active:bg-stone-700 transition-colors"
              >
                {t('landing.nav.getStartedFree')}
              </Link>
            </div>
            {/* Consultant */}
            <div className="bg-white dark:bg-stone-800 rounded-2xl p-7 sm:p-8 border border-stone-200 dark:border-stone-700 shadow-sm dark:shadow-stone-950/30">
              <h3 className="text-xl font-bold text-stone-800 dark:text-stone-100 mb-2">
                {t('landing.pricing.consultant.title')}
              </h3>
              <p className="text-stone-600 dark:text-stone-300 text-sm mb-5 leading-relaxed">
                {t('landing.pricing.consultant.description')}
              </p>
              <div className="mb-6">
                <span className="text-3xl sm:text-4xl font-bold text-stone-900 dark:text-white">{t('landing.pricing.consultant.price')}</span>
                <span className="text-stone-600 dark:text-stone-400 text-sm"> {t('landing.pricing.consultant.currency')}{t('landing.pricing.consultant.period')}</span>
              </div>
              <ul className="space-y-3 mb-8">
                {(t('landing.pricing.consultant.features', { returnObjects: true }) as string[]).map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm text-stone-600 dark:text-stone-300">
                    <Check className="w-5 h-5 text-[var(--c-text)] dark:text-[var(--c-solid)] flex-shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <a
                href="mailto:sales@jobin.se"
                className="block w-full border-2 border-stone-200 dark:border-stone-600 text-stone-700 dark:text-stone-200 text-center py-3.5 rounded-full font-semibold hover:bg-stone-50 dark:hover:bg-stone-700 active:bg-stone-100 transition-colors"
              >
                {t('landing.pricing.cta')}
              </a>
            </div>

            {/* Organization */}
            {/*
              KO4: "Populärast"-plaketten är borta. Portalen har inga betalande
              organisationer att räkna på (B19: 92 konton i prod), och en
              plakett utan underlag är ett påhittat exempel (B31).
            */}
            <div className="bg-white dark:bg-stone-800 rounded-2xl p-7 sm:p-8 border border-stone-200 dark:border-stone-700 shadow-sm dark:shadow-stone-950/30">
              <h3 className="text-xl font-bold text-stone-800 dark:text-stone-100 mb-2">
                {t('landing.pricing.organization.title')}
              </h3>
              <p className="text-stone-600 dark:text-stone-300 text-sm mb-5 leading-relaxed">
                {t('landing.pricing.organization.description')}
              </p>
              <div className="mb-6">
                <span className="text-3xl sm:text-4xl font-bold text-stone-900 dark:text-white">{t('landing.pricing.organization.price')}</span>
                <span className="text-stone-600 dark:text-stone-400 text-sm"> {t('landing.pricing.organization.currency')}{t('landing.pricing.organization.period')}</span>
              </div>
              <ul className="space-y-3 mb-8">
                {(t('landing.pricing.organization.features', { returnObjects: true }) as string[]).map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm text-stone-600 dark:text-stone-300">
                    <Check className="w-5 h-5 text-[var(--c-text)] dark:text-[var(--c-solid)] flex-shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <a
                href="mailto:sales@jobin.se"
                className="block w-full bg-[var(--c-solid)] dark:bg-[var(--c-solid)] text-white text-center py-3.5 rounded-full font-semibold hover:bg-[var(--c-text)] dark:hover:bg-[var(--c-solid)] active:bg-[var(--c-text)] transition-colors shadow-md"
              >
                {t('landing.pricing.cta')}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/*
        CTA — till den arbetssökande (KO4). Rubriken sa "Redo att stärka dina
        arbetsmarknadsinsatser?" ovanför en knapp som sa "Skapa konto gratis":
        inköparens fråga, den arbetssökandes knapp. Demo-knappen bor nu i
        organisationssektionen; här är andra valet guiderna (<a href>, K12).
      */}
      <section className="py-16 sm:py-24 bg-stone-50 dark:bg-stone-800/50">
        <div className="max-w-3xl mx-auto px-5 sm:px-6 text-center">
          <h2 className="text-3xl sm:text-3xl md:text-4xl font-bold text-stone-900 dark:text-white mb-4 sm:mb-4 leading-tight">
            {t('landing.cta.title', 'Redo att ta nästa steg?')}
          </h2>
          <p className="text-stone-600 dark:text-stone-300 text-lg sm:text-lg mb-8 sm:mb-8 leading-relaxed max-w-2xl mx-auto">
            {t('landing.cta.description')}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center items-center">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 bg-[var(--c-solid)] hover:brightness-110 text-white px-8 py-4 rounded-full font-semibold text-lg transition-all shadow-lg"
            >
              {t('landing.hero.ctaPrimary', 'Skapa konto gratis')}
              <ArrowRight className="w-5 h-5" />
            </Link>
            <a
              href="/guider/"
              className="inline-flex items-center gap-2 bg-white dark:bg-stone-800 border-2 border-stone-200 dark:border-stone-600 hover:border-stone-300 dark:hover:border-stone-500 text-stone-700 dark:text-stone-200 px-8 py-4 rounded-full font-semibold text-lg transition-all"
            >
              {t('landing.cta.button', 'Läs guiderna')}
            </a>
          </div>
          <p className="text-stone-500 dark:text-stone-400 text-sm sm:text-sm mt-5">
            {t('landing.cta.noCard')}
          </p>
        </div>
      </section>

      </main>

      {/* Footer */}
      <footer className="bg-stone-900 text-stone-300">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-5 gap-8 sm:gap-10 mb-12 sm:mb-12">
            {/* Brand */}
            <div className="col-span-2 sm:col-span-2 md:col-span-1">
              <div className="flex items-center gap-2.5 mb-4">
                <OptimizedImage
                  src="/logo-jobin-new.webp"
                  alt="jobin.se"
                  className="w-9 h-9 object-contain"
                />
                <span className="text-white font-semibold text-xl">jobin.se</span>
              </div>
              <p className="text-sm leading-relaxed">
                {t('landing.footer.brand')}
              </p>
            </div>

            {/* Links */}
            <div>
              <h4 className="text-white font-semibold mb-4 text-sm">{t('landing.footer.featuresTitle')}</h4>
              {/*
                Pekade tidigare på /register — en gäst som ville veta vad
                verktyget ÄR möttes av en registreringsvägg. De publika
                verktygssidorna (K6) beskriver dem utan konto. Vanliga <a>,
                se kommentaren vid guidesektionen ovan. ROADMAP K12.
              */}
              <ul className="space-y-3 text-sm">
                <li><a href="/verktyg/cv/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.cvGenerator')}</a></li>
                <li><a href="/verktyg/personligt-brev/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.coverLetter', 'Personligt brev')}</a></li>
                <li><a href="/verktyg/intervjutraning/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.interviewTraining')}</a></li>
                <li><a href="/verktyg/kompetensanalys/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.skillsAnalysis', 'Kompetensanalys')}</a></li>
                <li><a href="/verktyg/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.allTools', 'Alla verktyg')}</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-semibold mb-4 text-sm">{t('landing.footer.guidesTitle', 'Guider')}</h4>
              <ul className="space-y-3 text-sm">
                <li><a href="/guider/kategori/soka-jobb/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.guides.jobSearch', 'Söka jobb')}</a></li>
                <li><a href="/guider/kategori/intervju/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.guides.interview', 'Intervju')}</a></li>
                <li><a href="/guider/kategori/dina-rattigheter/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.guides.rights', 'Dina rättigheter')}</a></li>
                <li><a href="/guider/lattlast/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.guides.easySwedish', 'Lätt svenska')}</a></li>
                <li><a href="/for-dig-som/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.guides.situations', 'För dig som')}</a></li>
                <li><a href="/guider/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.guides.all', 'Alla guider')}</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-semibold mb-4 text-sm">{t('landing.footer.aboutTitle')}</h4>
              <ul className="space-y-3 text-sm">
                {/* KM12 (9): prerenderad sida, därför <a href>, inte <Link> */}
                <li><a href="/om-oss/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.aboutUs')}</a></li>
                <li><a href="/sakerhet-och-avtal/" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.securityAgreements', 'Säkerhet och avtal')}</a></li>
                <li><a href="mailto:support@jobin.se" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.contact')}</a></li>
                <li><Link to="/privacy" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.privacyPolicy')}</Link></li>
                <li><Link to="/terms" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.termsOfUse')}</Link></li>
                <li><Link to="/ai-policy" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.aiPolicy', 'AI-policy')}</Link></li>
                <li><Link to="/tillganglighet" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.accessibility', 'Tillgänglighet')}</Link></li>
                <li><Link to="/driftstatus" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('driftstatus.title', 'Driftstatus')}</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-semibold mb-4 text-sm">{t('landing.footer.accountTitle')}</h4>
              <ul className="space-y-3 text-sm">
                <li><Link to="/login" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.login')}</Link></li>
                <li><Link to="/register" className="hover:text-white transition-colors inline-flex items-center min-h-[44px] py-2">{t('landing.footer.createAccount')}</Link></li>
              </ul>
            </div>
          </div>

          <div className="border-t border-stone-800 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4 text-sm">
            <p className="text-center sm:text-left">&copy; {t('landing.footer.copyright')}</p>
            <a href="mailto:support@jobin.se" className="flex items-center gap-2 hover:text-white transition-colors">
              <Mail className="w-4 h-4" />
              support@jobin.se
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
