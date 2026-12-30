import { z } from 'zod'
import { fromHundredths, toHundredths } from './decimal.ts'
import { weekStart } from './insight.ts'
import { daySlots } from './session.ts'
import type { LoggedSet } from './session.ts'
import type { Day, DaySnapshot, Slot } from './program.ts'

/** Massimale stimato con la formula di Epley. Oltre 12 ripetizioni la stima non è affidabile: meglio nessun numero. */
export function estimatedMax(weightKg: string | null, reps: number): number | undefined {
  if (weightKg === null || reps < 1 || reps > 12 || Number(weightKg) <= 0) return undefined
  const weight = Number(weightKg)
  return Math.round((reps === 1 ? weight : weight * (1 + reps / 30)) * 10) / 10
}
/** Il più alto tra le serie: non sempre è quella con più carico. */
export const bestEstimate = (sets: Pick<LoggedSet, 'weightKg' | 'amount'>[]): number | undefined => {
  const all = sets.map(s => estimatedMax(s.weightKg, s.amount)).filter(v => v !== undefined)
  return all.length ? Math.max(...all) : undefined
}

export interface DoneSession { id: string, startedAt: number, status: string, snapshot: DaySnapshot, sets: LoggedSet[] }
export interface LoadProposal { sessionId: string, slotId: string, targetId: string, exerciseId: string, from: string, to: string }

/** Dove si ritrova la stessa riga la volta dopo: la settimana successiva, oppure la riga stessa se la scheda si ripete. */
function nextPlace(days: Day[], slotId: string): Slot | undefined {
  const day = days.find(d => daySlots(d).some(s => s.id === slotId))
  const slot = day && daySlots(day).find(s => s.id === slotId)
  if (!day || !slot) return undefined
  const index = days.filter(d => d.week === day.week).indexOf(day)
  const later = [...new Set(days.map(d => d.week))].filter(w => w > day.week).sort((a, b) => a - b)[0]
  const next = later === undefined ? undefined : days.filter(d => d.week === later)[index]
  return next ? daySlots(next).find(s => s.exerciseId === slot.exerciseId) : slot
}

/** Carichi da aumentare secondo la regola del coach. È una proposta: non cambia nulla finché il coach non conferma. */
export function proposeLoads(session: DoneSession, days: Day[]): LoadProposal[] {
  if (session.status !== 'completed') return []
  return daySlots(session.snapshot.day).flatMap((slot) => {
    const rule = slot.progression
    // Le serie fatte in più non contano: spesso sono più leggere o più stanche.
    const planned = slot.planned ?? slot.sets
    const sets = session.sets.filter(s => s.slotId === slot.id && s.setIndex < planned)
    // Con un esercizio sostituito o serie saltate il risultato non dice nulla su questo carico.
    if (!rule || slot.percent !== undefined || slot.test || sets.length < planned || sets.some(s => s.exerciseId !== slot.exerciseId || s.weightKg === null)) return []
    const wanted = rule.when === 'top' ? slot.target.max : slot.target.min
    if (sets.some(s => s.amount < wanted)) return []
    // Arrivato all'obiettivo ma con meno margine del previsto: il peso è già quello giusto.
    if (slot.rir !== undefined && sets.some(s => s.rir != null && s.rir < slot.rir!)) return []
    const from = Math.min(...sets.map(s => toHundredths(s.weightKg!)))
    if (from <= 0 || (slot.load !== undefined && from < toHundredths(slot.load))) return []
    const target = nextPlace(days, slot.id)
    // Il coach ha già cambiato esercizio o carico: decide lui.
    if (!target || target.exerciseId !== slot.exerciseId || (target.load !== undefined && toHundredths(target.load) > from)) return []
    return [{ sessionId: session.id, slotId: slot.id, targetId: target.id, exerciseId: slot.exerciseId, from: fromHundredths(from), to: fromHundredths(from + toHundredths(rule.step)) }]
  })
}
export function applyLoads(days: Day[], changes: Pick<LoadProposal, 'targetId' | 'to'>[]): Day[] {
  const loads = new Map(changes.map(c => [c.targetId, c.to]))
  return days.map(d => ({ ...d, blocks: d.blocks.map(b => ({ ...b, slots: b.slots.map(s => loads.has(s.id) ? { ...s, load: loads.get(s.id)! } : s) })) }))
}

