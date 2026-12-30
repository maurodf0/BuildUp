import { z } from 'zod'
import { circuitSchema, circuitSeconds } from './circuit.ts'
import { parseDecimal } from './decimal.ts'
import { techniqueSchema } from './technique.ts'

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
  equipment: z.string().max(40).optional(),
  /** Presente solo negli esercizi scritti da chi si allena: gli altri lo prendono dalla libreria. */
  muscle: z.string().max(40).optional(),
  videoUrl: z.url({ protocol: /^https$/ }).optional(),
})
export type Exercise = z.infer<typeof exerciseSchema>

/** Quando proporre più carico: tutte le serie al massimo dell'intervallo ("top"), oppure tutte almeno al minimo ("done"). */
export const progressionSchema = z.object({ step: decimalSchema.refine(v => Number(v) > 0 && Number(v) <= 50), when: z.enum(['top', 'done']) })
export type Progression = z.infer<typeof progressionSchema>

export const slotSchema = z.object({
  id: z.string().min(1),
  exerciseId: z.string().min(1),
  sets: z.int().min(1).max(20),
  target: z.object({ min: z.int().min(1), max: z.int().min(1) }).refine(t => t.min <= t.max),
  load: decimalSchema.optional(),
  /** Percentuale del massimale. Alla pubblicazione il server scrive anche i chili in `load`. */
  percent: z.number().min(20).max(120).multipleOf(0.5).optional(),
  /** Test del massimale: ripetizioni da cui si ricava. Le serie sono i tentativi. */
  test: z.union([z.literal(1), z.literal(3), z.literal(5)]).optional(),
  rir: z.int().min(0).max(10).optional(),
  rpe: z.number().min(1).max(10).multipleOf(0.5).optional(),
  tempo: z.string().max(20).optional(),
  note: z.string().max(1000).optional(),
  alternatives: z.array(z.string()).default([]),
  progression: progressionSchema.optional(),
  technique: techniqueSchema.optional(),
  /** Aggiunto da chi si allena, fuori dalla scheda. */
  added: z.literal(true).optional(),
  /** Serie previste dalla scheda, quando chi si allena ne ha aggiunte altre. */
  planned: z.int().min(1).max(20).optional(),
})
export type Slot = z.infer<typeof slotSchema>

/** Con più esercizi il blocco è una superserie: si recupera solo a fine giro. */
export const blockSchema = z.object({
  id: z.string().min(1),
  restSeconds: z.int().min(0).max(900),
  /** Con un tempo il blocco si svolge seguendo il timer: i giri sono le serie. */
  timer: circuitSchema.optional(),
  slots: z.array(slotSchema).min(1),
})
export type Block = z.infer<typeof blockSchema>

export const daySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  /** I giorni sono un elenco unico, in ordine: la settimana li raggruppa. */
  week: z.int().min(1).max(52).default(1),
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

/** Serie a settimana desiderate per ogni muscolo. */
export const volumeGoalsSchema = z.record(z.string().min(1).max(40), z.object({ min: z.int().min(0).max(60), max: z.int().min(1).max(60) }).refine(g => g.min <= g.max))
export type VolumeGoals = z.infer<typeof volumeGoalsSchema>

/** Bozza dell'editor: può avere giorni vuoti. Gli esercizi vengono aggiunti dal server alla pubblicazione. */
export const programDraftSchema = z.object({
  name: z.string().trim().min(1).max(120),
  exercises: z.array(exerciseSchema).default([]),
  days: z.array(daySchema.extend({ name: z.string().max(80), blocks: z.array(blockSchema).max(40) })).max(200),
  /** Serie a settimana desiderate per ogni muscolo. Le vede solo chi scrive la scheda. */
  volume: volumeGoalsSchema.optional(),
})

export const usedExerciseIds = (content: Pick<ProgramContent, 'days'>): string[] =>
  [...new Set(content.days.flatMap(d => d.blocks).flatMap(b => b.slots).flatMap(s => [s.exerciseId, ...s.alternatives]))]

/** Stima in minuti: 45 secondi per serie più i recuperi. */
export const estimateMinutes = (blocks: Block[]): number => Math.max(1, Math.round(blocks.reduce((total, block) => {
  if (block.timer) return total + circuitSeconds(block)
  const rounds = Math.max(...block.slots.map(s => s.sets))
  return total + block.slots.reduce((n, s) => n + s.sets * 45, 0) + rounds * block.restSeconds
}, 0) / 60))

/** Copia del giorno conservata nella sessione: le modifiche alla scheda non la toccano. */
export const daySnapshotSchema = z.object({ day: daySchema, exercises: z.array(exerciseSchema) })
export type DaySnapshot = z.infer<typeof daySnapshotSchema>

export function snapshotDay(content: ProgramContent, dayId: string): DaySnapshot {
  const day = content.days.find(d => d.id === dayId)
  if (!day) throw new Error(`Giorno sconosciuto: ${dayId}`)
  const used = new Set(day.blocks.flatMap(b => b.slots).flatMap(s => [s.exerciseId, ...s.alternatives]))
  return structuredClone({ day, exercises: content.exercises.filter(e => used.has(e.id)) })
}
