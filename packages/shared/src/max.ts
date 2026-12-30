import { z } from 'zod'
import { fromHundredths, parseDecimal, toHundredths } from './decimal.ts'
import { duplicateWeek, updateSlots, weekCount } from './editor.ts'
import type { SlotPatch } from './editor.ts'
import { decimalSchema } from './program.ts'
import type { Day, DaySnapshot, Slot, VolumeGoals } from './program.ts'
import { bestEstimate, estimatedMax } from './progress.ts'
import { daySlots } from './session.ts'
import type { LoggedSet, Suggestion } from './session.ts'

/** test: misurato in palestra. estimate: ricavato dalle serie. manual: scritto dal coach. */
export const MAX_SOURCES = ['manual', 'test', 'estimate'] as const
export const maxInputSchema = z.object({
  exerciseId: z.string().min(1).max(100),
  weightKg: decimalSchema.refine(v => Number(v) > 0 && Number(v) <= 999),
  measuredOn: z.iso.date(),
  source: z.enum(MAX_SOURCES).default('manual'),
})
export type MaxInput = z.infer<typeof maxInputSchema>
export interface ClientMax extends MaxInput { /** Quello di prima, per dire quanto è cambiato. */ previous?: string | null }
export type MaxOf = (exerciseId: string) => string | undefined
export type StepOf = (exerciseId: string) => string | undefined

/** Chili per una percentuale del massimale, arrotondati a ciò che si può davvero caricare. */
export function percentLoad(percent: number, max: string, step: string): string {
  const unit = Math.max(1, toHundredths(step))
  return fromHundredths(Math.max(unit, Math.round(toHundredths(max) * percent / 100 / unit) * unit))
}
const mapSlots = (days: Day[], edit: (slot: Slot) => Slot): Day[] => days.map(d => ({ ...d, blocks: d.blocks.map(b => ({ ...b, slots: b.slots.map(edit) })) }))
/**
 * Scrive i chili accanto a ogni percentuale. Si fa alla pubblicazione: in palestra non serve la rete per fare il conto.
 * Senza un massimale il carico resta vuoto, e l'app propone quello della volta prima.
 */
export const resolveLoads = (days: Day[], maxOf: MaxOf, stepOf: StepOf): Day[] => mapSlots(days, (slot) => {
  if (slot.percent === undefined) return slot
  const { load: _, ...rest } = slot
  const max = maxOf(slot.exerciseId)
  return max ? { ...rest, load: percentLoad(slot.percent, max, stepOf(slot.exerciseId) ?? '2.5') } : rest
})
/** Esercizi con una percentuale di cui non si conosce il massimale. */
export const missingMaxes = (days: Day[], maxOf: MaxOf): string[] =>
  [...new Set(days.flatMap(daySlots).filter(s => s.percent !== undefined && !maxOf(s.exerciseId)).map(s => s.exerciseId))]

/** "80%", "77,5 %" oppure un carico in chili. `null` = testo non valido. */
export function parseLoad(text: string): Pick<SlotPatch, 'load' | 'percent'> | null {
  const share = /^\s*(\d{1,3}(?:[.,]5)?)\s*%\s*$/.exec(text)
  if (share) {
    const percent = Number(share[1]!.replace(',', '.'))
    return percent >= 20 && percent <= 120 ? { percent, load: undefined } : null
  }
  if (!text.trim()) return { load: undefined, percent: undefined }
  const parsed = parseDecimal(text)
  return parsed.ok ? { load: parsed.value, percent: undefined } : null
}

/* Settimane programmate */
export interface SchemeWeek { percent: number, sets: number, reps: number }
export const SCHEMES = {
  /** Più peso e meno ripetizioni, poi scarico. */
  linear: [{ percent: 70, sets: 4, reps: 8 }, { percent: 75, sets: 4, reps: 6 }, { percent: 80, sets: 4, reps: 5 }, { percent: 60, sets: 3, reps: 5 }],
  /** Verso i carichi alti: adatta a chi ha già una base. */
  strength: [{ percent: 75, sets: 5, reps: 5 }, { percent: 80, sets: 5, reps: 4 }, { percent: 85, sets: 5, reps: 3 }, { percent: 90, sets: 4, reps: 2 }, { percent: 65, sets: 3, reps: 4 }],
  /** Sale, scende e risale più in alto. */
  wave: [{ percent: 70, sets: 4, reps: 8 }, { percent: 77.5, sets: 4, reps: 6 }, { percent: 72.5, sets: 4, reps: 8 }, { percent: 80, sets: 4, reps: 6 }, { percent: 75, sets: 4, reps: 6 }, { percent: 82.5, sets: 4, reps: 4 }, { percent: 60, sets: 3, reps: 5 }],
  /** Stessa intensità, più serie. */
  volume: [{ percent: 70, sets: 3, reps: 8 }, { percent: 70, sets: 4, reps: 8 }, { percent: 70, sets: 5, reps: 8 }, { percent: 60, sets: 3, reps: 8 }],
} as const satisfies Record<string, readonly SchemeWeek[]>
export type SchemeKind = keyof typeof SCHEMES

