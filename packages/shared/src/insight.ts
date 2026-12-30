import { workoutMinutes } from './history.ts'
import { volumeOf } from './progress.ts'
import type { CheckAnswers, CheckQuestion } from './checks.ts'
import type { SetExtra } from './session.ts'

const DAY = 86_400_000

export interface CheckRecord { questions: CheckQuestion[], answers: CheckAnswers | null, submittedAt: string | null }
export interface TrendPoint { at: number, value: number }
export interface CheckTrend { id: string, label: string, kind: 'scale' | 'number' | 'weight' | 'yesno', unit: string, points: TrendPoint[] }

/** Una serie nel tempo per ogni domanda con risposta misurabile, dalla più vecchia. Il testo resta nel singolo check. */
export function checkTrends(checks: CheckRecord[]): CheckTrend[] {
  const trends = new Map<string, CheckTrend>()
  const sent = checks.filter(c => c.answers && c.submittedAt).sort((a, b) => Date.parse(a.submittedAt!) - Date.parse(b.submittedAt!))
  for (const c of sent) {
    for (const q of c.questions) {
      const a = c.answers![q.id]
      if (!a || a.kind === 'text' || a.kind === 'photos' || a.kind !== q.kind) continue
      const key = `${q.id} ${q.kind}`
      const trend = trends.get(key) ?? { id: key, label: q.label, kind: a.kind, unit: '', points: [] }
      trend.label = q.label
      trend.unit = a.kind === 'weight' ? 'kg' : q.unit ?? ''
      trend.points.push({ at: Date.parse(c.submittedAt!), value: Number(a.value) })
      trends.set(key, trend)
    }
  }
  return [...trends.values()]
}

/** Differenza con il valore precedente, senza code decimali. */
export function lastChange(points: TrendPoint[]): number | undefined {
  if (points.length < 2) return undefined
  return Math.round((points.at(-1)!.value - points.at(-2)!.value) * 100) / 100
}

/** Un peso che si stacca di oltre il 15% da quelli vicini nel tempo è un errore di misura, non un cambiamento. */
export function splitOddWeights<T extends TrendPoint>(points: T[]): { points: T[], odd: T[] } {
  const odd = points.filter((p, i) => {
    const near = [points[i - 2], points[i - 1], points[i + 1], points[i + 2]].filter(x => !!x && Math.abs(x.at - p.at) <= 45 * DAY).map(x => x!.value).sort((a, b) => a - b)
    if (near.length < 3) return false
    const middle = near.length % 2 ? near[1]! : (near[1]! + near[2]!) / 2
    return Math.abs(p.value - middle) / middle > 0.15
  })
  return { points: points.filter(p => !odd.includes(p)), odd }
}

export interface TrainingRecord { startedAt: number, endedAt: number | null, status: string, snapshot?: { exercises: { id: string, measure?: string }[] }, sets: { exerciseId?: string, weightKg: string | null, amount: number, performedAt?: number, extra?: SetExtra[] }[] }
export interface TrainingTotals { workouts: number, sets: number, volume: number, minutes: number }
/** Allenamenti conclusi in un periodo: `from` escluso, `to` incluso. Il volume conta solo le serie con un carico. */
export function trainingBetween(sessions: TrainingRecord[], from: number, to: number): TrainingTotals {
  const total: TrainingTotals = { workouts: 0, sets: 0, volume: 0, minutes: 0 }
  for (const s of sessions) {
    if (s.status !== 'completed' || s.startedAt <= from || s.startedAt > to) continue
    total.workouts++
    total.sets += s.sets.length
    total.volume += volumeOf(s.sets, s.snapshot?.exercises)
    total.minutes += workoutMinutes(s) ?? 0
  }
  return { ...total, volume: Math.round(total.volume), minutes: Math.round(total.minutes) }
}

const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0)
/** Lunedì della settimana che contiene `at`. Si passa dalle date, così l'ora legale non sposta nulla. */
export function weekStart(at: number): number {
  const d = new Date(midnight(at))
  d.setDate(d.getDate() - (d.getDay() + 6) % 7)
  return d.getTime()
}
export const addDays = (at: number, days: number) => {
  const d = new Date(at)
  d.setDate(d.getDate() + days)
  return d.getTime()
}
/** Ultime `weeks` settimane, da lunedì a domenica: quanto si è fatto ogni giorno. */
export function rhythm(times: number[], weeks: number, now = Date.now()): { at: number, count: number, state: 'past' | 'today' | 'future' }[][] {
  const counts = new Map<number, number>()
  for (const at of times) counts.set(midnight(at), (counts.get(midnight(at)) ?? 0) + 1)
  const today = midnight(now)
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const at = addDays(weekStart(now), (w - weeks + 1) * 7 + d)
    return { at, count: counts.get(at) ?? 0, state: at === today ? 'today' as const : at > today ? 'future' as const : 'past' as const }
  }))
}
/** Totali settimanali, dalla settimana più vecchia a quella in corso. */
export function weekly(items: { at: number, value: number }[], weeks: number, now = Date.now()): { at: number, value: number }[] {
  return Array.from({ length: weeks }, (_, i) => {
    const at = addDays(weekStart(now), (i - weeks + 1) * 7)
    const end = addDays(at, 7)
    return { at, value: items.reduce((n, x) => x.at >= at && x.at < end ? n + x.value : n, 0) }
  })
}
/** Giorni trascorsi, contati a mezzanotte. */
export const daysSince = (at: number, now = Date.now()): number => Math.round((midnight(now) - midnight(at)) / DAY)

export interface WeekSession extends TrainingRecord { snapshot: { exercises: { id: string, name: string, measure?: string }[] }, sets: (TrainingRecord['sets'][number] & { exerciseId: string })[] }
export interface Better { exerciseId: string, name: string, from: string, to: string }
export interface WeekRecap { from: number, to: number, now: TrainingTotals, before: TrainingTotals, better: Better[] }
/** Una settimana da lunedì a domenica, quella prima, e dove il carico migliore ha superato tutti i precedenti. */
export function weekRecap(sessions: WeekSession[], start: number): WeekRecap {
  const [from, to, previous] = [weekStart(start), addDays(weekStart(start), 7) - 1, addDays(weekStart(start), -7)]
  const heaviest = (list: WeekSession[]) => {
    const best = new Map<string, number>()
    for (const x of list.filter(s => s.status === 'completed').flatMap(s => s.sets)) if (x.weightKg !== null && x.amount > 0) best.set(x.exerciseId, Math.max(best.get(x.exerciseId) ?? 0, Number(x.weightKg)))
    return best
  }
  const week = sessions.filter(s => s.startedAt >= from && s.startedAt <= to)
  const old = heaviest(sessions.filter(s => s.startedAt < from))
  const names = new Map(week.flatMap(s => s.snapshot.exercises).map(e => [e.id, e.name]))
  const better = [...heaviest(week)].flatMap(([exerciseId, kg]) => {
    const then = old.get(exerciseId)
    return then && kg > then ? [{ exerciseId, name: names.get(exerciseId) ?? '', from: String(then), to: String(kg), gain: kg / then }] : []
  }).sort((a, b) => b.gain - a.gain).map(({ gain: _, ...x }) => x)
  return { from, to, now: trainingBetween(sessions, from - 1, to), before: trainingBetween(sessions, previous - 1, from - 1), better }
}
