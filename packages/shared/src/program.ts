import { z } from 'zod'
import { parseDecimal } from './decimal.ts'

export const decimalSchema = z.string().refine((v) => {
  const parsed = parseDecimal(v)
  return parsed.ok && parsed.value === v
}, 'Atteso un decimale canonico, ad esempio "12.5"')

export const measureSchema = z.enum(['reps', 'seconds'])
export type Measure = z.infer<typeof measureSchema>

export const exerciseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  measure: measureSchema,
  /** false = corpo libero: il carico non viene chiesto. */
  loaded: z.boolean(),
  /** Incremento dei pulsanti + e -, in kg. */
  step: decimalSchema,
  /** "each" quando il peso è riferito al singolo manubrio. */
  loadNote: z.enum(['each']).optional(),
})
export type Exercise = z.infer<typeof exerciseSchema>

export const slotSchema = z.object({
  id: z.string().min(1),
  exerciseId: z.string().min(1),
  sets: z.int().min(1).max(20),
  target: z.object({ min: z.int().min(1), max: z.int().min(1) }).refine(t => t.min <= t.max),
  load: decimalSchema.optional(),
  rir: z.int().min(0).max(10).optional(),
  tempo: z.string().optional(),
  note: z.string().optional(),
  alternatives: z.array(z.string()).default([]),
})
export type Slot = z.infer<typeof slotSchema>

/** Con più esercizi il blocco è una superserie: si recupera solo a fine giro. */
export const blockSchema = z.object({
  id: z.string().min(1),
  restSeconds: z.int().min(0).max(900),
  slots: z.array(slotSchema).min(1),
})
export type Block = z.infer<typeof blockSchema>

export const daySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  estimatedMinutes: z.int().positive(),
  blocks: z.array(blockSchema).min(1),
})
export type Day = z.infer<typeof daySchema>

export const programContentSchema = z.object({
  name: z.string().min(1),
  exercises: z.array(exerciseSchema),
  days: z.array(daySchema).min(1),
}).superRefine((content, ctx) => {
  const known = new Set(content.exercises.map(e => e.id))
  for (const day of content.days) {
    for (const slot of day.blocks.flatMap(b => b.slots)) {
      for (const id of [slot.exerciseId, ...slot.alternatives]) {
        if (!known.has(id)) ctx.addIssue({ code: 'custom', message: `Esercizio sconosciuto: ${id}` })
      }
    }
  }
})
export type ProgramContent = z.infer<typeof programContentSchema>

/** Copia del giorno conservata nella sessione: le modifiche alla scheda non la toccano. */
export const daySnapshotSchema = z.object({ day: daySchema, exercises: z.array(exerciseSchema) })
export type DaySnapshot = z.infer<typeof daySnapshotSchema>

export function snapshotDay(content: ProgramContent, dayId: string): DaySnapshot {
  const day = content.days.find(d => d.id === dayId)
  if (!day) throw new Error(`Giorno sconosciuto: ${dayId}`)
  const used = new Set(day.blocks.flatMap(b => b.slots).flatMap(s => [s.exerciseId, ...s.alternatives]))
  return structuredClone({ day, exercises: content.exercises.filter(e => used.has(e.id)) })
}