/**
 * Dalla settimana di partenza ne crea una per ogni passo dello schema. Cambiano solo gli esercizi scelti: gli altri si ripetono uguali.
 * Le settimane che c'erano già dopo restano, spostate in avanti.
 */
export function applyScheme(days: Day[], week: number, slotIds: string[], scheme: readonly SchemeWeek[]): Day[] {
  const place = new Map(days.filter(d => d.week === week).flatMap((d, di) => daySlots(d).map((s, si) => [s.id, `${di} ${si}`])))
  const chosen = new Set(slotIds.map(id => place.get(id)).filter(p => p !== undefined))
  let next = days
  for (let i = 1; i < scheme.length; i++) next = duplicateWeek(next, week)
  for (const [i, step] of scheme.entries()) {
    const ids = next.filter(d => d.week === week + i).flatMap((d, di) => daySlots(d).filter((_, si) => chosen.has(`${di} ${si}`))).map(s => s.id)
    // L'aumento automatico non ha senso su un carico che segue il massimale.
    next = updateSlots(next, ids, { percent: step.percent, load: undefined, sets: step.sets, target: { min: step.reps, max: step.reps }, progression: undefined })
  }
  return next
}
export const schemeFits = (days: Day[], scheme: readonly SchemeWeek[]): boolean => weekCount(days) + scheme.length - 1 <= 52

/* Test del massimale */
export const TEST_REPS = [1, 3, 5] as const
/** Tre tentativi: prudente, vicino al massimale noto, poi oltre. */
export const testPatch = (reps: typeof TEST_REPS[number]): SlotPatch => ({ test: reps, sets: 3, target: { min: reps, max: reps }, load: undefined, percent: undefined, progression: undefined, technique: undefined })
/** Il carico che si dovrebbe sollevare per queste ripetizioni, dato il massimale. */
const repsWeight = (max: number, reps: number) => reps === 1 ? max : max / (1 + reps / 30)
/** Prossimo tentativo. Quanto salire lo dice il margine rimasto. Dopo un tentativo al limite non se ne propone un altro. */
export function suggestAttempt(slot: Slot, sets: Pick<LoggedSet, 'weightKg' | 'amount' | 'rir'>[], known: string | undefined, step: string): Suggestion & { enough: boolean } {
  const reps = slot.test ?? 1
  const unit = Math.max(1, toHundredths(step))
  const round = (kg: number) => fromHundredths(Math.max(unit, Math.round(kg * 100 / unit) * unit))
  const last = sets.at(-1)
  if (!last || last.weightKg === null) return { weightKg: known ? round(repsWeight(Number(known), reps) * 0.92) : null, amount: reps, enough: false }
  if (last.amount < reps || last.rir === 0) return { weightKg: last.weightKg, amount: reps, enough: true }
  const share = last.rir == null ? 1.04 : last.rir >= 3 ? 1.08 : last.rir === 2 ? 1.05 : 1.025
  // Si sale sempre almeno di uno scatto, altrimenti il tentativo non dice nulla di nuovo.
  const next = Math.max(toHundredths(last.weightKg) + unit, toHundredths(round(Number(last.weightKg) * share)))
  return { weightKg: fromHundredths(next), amount: reps, enough: false }
}
export interface MaxResult { slotId: string, exerciseId: string, to: string }
/** Massimali misurati in un allenamento concluso. Con un esercizio sostituito il risultato vale per quello svolto davvero. */
export function testResults(session: { status: string, snapshot: DaySnapshot, sets: LoggedSet[] }): MaxResult[] {
  if (session.status !== 'completed') return []
  return daySlots(session.snapshot.day).filter(s => s.test).flatMap((slot) => {
    const sets = session.sets.filter(s => s.slotId === slot.id)
    const best = bestEstimate(sets)
    return best === undefined ? [] : [{ slotId: slot.id, exerciseId: sets.at(-1)!.exerciseId, to: String(best) }]
  })
}
/** Serie recenti che indicano un massimale più alto di quello scritto. Sotto il 2,5% è rumore. */
export function higherEstimate(max: string, sets: Pick<LoggedSet, 'weightKg' | 'amount'>[]): string | undefined {
  // Da poche ripetizioni la stima è affidabile; da dieci no.
  const best = Math.max(0, ...sets.filter(s => s.amount <= 6).map(s => estimatedMax(s.weightKg, s.amount) ?? 0))
  return best > Number(max) * 1.025 ? String(best) : undefined
}

/* Serie per muscolo con un obiettivo */
export interface VolumeRow { muscle: string, sets: number, goal?: VolumeGoals[string], state: 'free' | 'under' | 'in' | 'over' }
/** Anche i muscoli con un obiettivo e nessuna serie: sono quelli dimenticati. */
export function volumeAgainst(volume: [muscle: string, sets: number][], goals: VolumeGoals = {}): VolumeRow[] {
  const sets = new Map(volume)
  return [...new Set([...sets.keys(), ...Object.keys(goals)])].map((muscle) => {
    const n = sets.get(muscle) ?? 0
    const goal = goals[muscle]
    return { muscle, sets: n, ...(goal ? { goal } : {}), state: !goal ? 'free' as const : n < goal.min ? 'under' as const : n > goal.max ? 'over' as const : 'in' as const }
  }).sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle))
}
