import type { ComponentType, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  Bot,
  Brain,
  Shield,
  Eye,
  Lock,
  HelpCircle,
  Mail,
  CheckCircle,
  XCircle,
  Scale,
  Database
} from '@/components/ui/icons'

// Lift ut subkomponenter ur AiPolicy() — react-hooks/static-components.
function Section({ icon: Icon, title, children }: { icon: ComponentType<{ className?: string }>; title: string; children: ReactNode }) {
  return (
    <section className="scroll-mt-8">
      <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-4 flex items-center gap-3">
        <Icon className="w-5 h-5 text-[var(--c-text)] dark:text-[var(--c-text)]" />
        {title}
      </h2>
      {children}
    </section>
  )
}

function ListItem({ icon: Icon, title, desc, positive = true }: { icon?: ComponentType<{ className?: string }>; title?: string; desc: string; positive?: boolean }) {
  return (
    <li className="flex items-start gap-3 text-gray-600 dark:text-gray-300">
      {Icon ? (
        <Icon className={`w-5 h-5 mt-0.5 flex-shrink-0 ${positive ? 'text-green-500 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`} />
      ) : (
        <span className="w-1.5 h-1.5 bg-[var(--c-solid)] dark:bg-[var(--c-solid)] rounded-full mt-2 flex-shrink-0" />
      )}
      <span>
        {title && <strong className="text-gray-800 dark:text-gray-100">{title}</strong>} {desc}
      </span>
    </li>
  )
}

