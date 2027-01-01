import { z } from 'zod'
import { decimalSchema } from './program.ts'
import { estimatedMax } from './progress.ts'

/* Obiettivi con una data: un carico da sollevare, o un peso corporeo. */
export const GOAL_KINDS = ['lift', 'weight'] as const
export const goalInputSchema = z.object({
  kind: z.enum(GOAL_KINDS),
  exerciseId: z.string().min(1).max(100).nullable().default(null),
  /** Ripetizioni con cui sollevare il carico. */
  reps: z.int().min(1).max(12).default(1),
  target: decimalSchema.refine(v => Number(v) > 0 && Number(v) <= 999),
  startsOn: z.iso.date(),
  dueOn: z.iso.date(),
}).refine(g => g.dueOn > g.startsOn, { path: ['dueOn'] }).refine(g => g.kind !== 'lift' || g.exerciseId, { path: ['exerciseId'] })
export type GoalInput = z.infer<typeof goalInputSchema>
export const GOAL_STATES = ['reached', 'ok', 'behind', 'over', 'nodata'] as const
export type GoalState = typeof GOAL_STATES[number]
export const goalViewSchema = z.object({
  id: z.uuid(), kind: z.enum(GOAL_KINDS), name: z.string(), reps: z.int(), target: z.number(), startsOn: z.string(), dueOn: z.string(),
  start: z.number().nullable(), current: z.number().nullable(),
  /** Dove si dovrebbe essere oggi andando sempre allo stesso passo. */
  expected: z.number().nullable(),
  state: z.enum(GOAL_STATES), reachedOn: z.string().nullable(),
})
export type GoalView = z.infer<typeof goalViewSchema>
export interface GoalPoint { at: number, value: number }

/** Una serie, tradotta nel carico che si solleverebbe con le ripetizioni dell'obiettivo. */
export function goalPoint(set: { weightKg: string | null, amount: number, performedAt: number }, reps: number): GoalPoint | undefined {
  const weight = Number(set.weightKg ?? 0)
  if (weight <= 0) return undefined
  const max = estimatedMax(set.weightKg, set.amount)
  const estimate = max === undefined ? 0 : reps === 1 ? max : max / (1 + reps / 30)
  const done = set.amount >= reps ? weight : 0
  const value = Math.round(Math.max(estimate, done) * 10) / 10
  return value > 0 ? { at: set.performedAt, value } : undefined
}
const DAY = 86_400_000
const noon = (day: string) => Date.parse(`${day}T12:00:00Z`)
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10)
/** Un carico si giudica dal meglio delle ultime sei settimane, un peso corporeo dall'ultimo valore. */
const RECENT = 42 * DAY
export const currentValue = (kind: GoalInput['kind'], points: GoalPoint[], now: number): number | null => {
  const recent = points.filter(p => p.at <= now && (kind === 'weight' || p.at > now - RECENT))
  if (!recent.length) return null
  return kind === 'weight' ? recent.reduce((a, b) => b.at >= a.at ? b : a).value : Math.max(...recent.map(p => p.value))
}
export function goalProgress(goal: Pick<GoalInput, 'kind' | 'startsOn' | 'dueOn'> & { target: number, start: number | null }, points: GoalPoint[], reached: number | null, today: string): Pick<GoalView, 'start' | 'current' | 'expected' | 'state' | 'reachedOn'> {
  const now = noon(today) + DAY / 2
  const current = currentValue(goal.kind, points, now)
  // Senza un valore di partenza si parte dal primo dato arrivato dopo.
  const start = goal.start ?? points.filter(p => p.at >= noon(goal.startsOn) - DAY / 2).sort((a, b) => a.at - b.at)[0]?.value ?? null
  if (reached !== null) return { start, current, expected: null, state: 'reached', reachedOn: dayOf(reached) }
  if (today > goal.dueOn) return { start, current, expected: goal.target, state: 'over', reachedOn: null }
  if (current === null || start === null) return { start, current, expected: null, state: 'nodata', reachedOn: null }
  const share = Math.min(1, Math.max(0, (noon(today) - noon(goal.startsOn)) / (noon(goal.dueOn) - noon(goal.startsOn))))
  const expected = Math.round((start + (goal.target - start) * share) * 10) / 10
  const gap = Math.abs(goal.target - start)
  const ahead = (current - expected) * (goal.kind === 'lift' || goal.target >= start ? 1 : -1)
  // Un decimo del percorso di tolleranza: i progressi non arrivano in linea retta.
  return { start, current, expected, state: ahead >= -gap * 0.1 ? 'ok' : 'behind', reachedOn: null }
}
/** La stima dice che ci arriverebbe già, ma va sollevato davvero: non è ancora raggiunto. */
export const goalTold = (g: Pick<GoalView, 'kind' | 'state' | 'current' | 'target'>): GoalState | 'close' => g.kind === 'lift' && g.state === 'ok' && g.current !== null && g.current >= g.target ? 'close' : g.state
/** Posizione tra partenza e traguardo, da 0 a 1. */
export const goalShare = (goal: Pick<GoalView, 'kind' | 'start' | 'target'>, value: number | null): number =>
  goal.kind === 'lift' && value !== null && value >= goal.target ? 1 : value === null || goal.start === null || goal.start === goal.target ? 0 : Math.min(1, Math.max(0, (value - goal.start) / (goal.target - goal.start)))