export interface MuscleWeeks { muscle: string, weeks: number[], total: number }
/** Serie svolte per muscolo in ogni settimana, dalla più vecchia a quella in corso. */
export function setsPerMuscle(sessions: Pick<DoneSession, 'startedAt' | 'status' | 'sets'>[], muscleOf: (exerciseId: string) => string | undefined, weeks: number, now = Date.now()): MuscleWeeks[] {
  const starts = Array.from({ length: weeks }, (_, i) => {
    const d = new Date(weekStart(now))
    d.setDate(d.getDate() - (weeks - 1 - i) * 7)
    return d.getTime()
  })
  const found = new Map<string, number[]>()
  for (const session of sessions) {
    const index = starts.indexOf(weekStart(session.startedAt))
    if (session.status !== 'completed' || index < 0) continue
    for (const set of session.sets) {
      const muscle = muscleOf(set.exerciseId)
      if (!muscle) continue
      const row = found.get(muscle) ?? starts.map(() => 0)
      row[index]!++
      found.set(muscle, row)
    }
  }
  return [...found].map(([muscle, list]) => ({ muscle, weeks: list, total: list.reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total || a.muscle.localeCompare(b.muscle))
}
/**
 * Chili spostati: carico per ripetizioni, sommati serie per serie, compresi i pezzi di drop set e rest-pause.
 * A corpo libero non c'è un carico da contare. Negli esercizi a tempo `amount` sono secondi: moltiplicarli darebbe un numero senza senso.
 */
export function volumeOf(sets: (Pick<LoggedSet, 'weightKg' | 'amount' | 'extra'> & { exerciseId?: string })[], exercises: { id: string, measure?: string }[] = []): number {
  const timed = new Set(exercises.filter(e => e.measure === 'seconds').map(e => e.id))
  return Math.round(sets.filter(s => !s.exerciseId || !timed.has(s.exerciseId)).flatMap(s => [s, ...s.extra ?? []]).reduce((n, s) => n + Number(s.weightKg ?? 0) * s.amount, 0))
}

export const habitGoalsSchema = z.object({
  steps: z.int().min(500).max(60_000).nullable().default(null),
  /** Minuti. */
  sleep: z.int().min(180).max(840).nullable().default(null),
  /** Millilitri. */
  water: z.int().min(250).max(8000).nullable().default(null),
})
export type HabitGoals = z.infer<typeof habitGoalsSchema>
export const HABITS = ['steps', 'sleep', 'water'] as const
export type Habit = typeof HABITS[number]
/** burned: calorie consumate in tutta la giornata, riposo compreso. eaten: quelle registrate in un'app di alimentazione. */
export const DAILY_KINDS = [...HABITS, 'burned', 'eaten'] as const
export type DailyKind = typeof DAILY_KINDS[number]
const DAILY_MAX: Record<DailyKind, number> = { steps: 100_000, sleep: 1200, water: 10_000, burned: 12_000, eaten: 15_000 }
export const dailySchema = z.object({ day: z.iso.date(), kind: z.enum(DAILY_KINDS), value: z.int().min(0) }).refine(d => d.value <= DAILY_MAX[d.kind], { path: ['value'] })
export type Daily = z.infer<typeof dailySchema>
/** Ultimi giorni di una voce, con i vuoti dove manca il dato: un giorno senza dato non vale zero. */
export function lastDays(list: Daily[], kind: DailyKind, days: number, today: string): { day: string, value: number | null }[] {
  const byDay = new Map(list.filter(d => d.kind === kind).map(d => [d.day, d.value]))
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.parse(`${today}T12:00:00Z`) - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10)
    return { day, value: byDay.get(day) ?? null }
  })
}
export const averageOf = (days: { value: number | null }[]): number | null => {
  const known = days.filter(d => d.value !== null)
  return known.length ? Math.round(known.reduce((n, d) => n + d.value!, 0) / known.length) : null
}
