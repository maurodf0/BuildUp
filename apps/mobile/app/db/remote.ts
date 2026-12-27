import { activitySchema, appBrandSchema, checkAnswersSchema, checkQuestionsSchema, daySnapshotSchema, decimalSchema, measurementKindSchema, nutritionTargetSchema, programContentSchema } from '@buildup/shared'
import { z } from 'zod'

/** Ciò che il server manda al telefono. Una risposta malformata non entra nel database. */
const setSchema = z.object({
  id: z.uuid(), slotId: z.string(), exerciseId: z.string(), setIndex: z.int(), weightKg: decimalSchema.nullable(),
  amount: z.int(), performedAt: z.number(), rev: z.int(),
})
export const remoteCheckSchema = z.object({
  id: z.uuid(), name: z.string(), questions: checkQuestionsSchema, dueOn: z.string(), answers: checkAnswersSchema.nullable(),
  submittedAt: z.string().nullable(), reply: z.string().nullable(), repliedAt: z.string().nullable(),
})
export type RemoteCheck = z.infer<typeof remoteCheckSchema>
export const remoteStateSchema = z.object({
  coach: z.string(),
  /** Marchio e contatti assenti nei server precedenti. */
  brand: appBrandSchema.shape.brand.default(null).catch(null),
  contact: appBrandSchema.shape.contact.nullable().default(null).catch(null),
  program: z.object({ id: z.uuid(), programId: z.uuid(), number: z.int(), content: programContentSchema, publishedAt: z.number() }).nullable(),
  sessions: z.array(z.object({
    id: z.uuid(), dayId: z.string(), programVersionId: z.uuid(), snapshot: daySnapshotSchema, startedAt: z.number(), endedAt: z.number().nullable(),
    status: z.enum(['active', 'completed']), slots: z.record(z.string(), z.object({ note: z.string().optional(), substituteId: z.string().optional() })), sets: z.array(setSchema),
  })),
  checks: z.array(remoteCheckSchema),
  measurements: z.array(z.object({ id: z.uuid(), kind: measurementKindSchema, value: decimalSchema, measuredOn: z.string() })),
  /** Assente nei server precedenti. */
  activities: z.array(activitySchema).default([]),
  nutrition: nutritionTargetSchema.extend({ since: z.number() }).nullable().default(null),
  consents: z.array(z.object({ kind: z.enum(['health', 'photos', 'import']), textVersion: z.string(), grantedAt: z.string() })),
  photosAvailable: z.boolean(),
})
export type RemoteState = z.infer<typeof remoteStateSchema>
export type RemoteExtras = Pick<RemoteState, 'coach' | 'brand' | 'contact' | 'measurements' | 'activities' | 'nutrition' | 'consents' | 'photosAvailable'>
