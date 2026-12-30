import { fromHundredths, toHundredths } from './decimal.ts'

/** Dischi più comuni, dal più pesante. In kg. */
export const PLATES = ['25', '20', '15', '10', '5', '2.5', '1.25'] as const
export const BARS = ['20', '15', '10'] as const

export interface Loading { perSide: string[], /** Quanto manca al totale con questi dischi. */ missing: string }
/** Dischi per lato, dal più pesante. `undefined` se il carico è più leggero del bilanciere. */
export function platesFor(totalKg: string, barKg: string, available: readonly string[] = PLATES): Loading | undefined {
  const total = toHundredths(totalKg) - toHundredths(barKg)
  if (total < 0) return undefined
  // Si lavora sul totale: ogni disco pesa due volte, così anche un numero dispari di centesimi resta esatto.
  let left = total
  const perSide: string[] = []
  for (const plate of [...available].sort((a, b) => toHundredths(b) - toHundredths(a))) {
    const pair = toHundredths(plate) * 2
    while (pair > 0 && left >= pair) {
      perSide.push(plate)
      left -= pair
    }
  }
  return { perSide, missing: fromHundredths(left) }
}

export interface WarmupSet { weightKg: string, amount: number }
/** Serie di avvicinamento: poche, e con ripetizioni che calano. Sotto i 30 kg ne basta una. */
export function warmupFor(weightKg: string, step: string, barKg?: string): WarmupSet[] {
  const work = toHundredths(weightKg)
  const unit = Math.max(1, toHundredths(step))
  const bar = barKg ? toHundredths(barKg) : 0
  if (work <= 0) return []
  const plan: [share: number, amount: number][] = work < 3000 ? [[0.6, 8]] : work < 6000 ? [[0.5, 8], [0.75, 4]] : [[0.4, 8], [0.6, 5], [0.75, 3], [0.88, 1]]
  const sets: WarmupSet[] = bar > 0 && work > bar * 1.3 ? [{ weightKg: fromHundredths(bar), amount: 10 }] : []
  for (const [share, amount] of plan) {
    const weight = Math.max(bar, bar + Math.round((work * share - bar) / unit) * unit)
    const previous = sets.length ? toHundredths(sets.at(-1)!.weightKg) : 0
    if (weight > previous && weight < work) sets.push({ weightKg: fromHundredths(weight), amount })
  }
  return sets
}
