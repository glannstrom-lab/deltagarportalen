/**
 * GD3 — samma korta upplysning vid varje mikrofonknapp.
 *
 * Webbläsarens taligenkänning skickar ljudet till webbläsarens leverantör (i
 * Chrome Google). Raden ska stå synlig före mikrofonen slås på, aldrig bakom
 * ett klick. Koppla knappen till den med aria-describedby.
 * "Prata, så skriver vi" har en egen, längre rad (tal.info) med samma besked.
 */
import { useTranslation } from 'react-i18next'

export function MikrofonUpplysning({ id, className = '' }: { id: string; className?: string }) {
  const { t } = useTranslation()
  return (
    <p id={id} className={`text-xs text-stone-700 dark:text-stone-300 ${className}`}>
      {t(
        'tal.mikrofonInfo',
        'När du pratar skickar din webbläsare ljudet till sin leverantör (i Chrome är det Google) för att göra om det till text. Vi sparar inget ljud.',
      )}
    </p>
  )
}