export default function AiPolicy() {
  const { t, i18n } = useTranslation()
  const isEnglish = i18n.language === 'en'

  const formatDate = () => {
    const locale = isEnglish ? 'en-US' : 'sv-SE'
    return new Date('2026-12-27').toLocaleDateString(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-900 page-transition">
      {/* Header */}
      <nav className="bg-white dark:bg-stone-800 border-b border-stone-200 dark:border-stone-700 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link to="/" className="flex items-center gap-3">
              <div className="w-10 h-10 bg-[var(--c-solid)] rounded-xl flex items-center justify-center text-white font-bold text-xl">
                J
              </div>
              <span className="text-xl font-bold text-[var(--c-text)] dark:text-[var(--c-text)]">Jobin</span>
            </Link>
            <Link
              to="/"
              className="flex items-center gap-2 text-gray-600 dark:text-gray-300 hover:text-[var(--c-text)] dark:hover:text-[var(--c-text)] font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {t('aiPolicy.backToHome')}
            </Link>
          </div>
        </div>
      </nav>

      {/* Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="text-center mb-12">
          <div className="w-16 h-16 bg-[var(--c-accent)]/40 dark:bg-[var(--c-bg)]/40 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Bot className="w-8 h-8 text-[var(--c-text)] dark:text-[var(--c-text)]" />
          </div>
          <h1 className="text-3xl lg:text-4xl font-bold text-gray-800 dark:text-gray-100 mb-4">{t('aiPolicy.title')}</h1>
          <p className="text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">{t('aiPolicy.subtitle')}</p>
        </div>

        <div className="bg-white dark:bg-stone-800 rounded-2xl shadow-sm border border-stone-200 dark:border-stone-700 p-8 lg:p-12 space-y-10">
          {/* Introduction */}
          <Section icon={Eye} title={t('aiPolicy.intro.title')}>
            <p className="text-gray-600 dark:text-gray-300 leading-relaxed">{t('aiPolicy.intro.text')}</p>
          </Section>

          {/* AI Models */}
          <Section icon={Brain} title={t('aiPolicy.models.title')}>
            <p className="text-gray-600 dark:text-gray-300 leading-relaxed mb-4">{t('aiPolicy.models.intro')}</p>
            <div className="bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/20 rounded-xl p-6 border border-[var(--c-accent)]/40 dark:border-[var(--c-accent)]/50 mb-4">
              <h3 className="font-bold text-[var(--c-text)] dark:text-[var(--c-text)] text-lg mb-3">{t('aiPolicy.models.openai')}</h3>
              <p className="text-[var(--c-text)] dark:text-[var(--c-text)] mb-4">{t('aiPolicy.models.openaiDesc')}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="font-medium text-[var(--c-text)] dark:text-[var(--c-text)]">{t('aiPolicy.models.provider')}</span>
                  <p className="text-[var(--c-text)] dark:text-[var(--c-text)]">OpenRouter Inc.</p>
                </div>
                <div>
                  <span className="font-medium text-[var(--c-text)] dark:text-[var(--c-text)]">{t('aiPolicy.models.purpose')}</span>
                  <p className="text-[var(--c-text)] dark:text-[var(--c-text)]">
                    {isEnglish ? 'CV, cover letters, the AI team and other AI features' : 'CV, brev, AI-teamet och andra AI-funktioner'}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-[var(--c-text)] dark:text-[var(--c-text)]">{t('aiPolicy.models.location')}</span>
                  <p className="text-[var(--c-text)] dark:text-[var(--c-text)]">
                    {isEnglish
                      ? 'First Amazon Bedrock in Ireland (EU). OpenRouter, which passes the request on, is in the USA — the legal transfer basis is still being finalized (not yet the EU-US Data Privacy Framework)'
                      : 'I första hand Amazon Bedrock i Irland (EU). OpenRouter, som förmedlar anropet, finns i USA — överföringsgrunden är ännu inte fastställd (inte EU-US Data Privacy Framework)'}
                  </p>
                </div>
              </div>
            </div>
            <div className="bg-[var(--c-bg)] dark:bg-[var(--c-bg)]/20 rounded-xl p-6 border border-[var(--c-accent)]/40 dark:border-[var(--c-accent)]/50">
              <h3 className="font-bold text-[var(--c-text)] dark:text-[var(--c-text)] text-lg mb-3">
                {isEnglish ? 'Perplexity (via OpenRouter, model: sonar)' : 'Perplexity (via OpenRouter, modell: sonar)'}
              </h3>
              <p className="text-[var(--c-text)] dark:text-[var(--c-text)] mb-4">
                {isEnglish
                  ? 'Used by the career assistant, commute planner, company search, company analysis and industry radar. Perplexity runs a web search on the text you enter — the commute planner sends your home address as part of that search. Accounts that belong to an organisation never use Perplexity.'
                  : 'Används av karriärassistenten, pendlingsplaneraren, företagssökningen, företagsanalysen och branschradarn. Perplexity gör en websökning på det du skriver in — pendlingsplaneraren skickar din hemadress som en del av den sökningen. Konton som tillhör en organisation använder aldrig Perplexity.'}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="font-medium text-[var(--c-text)] dark:text-[var(--c-text)]">{t('aiPolicy.models.provider')}</span>
                  <p className="text-[var(--c-text)] dark:text-[var(--c-text)]">Perplexity AI, Inc. (via OpenRouter)</p>
                </div>
                <div>
                  <span className="font-medium text-[var(--c-text)] dark:text-[var(--c-text)]">{t('aiPolicy.models.purpose')}</span>
                  <p className="text-[var(--c-text)] dark:text-[var(--c-text)]">
                    {isEnglish
                      ? 'Career assistant, commute planner, company search & analysis, industry radar'
                      : 'Karriärassistent, pendlingsplanerare, företagssök/-analys, branschradar'}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-[var(--c-text)] dark:text-[var(--c-text)]">{t('aiPolicy.models.location')}</span>
                  <p className="text-[var(--c-text)] dark:text-[var(--c-text)]">
                    {isEnglish
                      ? 'USA — same open transfer basis as above'
                      : 'USA — samma olösta överföringsgrund som ovan'}
                  </p>
                </div>
              </div>
            </div>
          </Section>

          {/* Data Flow */}
          <Section icon={Database} title={t('aiPolicy.dataFlow.title')}>
            <p className="text-gray-600 dark:text-gray-300 leading-relaxed mb-4">{t('aiPolicy.dataFlow.intro')}</p>

            <div className="space-y-4">
              <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4 border border-green-100 dark:border-green-800">
                <h4 className="font-semibold text-green-800 dark:text-green-200 mb-2">{t('aiPolicy.dataFlow.cv')}</h4>
                <p className="text-green-700 dark:text-green-300 text-sm">{t('aiPolicy.dataFlow.cvData')}</p>
              </div>
              <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4 border border-green-100 dark:border-green-800">
                <h4 className="font-semibold text-green-800 dark:text-green-200 mb-2">{t('aiPolicy.dataFlow.coverLetter')}</h4>
                <p className="text-green-700 dark:text-green-300 text-sm">{t('aiPolicy.dataFlow.coverLetterData')}</p>
              </div>
              <div className="bg-red-50 dark:bg-red-900/20 rounded-xl p-4 border border-red-100 dark:border-red-800">
                <h4 className="font-semibold text-red-800 dark:text-red-200 mb-2">{t('aiPolicy.dataFlow.notSent')}</h4>
                <p className="text-red-700 dark:text-red-300 text-sm">{t('aiPolicy.dataFlow.notSentList')}</p>
              </div>
            </div>
          </Section>

          {/* User Control */}
          <Section icon={Shield} title={t('aiPolicy.userControl.title')}>
            <p className="text-gray-600 dark:text-gray-300 leading-relaxed mb-4">{t('aiPolicy.userControl.intro')}</p>
            <ul className="space-y-3">
              <ListItem icon={CheckCircle} title={t('aiPolicy.userControl.consent')} desc={t('aiPolicy.userControl.consentDesc')} />
              <ListItem icon={CheckCircle} title={t('aiPolicy.userControl.review')} desc={t('aiPolicy.userControl.reviewDesc')} />
              <ListItem icon={CheckCircle} title={t('aiPolicy.userControl.withdraw')} desc={t('aiPolicy.userControl.withdrawDesc')} />
              <ListItem icon={CheckCircle} title={t('aiPolicy.userControl.delete')} desc={t('aiPolicy.userControl.deleteDesc')} />
            </ul>
          </Section>

          {/* No Decisions */}
          <div className="bg-amber-50 dark:bg-amber-900/20 border-2 border-amber-200 dark:border-amber-800 rounded-xl p-6">
            <h2 className="text-xl font-bold text-amber-800 dark:text-amber-200 mb-3 flex items-center gap-3">
              <XCircle className="w-6 h-6" />
              {t('aiPolicy.noDecisions.title')}
            </h2>
            <p className="text-amber-700 dark:text-amber-300 leading-relaxed">{t('aiPolicy.noDecisions.text')}</p>
          </div>

          {/* Security */}
          <Section icon={Lock} title={t('aiPolicy.security.title')}>
            <p className="text-gray-600 dark:text-gray-300 leading-relaxed mb-4">{t('aiPolicy.security.intro')}</p>
            <ul className="space-y-2">
              <ListItem desc={t('aiPolicy.security.encryption')} />
              <ListItem desc={t('aiPolicy.security.minimize')} />
              <ListItem desc={t('aiPolicy.security.noTraining')} />
              <ListItem desc={t('aiPolicy.security.logs')} />
            </ul>
          </Section>

          {/* Compliance */}
          <Section icon={Scale} title={t('aiPolicy.compliance.title')}>
            <div className="space-y-4">
              <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 border border-blue-100 dark:border-blue-800">
                <h4 className="font-semibold text-blue-800 dark:text-blue-200">{t('aiPolicy.compliance.aiAct')}</h4>
                <p className="text-blue-700 dark:text-blue-300 text-sm mt-1">{t('aiPolicy.compliance.aiActDesc')}</p>
              </div>
              <div className="bg-indigo-50 dark:bg-indigo-900/20 rounded-xl p-4 border border-indigo-100 dark:border-indigo-800">
                <h4 className="font-semibold text-indigo-800 dark:text-indigo-200">{t('aiPolicy.compliance.gdpr')}</h4>
                <p className="text-indigo-700 dark:text-indigo-300 text-sm mt-1">{t('aiPolicy.compliance.gdprDesc')}</p>
              </div>
              <div className="bg-purple-50 dark:bg-purple-900/20 rounded-xl p-4 border border-purple-100 dark:border-purple-800">
                <h4 className="font-semibold text-purple-800 dark:text-purple-200">{t('aiPolicy.compliance.dataAct')}</h4>
                <p className="text-purple-700 dark:text-purple-300 text-sm mt-1">{t('aiPolicy.compliance.dataActDesc')}</p>
              </div>
            </div>
          </Section>

          {/* FAQ */}
          <Section icon={HelpCircle} title={t('aiPolicy.questions.title')}>
            <div className="space-y-4">
              <div className="border-b border-stone-100 dark:border-stone-700 pb-4">
                <h4 className="font-semibold text-gray-800 dark:text-gray-100">{t('aiPolicy.questions.q1')}</h4>
                <p className="text-gray-600 dark:text-gray-300 text-sm mt-1">{t('aiPolicy.questions.a1')}</p>
              </div>
              <div className="border-b border-stone-100 dark:border-stone-700 pb-4">
                <h4 className="font-semibold text-gray-800 dark:text-gray-100">{t('aiPolicy.questions.q2')}</h4>
                <p className="text-gray-600 dark:text-gray-300 text-sm mt-1">{t('aiPolicy.questions.a2')}</p>
              </div>
              <div>
                <h4 className="font-semibold text-gray-800 dark:text-gray-100">{t('aiPolicy.questions.q3')}</h4>
                <p className="text-gray-600 dark:text-gray-300 text-sm mt-1">{t('aiPolicy.questions.a3')}</p>
              </div>
            </div>
          </Section>

          {/* Contact */}
          <Section icon={Mail} title={t('aiPolicy.contact.title')}>
            <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
              {t('aiPolicy.contact.text')}{' '}
              <a href="mailto:privacy@jobin.se" className="text-[var(--c-text)] dark:text-[var(--c-text)] hover:underline">
                privacy@jobin.se
              </a>
            </p>
          </Section>

          <div className="border-t border-stone-200 dark:border-stone-700 pt-8">
            <p className="text-sm text-gray-600 dark:text-gray-400">
              {t('aiPolicy.lastUpdated')} {formatDate()}
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      {/* text-stone-300 (inte 400): axe flaggade kontrasten mot stone-900 (WCAG AA) */}
      <footer className="bg-stone-900 dark:bg-stone-950 text-stone-300 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-sm">&copy; {t('aiPolicy.copyright')}</p>
        </div>
      </footer>
    </div>
  )
}
