/**
 * ST2: databasen låter bara deltagarens egen konsulent ändra planen, passen,
 * underlagen och platserna. Chefen ser dem för hela organisationen, men en
 * sparning träffar då noll rader och svarar PGRST116 på engelska. Koden skiljer
 * inte på "inte din" och "borttagen", så texten säger båda.
 */
export const INGET_ANDRADES =
  'Inget ändrades. Bara deltagarens egen konsulent kan ändra det här, eller så har det tagits bort. Ladda om sidan och kontrollera.'

export function skrivfel(error: { code?: string }): unknown {
  return error.code === 'PGRST116' ? new Error(INGET_ANDRADES) : error
}
