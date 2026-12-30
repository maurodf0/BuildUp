import { z } from 'zod'

/** Si conserva l'orario di fine, mai un contatore: resta corretto anche ad app chiusa. */
export interface RestTimer {
  sessionId: string
  endsAt: number
  durationSeconds: number
}

export const remainingSeconds = (timer: RestTimer, now: number): number =>
  Math.max(0, Math.ceil((timer.endsAt - now) / 1000))

/** Accorciare oltre il presente conclude il recupero, non crea tempi negativi. */
export function adjustTimer(timer: RestTimer, deltaSeconds: number, now: number): RestTimer {
  const endsAt = Math.max(now, Math.max(now, timer.endsAt) + deltaSeconds * 1000)
  const remaining = Math.ceil((endsAt - now) / 1000)
  return { ...timer, endsAt, durationSeconds: Math.max(timer.durationSeconds, remaining) }
}

export function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  return `${minutes}:${String(totalSeconds % 60).padStart(2, '0')}`
}

/** Giorni della settimana con 1 = lunedì, e un orario. Resta solo sul telefono. */
export const reminderSchema = z.object({ days: z.array(z.int().min(1).max(7)).min(1), hour: z.int().min(0).max(23), minute: z.int().min(0).max(59) })
export type Reminder = z.infer<typeof reminderSchema>
/**
 * I prossimi avvisi, uno per uno: così quello di oggi si può saltare se ci si è già allenati.
 * Si passa dalle date locali: con l'ora legale l'orario resta quello scelto.
 */
export function reminderTimes(reminder: Reminder, now: number, trainedToday: boolean, weeks = 4): number[] {
  const today = new Date(now)
  return Array.from({ length: weeks * 7 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i, reminder.hour, reminder.minute))
    .filter((d, i) => reminder.days.includes((d.getDay() + 6) % 7 + 1) && d.getTime() > now && !(i === 0 && trainedToday))
    .map(d => d.getTime())
}
