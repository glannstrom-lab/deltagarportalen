import { useState, useEffect, useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Play, Pause, Volume2, VolumeX } from '@/components/ui/icons'
import { hittaKlipp } from '@/data/upplasningar'
import { narAnnatLjudStartar, taOverLjudet } from '@/lib/ettLjud'

interface TextToSpeechProps {
  text: string
  /** Textens språk — inte gränssnittets. En oöversatt artikel i engelskt läge är svensk. */
  sprak?: 'sv' | 'en'
  /** Nyckel i data/upplasningar.ts. Finns ett aktuellt klipp spelas det i stället. */
  klipp?: string
  /** Källtexten klippets hash räknades på, om den skiljer sig från `text`. */
  kalla?: string
}

export default function TextToSpeech({ text, sprak, klipp, kalla }: TextToSpeechProps) {
  // SK3 (skarpt test 2026-09-28): knapparna var hårdkodad svenska, och rösten läste alltid
  // sv-SE — även en engelsk artikel för en engelsk läsare.
  const { t, i18n } = useTranslation()
  const textSprak = sprak ?? (i18n.language?.startsWith('en') ? 'en' : 'sv')
  const rostSprak = textSprak === 'en' ? 'en-GB' : 'sv-SE'
  const [isPlaying, setIsPlaying] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  // Ett handtag till en extern webbläsar-API-instans — påverkar aldrig vad
  // som renderas, så en ref (inte state) är rätt lager. En useState hade satt
  // objektet i en effekt utan att komponenten någonsin läser värdet i JSX.
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [ljudAgare] = useState(() => ({}))
  const [isSupported] = useState(() => 'speechSynthesis' in window)
  // Filen som inte gick att spela. Då tar webbläsarens röst över.
  const [trasigFil, setTrasigFil] = useState<string | null>(null)

  // Bara svenska klipp finns. Ändrad text ger ingen träff.
  const traff = klipp && textSprak === 'sv' ? hittaKlipp(klipp, kalla ?? text) : null
  const fil = traff && traff.fil !== trasigFil ? traff.fil : null

  useEffect(() => {
    if (!isSupported) return

    const u = new SpeechSynthesisUtterance(text)
    u.lang = rostSprak
    u.rate = 0.9
    u.pitch = 1

    u.onend = () => {
      setIsPlaying(false)
      setIsPaused(false)
    }

    u.onpause = () => setIsPaused(true)
    u.onresume = () => setIsPaused(false)

    utteranceRef.current = u

    return () => {
      window.speechSynthesis.cancel()
    }
  }, [text, isSupported, rostSprak])

  // Ljudet ska inte fortsätta när man lämnar sidan.
  useEffect(() => {
    const ljud = audioRef.current
    return () => ljud?.pause()
  }, [fil])

  const nollstall = useCallback(() => {
    setIsPlaying(false)
    setIsPaused(false)
  }, [])

  const klippMisslyckades = useCallback(() => {
    setTrasigFil(fil)
    nollstall()
  }, [fil, nollstall])

  // Startar rådgivarens röst pausar vi. Läsaren fortsätter där hen var.
  useEffect(() => {
    if (!isPlaying || isPaused) return
    return narAnnatLjudStartar(ljudAgare, () => {
      if (fil) audioRef.current?.pause()
      else window.speechSynthesis.pause()
      setIsPaused(true)
    })
  }, [isPlaying, isPaused, fil, ljudAgare])

  const togglePlay = useCallback(() => {
    const ljud = fil ? audioRef.current : null
    const utterance = utteranceRef.current
    if (!ljud && !utterance) return

    if (isPlaying && !isPaused) {
      if (ljud) ljud.pause()
      else window.speechSynthesis.pause()
      setIsPaused(true)
      return
    }

    taOverLjudet(ljudAgare)
    if (ljud) {
      if (isSupported) window.speechSynthesis.cancel()
      ljud.play()?.catch(klippMisslyckades)
    } else if (isPaused) {
      window.speechSynthesis.resume()
    } else {
      window.speechSynthesis.cancel()
      window.speechSynthesis.speak(utterance!)
    }
    setIsPlaying(true)
    setIsPaused(false)
  }, [fil, isPlaying, isPaused, isSupported, klippMisslyckades, ljudAgare])

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
    }
    if (isSupported) window.speechSynthesis.cancel()
    nollstall()
  }, [isSupported, nollstall])

  if (!isSupported && !traff) return null

  if (!isSupported && !fil) {
    return (
      <p role="status" className="text-sm text-stone-700 dark:text-stone-200">
        {t('uppläsning.fel', 'Uppläsningen kunde inte startas.')}
      </p>
    )
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2 bg-stone-100 dark:bg-stone-800 rounded-lg p-1.5">
      {fil && (
        <audio ref={audioRef} src={fil} preload="none" onEnded={nollstall} onError={klippMisslyckades} />
      )}
      <button
        type="button"
        onClick={togglePlay}
        className="flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-stone-900 rounded-md text-sm font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-700 transition-colors"
      >
        {isPlaying && !isPaused ? (
          <>
            <Pause size={16} className="text-[var(--c-text)]" aria-hidden="true" />
            <span>{t('uppläsning.pausa')}</span>
          </>
        ) : (
          <>
            <Play size={16} className="text-[var(--c-text)]" aria-hidden="true" />
            <span>{t('uppläsning.lyssna')}</span>
          </>
        )}
      </button>

      {isPlaying && (
        <button
          type="button"
          onClick={stop}
          className="p-1.5 text-stone-700 dark:text-stone-200"
          aria-label={t('uppläsning.stoppa')}
          title={t('uppläsning.stoppa')}
        >
          <VolumeX size={16} aria-hidden="true" />
        </button>
      )}

      <Volume2 size={16} className="text-stone-600 dark:text-stone-300 ml-1" aria-hidden="true" />

      <span role="status" className="text-xs text-stone-700 dark:text-stone-200">
        {isPlaying &&
          (isPaused
            ? t('uppläsning.pausad', 'Pausad')
            : fil
              ? t('uppläsning.spelarDatorrost', 'Spelar upp. Datorröst.')
              : t('uppläsning.spelar', 'Spelar upp'))}
      </span>
    </div>
  )
}
