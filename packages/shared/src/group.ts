import { z } from 'zod'

/** Un incontro di gruppo: quando, quanto dura e dove. */
export const eventSchema = z.object({
  title: z.string().trim().max(80).default(''),
  startsAt: z.number().int().positive(),
  minutes: z.number().int().min(5).max(600),
  place: z.string().trim().max(120).default(''),
})
export type GroupEvent = z.infer<typeof eventSchema>
export const MAX_EVENTS = 60
export const ANSWERS = ['yes', 'no'] as const
export type Answer = typeof ANSWERS[number]

/**
 * Stessi giorni e stessa ora per più settimane, a partire da `first`. Giorni come in Date.getDay (0 = domenica).
 * Si ragiona in ora locale: le 18:30 restano le 18:30 anche dopo il cambio dell'ora legale.
 */
export function recurringDates(first: Date, weekdays: readonly number[], weeks: number): number[] {
  const days = new Set([first.getDay(), ...weekdays])
  const out: number[] = []
  for (let i = 0; i < weeks * 7 && out.length < MAX_EVENTS; i++) {
    const at = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i, first.getHours(), first.getMinutes())
    if (days.has(at.getDay())) out.push(at.getTime())
  }
  return out
}

export interface EventMark { clientId: string, eventId: string, answer: Answer | null, present: boolean | null }
export interface Participation { present: number, marked: number }
/** Presenze di ognuno sugli incontri già segnati: uno senza appello non conta come assenza. */
export function participation(list: readonly EventMark[]): Map<string, Participation> {
  const out = new Map<string, Participation>()
  for (const a of list) {
    if (a.present === null) continue
    const p = out.get(a.clientId) ?? { present: 0, marked: 0 }
    out.set(a.clientId, { present: p.present + (a.present ? 1 : 0), marked: p.marked + 1 })
  }
  return out
}
