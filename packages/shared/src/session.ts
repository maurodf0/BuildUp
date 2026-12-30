import { toHundredths } from './decimal.ts'
import type { Block, Day, ProgramContent, Slot } from './program.ts'

/** Mini-serie fatta subito dopo quella principale: drop, rest-pause o cluster. */
export interface SetExtra { weightKg: string | null, amount: number }
export interface LoggedSet {
  id: string
  slotId: string
  exerciseId: string
  setIndex: number
  weightKg: string | null
  /** Ripetizioni o secondi, secondo la misura dell'esercizio. */
  amount: number
  performedAt: number
  rev: number
  /** Ripetizioni che restavano, dette da chi si allena. */
  rir?: number | null
  extra?: SetExtra[]
}

export interface Step {
  slotId: string
  setIndex: number
  /** 0 = si passa subito al prossimo esercizio della superserie. */
  restSeconds: number
}

export const stepKey = (slotId: string, setIndex: number) => `${slotId}:${setIndex}`

export const daySlots = (day: Day): Slot[] => day.blocks.flatMap(b => b.slots)

export const blockOf = (day: Day, slotId: string): Block | undefined =>
  day.blocks.find(b => b.slots.some(s => s.id === slotId))

/** Ordine previsto delle serie: nelle superserie si procede per giri. */
export function buildSteps(day: Day): Step[] {
  return day.blocks.flatMap((block) => {
    const rounds = Math.max(...block.slots.map(s => s.sets))
    return Array.from({ length: rounds }, (_, round) => {
      const inRound = block.slots.filter(s => round < s.sets)
      return inRound.map((slot, i) => ({
        slotId: slot.id,
        setIndex: round,
        restSeconds: i === inRound.length - 1 ? block.restSeconds : 0,
      }))
    }).flat()
  })
}

type DoneSets = Iterable<Pick<LoggedSet, 'slotId' | 'setIndex'>>
const doneKeys = (sets: DoneSets) => new Set([...sets].map(s => stepKey(s.slotId, s.setIndex)))

/** Prima serie ancora da fare dopo quella indicata; se non ce ne sono, si torna a quelle saltate. */
export function nextStep(steps: Step[], sets: DoneSets, after?: { slotId: string, setIndex: number }): Step | undefined {
  const done = doneKeys(sets)
  const open = (s: Step) => !done.has(stepKey(s.slotId, s.setIndex))
  const from = after ? steps.findIndex(s => s.slotId === after.slotId && s.setIndex === after.setIndex) + 1 : 0
  return steps.slice(from).find(open) ?? steps.find(open)
}

export function nextSetIndex(steps: Step[], sets: DoneSets, slotId: string): number | undefined {
  return nextStep(steps.filter(s => s.slotId === slotId), sets)?.setIndex
}

export interface Suggestion { weightKg: string | null, amount: number }

/**
 * Valori proposti, così la serie si registra con un tocco. Per il carico, in ordine:
 * quello già cambiato oggi rispetto alla volta prima, quello prescritto dal coach, quello della volta prima.
 */
export function suggestSet(slot: Slot, setIndex: number, today: LoggedSet[], previous: LoggedSet[]): Suggestion {
  const at = (sets: LoggedSet[], i: number) => sets.find(s => s.setIndex === i)
  const lastToday = today.filter(s => s.setIndex < setIndex).sort((a, b) => b.setIndex - a.setIndex)[0]
  const before = at(previous, setIndex) ?? previous.at(-1)

  const expected = lastToday && (slot.load ?? at(previous, lastToday.setIndex)?.weightKg)
  const changedToday = lastToday?.weightKg != null && lastToday.weightKg !== expected

  return {
    weightKg: changedToday
      ? lastToday.weightKg
      : slot.load ?? before?.weightKg ?? lastToday?.weightKg ?? null,
    // Con una percentuale o un tempo le ripetizioni le decide la scheda, non la volta prima.
    amount: slot.percent !== undefined ? slot.target.max : before?.amount ?? slot.target.max,
  }
}

/** Gli allenamenti si seguono in sequenza: dopo l'ultimo giorno si ricomincia. */
export function nextDay(content: ProgramContent, lastCompletedDayId?: string): Day {
  const index = content.days.findIndex(d => d.id === lastCompletedDayId)
  return content.days[(index + 1) % content.days.length]!
}

export interface BestSetChange { kind: 'weight' | 'amount', direction: 'up' | 'down' | 'same', difference: string }

/** La serie migliore: prima il carico, poi, a pari carico, le ripetizioni. */
export const bestSet = <T extends Pick<LoggedSet, 'weightKg' | 'amount'>>(sets: T[]): T | undefined => [...sets].sort((a, b) =>
  toHundredths(b.weightKg ?? '0') - toHundredths(a.weightKg ?? '0') || b.amount - a.amount)[0]

export function compareBest(today: LoggedSet[], previous: LoggedSet[]): BestSetChange | undefined {
  const now = bestSet(today)
  const then = bestSet(previous)
  if (!now || !then) return undefined
  const weight = toHundredths(now.weightKg ?? '0') - toHundredths(then.weightKg ?? '0')
  const kind = weight !== 0 ? 'weight' : 'amount'
  const delta = weight !== 0 ? weight / 100 : now.amount - then.amount
  return { kind, direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'same', difference: String(Math.abs(delta)) }
}
