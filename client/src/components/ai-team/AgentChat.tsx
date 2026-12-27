/**
 * Agent Chat Component
 * Chat interface with message history and streaming support
 * Refactored to use extracted hooks and components
 */

import { useState, useRef, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { useAITeamStore } from '@/stores/aiTeamStore'
import { AgentAvatar } from './AgentAvatar'
import { getAgentById } from './AgentSelector'
import { getPersonalityById } from './PersonalityDropdown'
import { agentColorClasses } from './types'
import { useAITeamContext, formatAITeamContext } from '@/hooks/useAITeamContext'
import { useAuthStore } from '@/stores/authStore'
import { supabase } from '@/lib/supabase'
import { RefreshCw, Trash2, Share2, Check, Download } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { diaryEntriesApi } from '@/services/diaryApi'
import { showToast } from '@/components/Toast'
import { callAIStream } from '@/services/aiApi'
import { useVoiceInput } from '@/hooks/useVoiceInput'
import { MikrofonUpplysning } from '@/components/tal/MikrofonUpplysning'
import { useVoiceOutput } from '@/hooks/useVoiceOutput'
import { MessageBubble } from './MessageBubble'
import { ChatInput } from './ChatInput'
import { MarkdownRenderer } from './MarkdownRenderer'
import { AIBadge } from '@/components/ai/AIBadge'
import { formatLocalDate } from '@/services/aktivitetSchema'
// RD7 (rollspelet 2026-09-27): organisationens AI-beslut visas innan hon skriver
import { useOrgAiSparr } from '@/hooks/useOrgAiSparr'
import { OrgUtanAi } from './OrgUtanAi'

export interface AgentChatHandle {
  sendMessage: (message: string) => Promise<void>
}

/** RD19: de coacher som formatAITeamContext kan ge energi och beskrivna svårigheter. */
const MAENDE_AGENTER = new Set<string>(['arbetsterapeut', 'motivationscoach'])
const MED_MAENDE_NYCKEL = 'jobin-aiteam-med-maende'

interface AgentChatProps {
  onSendMessage?: (message: string) => void
  className?: string
}

export const AgentChat = forwardRef<AgentChatHandle, AgentChatProps>(
  function AgentChat({ onSendMessage, className }, ref) {
    const { t, i18n } = useTranslation()
    const {
      selectedAgent,
      selectedPersonality,
      responseMode,
      messages,
      isLoading,
      error,
      addMessage,
      clearMessages,
      setLoading,
      setError,
      setMessages,
      pendingQuestion,
      setPendingQuestion,
    } = useAITeamStore()

    const [inputValue, setInputValue] = useState('')
    const [streamingContent, setStreamingContent] = useState('')
    const [isStreaming, setIsStreaming] = useState(false)
    const [suggestions, setSuggestions] = useState<string[]>([])
    const [shareSuccess, setShareSuccess] = useState(false)
    const [diarySuccess, setDiarySuccess] = useState<string | null>(null)
    const [taskSuccess, setTaskSuccess] = useState<string | null>(null)
    const [isExporting, setIsExporting] = useState(false)
    // RD19 (rollspelet 2026-09-27): hur deltagaren mår följer bara med om hen
    // själv väljer det. Nej från början; valet minns per enhet.
    const [medMaende, setMedMaende] = useState<boolean>(() => {
      try {
        return localStorage.getItem(MED_MAENDE_NYCKEL) === 'ja'
      } catch {
        return false
      }
    })
    const vaxlaMedMaende = (ja: boolean) => {
      setMedMaende(ja)
      try {
        localStorage.setItem(MED_MAENDE_NYCKEL, ja ? 'ja' : 'nej')
      } catch {
        /* privat läge: valet gäller bara den här stunden */
      }
    }
    const messagesEndRef = useRef<HTMLDivElement>(null)
    const abortControllerRef = useRef<AbortController | null>(null)

    const agent = getAgentById(selectedAgent)
    const personality = getPersonalityById(selectedPersonality)
    const colors = agentColorClasses[agent.color]
    const { context: userContext } = useAITeamContext()
    const { user } = useAuthStore()
    // undefined = inte hämtat (chatten visas som vanligt; servern nekar ändå),
    // null = ingen spärr, annars organisationen som stängt av AI.
    const orgSparr = useOrgAiSparr()

    // Voice input hook
    const { isRecording, isSupported: rostStods, toggleRecording } = useVoiceInput({
      onTranscript: setInputValue,
      onError: setError,
    })

    // Voice output hook
    const { isSpeaking, speak: speakMessage } = useVoiceOutput({
      onError: setError,
    })

    // Load session memory on mount and agent change
    useEffect(() => {
      if (!user?.id) return

      const loadSessionMemory = async () => {
        const { data } = await supabase
          .from('ai_team_sessions')
          .select('messages')
          .eq('user_id', user.id)
          .eq('agent_id', selectedAgent)
          .maybeSingle()

        if (data?.messages && Array.isArray(data.messages)) {
          setMessages(data.messages)
        }
      }

      loadSessionMemory()
    }, [user?.id, selectedAgent, setMessages])

    // Save session memory when messages change
    useEffect(() => {
      if (!user?.id || messages.length === 0) return

      const saveSessionMemory = async () => {
        try {
          // supabase-js KASTAR inte vid databasfel — det returnerar
          // { data, error }. Catch-blocket nedan fångar bara nätverksavbrott,
          // så ett RLS- eller kolumnfel passerade tidigare helt osynligt.
          const { error } = await supabase
            .from('ai_team_sessions')
            .upsert({
              user_id: user.id,
              agent_id: selectedAgent,
              messages: messages.slice(-30), // Keep last 30 messages
              updated_at: new Date().toISOString(),
            }, {
              onConflict: 'user_id,agent_id'
            })
          if (error) console.error('Kunde inte spara sessionsminnet:', error)
        } catch (err) {
          console.error('Failed to save session:', err)
        }
      }

      // Debounce save
      const timeout = setTimeout(saveSessionMemory, 1000)
      return () => clearTimeout(timeout)
    }, [user?.id, selectedAgent, messages])

    // Följ med nedåt när ett svar kommer — men bara efter att användaren själv
    // skrivit något. scrollIntoView rullar varje scrollbar förälder, också
    // fönstret: när sparade meddelanden laddades in vid sidbytet drog den hela
    // sidan 1 500 px ned på mobil, förbi rubriken och agentvalet
    // (mobilgenomgången 2026-10-10).
    const harSkrivit = useRef(false)
    useEffect(() => {
      if (!harSkrivit.current) return
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, [messages, streamingContent])

    // Cleanup abort controller on unmount to prevent state updates on unmounted component
    useEffect(() => {
      return () => {
        if (abortControllerRef.current) {
          abortControllerRef.current.abort()
        }
      }
    }, [])

    // Abort streaming when agent changes to prevent race conditions
    useEffect(() => {
      // Abort any ongoing streaming when switching agents
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
      // Reset streaming state
      setIsStreaming(false)
      setStreamingContent('')
      setSuggestions([])
    }, [selectedAgent])

    const sendMessage = useCallback(async (messageText?: string) => {
      const text = messageText || inputValue.trim()
      if (!text || isLoading || isStreaming) return
      // RD7: snabbfunktioner och fokusguiden anropar via ref — inte heller de
      // ska skicka något när organisationen sagt nej.
      if (orgSparr) return
      harSkrivit.current = true

      // Set loading state immediately to prevent double-send
      setLoading(true)
      setIsStreaming(true)
      setStreamingContent('')
      setError(null)

      // Clear input
      setInputValue('')

      // Add user message
      addMessage({
        role: 'user',
        content: text,
        agentId: selectedAgent,
        personalityId: selectedPersonality,
      })

      // Notify parent if callback provided
      onSendMessage?.(text)

      try {
        // Bara DATA om användaren skickas till servern — agent-systemprompt
        // och personlighet är hårdkodade serverside (security 2026-05-09).
        const userDataContext = formatAITeamContext(userContext, selectedAgent, { medMaende })

        // Create abort controller for cancellation
        abortControllerRef.current = new AbortController()

        // B15 (2026-08-05): den här komponenten gjorde tidigare ett eget rått
        // anrop till AI-endpointen och gick därmed förbi PII-saneringen i
        // aiApi — personnummer i chatten och i `historik` skickades osaniterade
        // till OpenRouter (USA). All trafik ut till AI-endpointen ska gå via
        // aiApi-lagret. Lägg aldrig tillbaka ett eget fetch här; en källvakt i
        // AgentChat.pii.test.tsx fäller det.
        const fullContent = await callAIStream(
          'ai-team-chat',
          {
            meddelande: text,
            agentTyp: selectedAgent,
            personlighet: selectedPersonality,
            responsLage: responseMode,
            // AIX25: chattens språkgren (en/sv) var död eftersom språket aldrig
            // skickades; Lätt svenska läggs på i aiApi.prepareAiRequest.
            sprak: i18n.language,
            // Skicka bara DATA om användaren — agent + personlighet
            // material:as serverside (security 2026-05-09).
            userDataContext,
            historik: messages.slice(-10).map((m) => ({
              roll: m.role === 'user' ? 'användare' : 'assistent',
              innehall: m.content,
            })),
          },
          {
            onChunk: (_chunk, full) => setStreamingContent(full),
            onSuggestions: setSuggestions,
            signal: abortControllerRef.current.signal,
          }
        )

        // Add final message
        if (fullContent) {
          addMessage({
            role: 'assistant',
            content: fullContent,
            agentId: selectedAgent,
            personalityId: selectedPersonality,
          })
        } else {
          setError(t('aiTeam.error.noResponse'))
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError(err instanceof Error ? err.message : t('aiTeam.error.generic'))
        }
      } finally {
        setLoading(false)
        setIsStreaming(false)
        setStreamingContent('')
        abortControllerRef.current = null
      }
    }, [
      i18n.language,
      orgSparr,
      medMaende,
      inputValue,
      isLoading,
      isStreaming,
      selectedAgent,
      selectedPersonality,
      responseMode,
      messages,
      userContext,
      t,
      addMessage,
      onSendMessage,
      setLoading,
      setError,
    ])

    // Save message to diary.
    //
    // 2026-09-22: två fel samtidigt. (1) Ett nekat insert (diary_entries kräver
    // hälsosamtycke på varje rad, se diaryApi.skapa) gav ingen reaktion alls —
    // knappen såg ut att inte göra något. (2) Även när det GICK markerades
    // aldrig bubblan som sparad: `diarySuccess` sattes till dagboksradens id
    // men jämfördes mot meddelandets id. Nu bär anropet meddelandets id.
    const handleSaveToDiary = useCallback(async (messageId: string, content: string) => {
      try {
        const utfall = await diaryEntriesApi.skapa({
          title: `${t(agent.nameKey)} - AI Team`,
          content: content,
          mood: null,
          energy_level: null,
          tags: ['ai-team', selectedAgent],
          word_count: content.split(/\s+/).filter(w => w).length,
          entry_date: formatLocalDate(new Date()),
          entry_type: 'reflection',
          is_favorite: false,
        })
        if (utfall.ok) {
          setDiarySuccess(messageId)
          setTimeout(() => setDiarySuccess(null), 3000)
          return
        }
        showToast.error(
          t('aiTeam.chat.diarySaveErrorTitle'),
          utfall.orsak === 'samtycke'
            ? t('aiTeam.chat.diarySaveConsentMessage')
            : t('aiTeam.chat.diarySaveErrorMessage')
        )
      } catch (err) {
        console.error('Failed to save to diary:', err)
        showToast.error(t('aiTeam.chat.diarySaveErrorTitle'), t('aiTeam.chat.diarySaveErrorMessage'))
      }
    }, [t, agent.nameKey, selectedAgent])

    // Share conversation with consultant
    const handleShareWithConsultant = useCallback(async () => {
      if (messages.length === 0) return

      try {
        // Create a summary of the conversation
        const conversationSummary = messages.map(m =>
          `${m.role === 'user' ? 'Deltagare' : t(agent.nameKey)}: ${m.content}`
        ).join('\n\n---\n\n')

        // Save as a shared note/resource
        const { error } = await supabase
          .from('shared_resources')
          .insert({
            user_id: user?.id,
            resource_type: 'ai_conversation',
            title: `AI Team: ${t(agent.nameKey)} - ${new Date().toLocaleDateString('sv-SE')}`,
            content: conversationSummary,
            metadata: {
              agent: selectedAgent,
              personality: selectedPersonality,
              messageCount: messages.length,
            },
          })

        if (!error) {
          setShareSuccess(true)
          setTimeout(() => setShareSuccess(false), 3000)
        }
      } catch (err) {
        console.error('Failed to share:', err)
      }
    }, [messages, t, agent.nameKey, user?.id, selectedAgent, selectedPersonality])

    // Handle suggestion click
    const handleSuggestionClick = useCallback((suggestion: string) => {
      setSuggestions([])
      sendMessage(suggestion)
    }, [sendMessage])

    // Create calendar task from message
    const handleCreateTask = useCallback(async (content: string) => {
      try {
        // Extract a task title from the first line or first 50 chars
        const title = content.split('\n')[0].slice(0, 50) + (content.length > 50 ? '...' : '')

        // H20 (2026-08-12): kolumnerna nedan rättade mot prod-schemat
        // (information_schema.columns för calendar_events). Insertet
        // skickade tidigare event_type/start_time/status/is_all_day/metadata
        // — inga av dem finns i tabellen — och saknade det NOT NULL-fältet
        // `date`. Insertet kunde alltså strukturellt aldrig lyckas; felet
        // svaldes tyst av `if (!error)`.
        const { error } = await supabase
          .from('calendar_events')
          .insert({
            user_id: user?.id,
            title: `AI Team: ${title}`,
            description: content,
            date: formatLocalDate(new Date()),
            type: 'task',
          })

        if (error) {
          console.error('Failed to create task:', error)
          showToast.error(
            t('aiTeam.chat.taskCreateErrorTitle', 'Kunde inte skapa uppgiften'),
            t('aiTeam.chat.taskCreateErrorMessage', 'Uppgiften kunde inte sparas i kalendern. Försök igen.')
          )
          return
        }

        setTaskSuccess(content.slice(0, 20))
        setTimeout(() => setTaskSuccess(null), 3000)
      } catch (err) {
        console.error('Failed to create task:', err)
        showToast.error(
          t('aiTeam.chat.taskCreateErrorTitle', 'Kunde inte skapa uppgiften'),
          t('aiTeam.chat.taskCreateErrorMessage', 'Uppgiften kunde inte sparas i kalendern. Försök igen.')
        )
      }
    }, [user?.id, t])

    // Export conversation to PDF
    const handleExportPDF = useCallback(async () => {
      if (messages.length === 0) return
      setIsExporting(true)

      try {
        // Dynamic import for PDF generation
        const { jsPDF } = await import('jspdf')
        const doc = new jsPDF()

        const title = `${t(agent.nameKey)} - ${new Date().toLocaleDateString('sv-SE')}`
        doc.setFontSize(18)
        doc.text(title, 20, 20)

        doc.setFontSize(12)
        let yPos = 35
        const pageHeight = doc.internal.pageSize.height
        const margin = 20
        const lineHeight = 7
        const maxWidth = 170

        for (const msg of messages) {
          const role = msg.role === 'user' ? t('aiTeam.you') : t(agent.nameKey)
          const prefix = `${role}:`

          // Add new page if needed
          if (yPos > pageHeight - 30) {
            doc.addPage()
            yPos = 20
          }

          // Role label
          doc.setFont('helvetica', 'bold')
          doc.text(prefix, margin, yPos)
          yPos += lineHeight

          // Message content
          doc.setFont('helvetica', 'normal')
          const lines = doc.splitTextToSize(msg.content, maxWidth)
          for (const line of lines) {
            if (yPos > pageHeight - 20) {
              doc.addPage()
              yPos = 20
            }
            doc.text(line, margin, yPos)
            yPos += lineHeight
          }
          yPos += 5 // Space between messages
        }

        doc.save(`ai-team-${selectedAgent}-${Date.now()}.pdf`)
      } catch (err) {
        console.error('Failed to export PDF:', err)
        setError(t('aiTeam.export.failed'))
      } finally {
        setIsExporting(false)
      }
    }, [messages, t, agent.nameKey, selectedAgent, setError])

    /**
     * Fråga som fokuslägets guide lämnat.
     *
     * Guiden samlade in en fråga och kastade den — den skickades aldrig
     * någonstans, och sista steget sa ändå att samtalet var igång. Nu sätter
     * guiden `pendingQuestion`, och den plockas upp här. Normalvyn är
     * monterad hela tiden (FokusVäxel döljer den, avmonterar den inte), så
     * svaret finns på plats när användaren lämnar fokusläget.
     */
    useEffect(() => {
      if (!pendingQuestion || isLoading) return
      setPendingQuestion(null)
      void sendMessage(pendingQuestion)
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pendingQuestion, isLoading])

    useImperativeHandle(ref, () => ({
      sendMessage: async (message: string) => {
        await sendMessage(message)
      }
    }), [sendMessage])

    // RD7: organisationen har sagt nej. Ingen samtyckesfråga (det är inte hennes
    // samtycke som saknas) och inget skrivfält som aldrig kan lyckas.
    if (orgSparr) {
      return (
        <div className={cn('flex flex-col h-full', className)}>
          <OrgUtanAi orgName={orgSparr.org_name || t('aiTeam.orgAv.dinOrganisation', 'Din organisation')} />
        </div>
      )
    }

    return (
      <div className={cn('flex flex-col h-full', className)}>
        {/* Chat Header */}
        <div className={cn(
          'flex items-center justify-between p-4',
          'border-b border-stone-200 dark:border-stone-700'
        )}>
          <div className="flex items-center gap-3">
            <AgentAvatar agentId={selectedAgent} color={agent.color} size="md" />
            <div>
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                {t(agent.nameKey)}
                <AIBadge variant="inline" label={t('aiTeam.aiBadge', 'AI-coach')} />
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {t(personality.nameKey)}
              </p>
            </div>
          </div>
          {messages.length > 0 && (
            <div className="flex items-center gap-1 sm:gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleExportPDF}
                disabled={isExporting}
                leftIcon={isExporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                aria-label={t('aiTeam.export.toPdf')}
              >
                <span className="hidden sm:inline">PDF</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleShareWithConsultant}
                leftIcon={shareSuccess ? <Check className="w-4 h-4 text-green-500" /> : <Share2 className="w-4 h-4" />}
                aria-label={t('aiTeam.shareWithConsultant')}
              >
                <span className="hidden sm:inline">
                  {shareSuccess ? t('aiTeam.shared') : t('aiTeam.share')}
                </span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearMessages}
                leftIcon={<Trash2 className="w-4 h-4" />}
                aria-label={t('aiTeam.clearChat')}
              >
                <span className="hidden sm:inline">{t('aiTeam.clearChat')}</span>
              </Button>
            </div>
          )}
        </div>

        {/* Messages */}
        <div
          className="flex-1 overflow-y-auto p-4 space-y-4"
          role="log"
          aria-live="polite"
          /* WCAG 4.1.3. Utan `aria-busy` köar skärmläsaren en annonsering per
             strömmad token — användaren hör ordbrottstycken i följd i stället
             för ett svar. Själva förhandsvisningen ligger dessutom i en egen
             `aria-live="off"` nedan; det är den färdiga bubblan som ska läsas. */
          aria-busy={isLoading || isStreaming}
          aria-label={t('aiTeam.chatHistory')}
        >
          {messages.length === 0 ? (
            <EmptyState agent={agent} onQuickAction={sendMessage} />
          ) : (
            messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                agentColor={agent.color}
                onSaveToDiary={(content) => { void handleSaveToDiary(message.id, content) }}
                diarySaved={diarySuccess === message.id}
                onSpeak={speakMessage}
                isSpeaking={isSpeaking}
                onCreateTask={handleCreateTask}
                taskCreated={taskSuccess === message.content.slice(0, 20)}
              />
            ))
          )}

          {/* Streaming response */}
          {isStreaming && streamingContent && (
            <div className="flex items-start gap-3" aria-live="off">
              <div className={cn(
                'w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0',
                colors.bgLight
              )}>
                <span className={cn('text-sm', colors.text)} aria-hidden="true">AI</span>
              </div>
              <div className={cn(
                'max-w-[80%] px-4 py-3 rounded-xl',
                'bg-stone-100 dark:bg-stone-800',
                'text-stone-900 dark:text-stone-100'
              )}>
                <MarkdownRenderer content={streamingContent} />
                <span className="inline-block w-2 h-4 ml-1 bg-current animate-pulse" />
              </div>
            </div>
          )}

          {/* Loading indicator (before streaming starts) */}
          {isLoading && !streamingContent && (
            <div
              className={cn('flex items-start gap-3 animate-pulse')}
              role="status"
              aria-label={t('aiTeam.thinking')}
            >
              <AgentAvatar agentId={selectedAgent} color={agent.color} size="sm" />
              <div className={cn(
                'px-4 py-3 rounded-xl',
                colors.bgLight,
                colors.border,
                'border'
              )}>
                <div className="flex items-center gap-3">
                  {/* Typing dots animation */}
                  <div className="flex items-center gap-1">
                    <span className={cn('w-2 h-2 rounded-full animate-bounce', colors.bg)} style={{ animationDelay: '0ms' }} />
                    <span className={cn('w-2 h-2 rounded-full animate-bounce', colors.bg)} style={{ animationDelay: '150ms' }} />
                    <span className={cn('w-2 h-2 rounded-full animate-bounce', colors.bg)} style={{ animationDelay: '300ms' }} />
                  </div>
                  <span className={cn('text-sm', colors.text)}>
                    {t('aiTeam.thinking')}
                  </span>
                </div>
              </div>
            </div>
          )}

          {error && (
            <Card
              className="p-4 bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800"
              role="alert"
              aria-live="assertive"
            >
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            </Card>
          )}

          {/* Suggested follow-up questions */}
          {suggestions.length > 0 && !isLoading && (
            <div className="flex flex-wrap gap-2 pt-2">
              <span className="text-xs text-stone-500 dark:text-stone-400 w-full mb-1">
                {t('aiTeam.suggestedQuestions')}
              </span>
              {suggestions.map((suggestion, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSuggestionClick(suggestion)}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-xs',
                    'bg-stone-100 dark:bg-stone-800',
                    'border border-stone-200 dark:border-stone-700',
                    'text-stone-700 dark:text-stone-300',
                    'hover:bg-stone-200 dark:hover:bg-stone-700',
                    'transition-colors'
                  )}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* RD19: ett eget val för de två coacher som kan använda måendet */}
        {MAENDE_AGENTER.has(selectedAgent) && (
          <label className="flex items-start gap-2 px-4 pt-2 text-sm text-stone-700 dark:text-stone-300">
            <input
              type="checkbox"
              checked={medMaende}
              onChange={(e) => vaxlaMedMaende(e.target.checked)}
              className="mt-1 h-4 w-4 flex-shrink-0 accent-[var(--c-solid)]"
            />
            <span>
              {t('aiTeam.maende.val', 'Låt coachen veta hur jag mår')}
              <span className="block text-xs text-stone-600 dark:text-stone-400">
                {t('aiTeam.maende.forklaring', 'Då får coachen veta din energinivå och det du själv skrivit som svårt i profilen, så att svaren passar dig bättre. Utan kryss får coachen inte veta det.')}
              </span>
            </span>
          </label>
        )}

        {rostStods && <MikrofonUpplysning id="aiteam-mikrofon-info" className="px-4 pt-2" />}

        {/* Input */}
        <ChatInput
          value={inputValue}
          onChange={setInputValue}
          onSend={() => sendMessage()}
          onToggleRecording={toggleRecording}
          isLoading={isLoading}
          isRecording={isRecording}
        />
      </div>
    )
  }
)

