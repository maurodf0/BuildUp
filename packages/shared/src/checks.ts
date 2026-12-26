import { z } from 'zod'
import { decimalSchema } from './program.ts'

export const checkQuestionSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().trim().min(1).max(200),
  kind: z.enum(['scale', 'number', 'text', 'yesno', 'weight', 'photos']),
  /** Solo per le risposte numeriche: ore, passi, bicchieri. */
  unit: z.string().trim().max(12).optional(),
  required: z.boolean().default(false),
})
export type CheckQuestion = z.infer<typeof checkQuestionSchema>
export const checkQuestionsSchema = z.array(checkQuestionSchema).min(1).max(30)

export const checkAnswersSchema = z.record(z.string(), z.union([
  z.object({ kind: z.literal('scale'), value: z.int().min(1).max(10) }),
  z.object({ kind: z.literal('number'), value: decimalSchema }),
  z.object({ kind: z.literal('text'), value: z.string().trim().max(4000) }),
  z.object({ kind: z.literal('yesno'), value: z.boolean() }),
  z.object({ kind: z.literal('weight'), value: decimalSchema }),
  z.object({ kind: z.literal('photos'), value: z.array(z.uuid()).max(3) }),
]))
export type CheckAnswers = z.infer<typeof checkAnswersSchema>

/** Restituisce gli id delle domande con risposta mancante o del tipo sbagliato. */
export function invalidAnswers(questions: CheckQuestion[], answers: CheckAnswers): string[] {
  const known = new Set(questions.map(q => q.id))
  const unknown = Object.keys(answers).filter(id => !known.has(id))
  const wrong = questions.filter((q) => {
    const answer = answers[q.id]
    if (!answer) return q.required
    if (answer.kind !== q.kind) return true
    return q.required && (answer.value === '' || (Array.isArray(answer.value) && answer.value.length === 0))
  }).map(q => q.id)
  return [...unknown, ...wrong]
}

export const measurementKindSchema = z.enum(['weight', 'waist', 'chest', 'hips', 'arm', 'thigh'])
export type MeasurementKind = z.infer<typeof measurementKindSchema>
