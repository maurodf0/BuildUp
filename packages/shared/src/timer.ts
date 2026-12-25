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