// Empty state component with welcoming message
interface EmptyStateProps {
  agent: ReturnType<typeof getAgentById>
  onQuickAction?: (prompt: string) => void
}

function EmptyState({ agent, onQuickAction }: EmptyStateProps) {
  const { t } = useTranslation()
  const colors = agentColorClasses[agent.color]

  // Get first 3 quick actions from the agent
  const quickActions = agent.quickActions?.slice(0, 3) || []

  return (
    <div className="flex flex-col items-center justify-center h-full text-center p-4 sm:p-8">
      <AgentAvatar agentId={agent.id} color={agent.color} size="xl" />
      <h3 className="mt-4 text-lg font-semibold text-stone-900 dark:text-stone-100">
        {t(agent.nameKey)}
      </h3>

      {/* Welcome speech bubble */}
      <div className={cn(
        'mt-4 px-4 py-3 rounded-2xl max-w-sm',
        'bg-stone-100 dark:bg-stone-800',
        'border border-stone-200 dark:border-stone-700'
      )}>
        <p className="text-sm text-stone-700 dark:text-stone-300">
          {t('aiTeam.welcomeMessage', { agent: t(agent.nameKey) })}
        </p>
      </div>

      <p className="mt-4 text-sm text-stone-500 dark:text-stone-400 max-w-sm">
        {t(agent.descriptionKey)}
      </p>

      {/* Quick action suggestions */}
      {quickActions.length > 0 && onQuickAction && (
        <div className="mt-6 w-full max-w-sm">
          <p className="text-xs text-stone-400 dark:text-stone-400 mb-2">
            {t('aiTeam.tryAsking')}
          </p>
          <div className="flex flex-col gap-2">
            {quickActions.map((action) => (
              <button
                key={action.id}
                onClick={() => onQuickAction(action.prompt)}
                className={cn(
                  'w-full px-3 py-2 rounded-lg text-left text-sm',
                  'bg-stone-50 dark:bg-stone-800/50',
                  'border border-stone-200 dark:border-stone-700',
                  'hover:border-stone-300 dark:hover:border-stone-600',
                  'hover:bg-white dark:hover:bg-stone-800',
                  'text-stone-700 dark:text-stone-300',
                  'transition-colors',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-solid)]'
                )}
              >
                {t(action.labelKey)}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className={cn('mt-6 text-xs', colors.text)}>
        {t('aiTeam.startChatHint')}
      </p>
    </div>
  )
}

export default AgentChat
