import { bestSet } from './session.ts'
import type { LoggedSet } from './session.ts'

/** Minuti di allenamento. Se ci si dimentica di concludere, conta l'ultima serie e non il momento in cui si è premuto il pulsante. */
export function workoutMinutes(s: { startedAt: number, endedAt: number | null, sets: { performedAt?: number }[] }): number | undefined {
  if (!s.endedAt) return undefined
  const times = s.sets.flatMap(x => x.performedAt ?? [])
  const last = Math.max(...times)
  const end = times.length && s.endedAt - last > 30 * 60_000 ? last : s.endedAt
  return Math.max(1, Math.round((end - s.startedAt) / 60_000))
}

type Done = Pick<LoggedSet, 'weightKg' | 'amount'>
/** Serie vicine con lo stesso carico raccolte insieme: "50 kg, 4 serie da 6" si legge meglio di quattro numeri identici. */
export function setGroups(sets: Done[]): { weightKg: string | null, amounts: number[] }[] {
  const groups: { weightKg: string | null, amounts: number[] }[] = []
  for (const s of sets) {
    const last = groups.at(-1)
    if (last && last.weightKg === s.weightKg) last.amounts.push(s.amount)
    else groups.push({ weightKg: s.weightKg, amounts: [s.amount] })
  }
  return groups
}

export interface Comparison { kind: 'first' | 'same' | 'weight' | 'amount', change: number, at?: number }
/** La serie migliore di oggi contro quella dell'ultima volta. Prima conta il carico, a parità di carico le ripetizioni. */
export function compareWithLast(sessions: { startedAt: number, sets: LoggedSet[] }[], startedAt: number, exerciseId: string): Comparison | undefined {
  const of = (s: { sets: LoggedSet[] }) => s.sets.filter(x => x.exerciseId === exerciseId)
  const current = sessions.find(s => s.startedAt === startedAt)
  const now = current && bestSet(of(current))
  if (!now) return undefined
  const previous = sessions.filter(s => s.startedAt < startedAt && of(s).length).sort((a, b) => b.startedAt - a.startedAt)[0]
  const then = previous && bestSet(of(previous))
  if (!then) return { kind: 'first', change: 0 }
  const weight = Math.round((Number(now.weightKg ?? 0) - Number(then.weightKg ?? 0)) * 100) / 100
  if (weight) return { kind: 'weight', change: weight, at: previous.startedAt }
  return { kind: now.amount === then.amount ? 'same' : 'amount', change: now.amount - then.amount, at: previous.startedAt }
}
