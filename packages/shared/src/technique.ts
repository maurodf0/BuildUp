import { z } from 'zod'
import { fromHundredths, toHundredths } from './decimal.ts'

/** drop: si toglie peso e si continua. restpause e cluster: stesso peso, pause brevissime. amrap: più ripetizioni possibile. */
export const TECHNIQUES = ['drop', 'restpause', 'cluster', 'amrap'] as const
export type TechniqueKind = typeof TECHNIQUES[number]
export const techniqueSchema = z.object({
  kind: z.enum(TECHNIQUES),
  /** Mini-serie dopo la serie principale. Non conta per amrap. */
  rounds: z.int().min(1).max(6).default(2),
  /** Solo drop: quanto peso togliere ogni volta. */
  percent: z.int().min(5).max(50).default(20),
  /** Solo rest-pause e cluster: secondi di pausa. */
  seconds: z.int().min(5).max(60).default(15),
  sets: z.enum(['last', 'all']).default('last'),
})
export type Technique = z.infer<typeof techniqueSchema>

export const techniqueAt = (slot: { sets: number, technique?: Technique | undefined }, setIndex: number): Technique | undefined =>
  slot.technique && (slot.technique.sets === 'all' || setIndex === slot.sets - 1) ? slot.technique : undefined
export const extraRounds = (technique: Technique | undefined): number => !technique || technique.kind === 'amrap' ? 0 : technique.rounds

interface Done { weightKg: string | null, amount: number }
/** Valori proposti per la mini-serie successiva, così anche questa si registra con un tocco. */
export function suggestExtra(technique: Technique, set: Done, extra: Done[], step: string): Done {
  const last = extra.at(-1) ?? set
  if (technique.kind !== 'drop' || last.weightKg === null) {
    return { weightKg: last.weightKg, amount: technique.kind === 'restpause' && !extra.length ? Math.max(1, Math.round(set.amount / 3)) : last.amount }
  }
  const unit = Math.max(1, toHundredths(step))
  const lighter = Math.floor(toHundredths(last.weightKg) * (100 - technique.percent) / 100 / unit) * unit
  return { weightKg: fromHundredths(Math.max(0, lighter)), amount: last.amount }
}
