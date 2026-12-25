import { readHandoff } from '@buildup/shared'
import type { Handoff } from '@buildup/shared'

const KEY = 'buildup-source'

/** Da quale campagna arriva l'iscrizione. Resta nella scheda del browser: niente cookie, niente identificativi. */
export function rememberSource(query: Record<string, unknown>): void {
  const parts = ['utm_source', 'utm_medium', 'utm_campaign'].map(k => query[k]).filter((v): v is string => typeof v === 'string' && /^[\w .-]{1,38}$/.test(v))
  if (parts.length) sessionStorage.setItem(KEY, parts.join('/'))
}
export const savedSource = (): string | undefined => sessionStorage.getItem(KEY) ?? undefined

const HANDOFF = 'buildup-handoff'
/** Email e scheda scritte sul sito: arrivano dopo il cancelletto, quindi non passano dai log di nessun server. */
export function rememberHandoff(hash: string): void {
  const found = readHandoff(hash)
  if (found) sessionStorage.setItem(HANDOFF, hash)
}
export const savedHandoff = (): Handoff | null => readHandoff(sessionStorage.getItem(HANDOFF) ?? '')
export const clearHandoff = () => sessionStorage.removeItem(HANDOFF)
