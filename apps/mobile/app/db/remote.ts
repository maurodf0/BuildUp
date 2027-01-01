import { ANSWERS, AREAS, activitySchema, appBrandSchema, foldsSchema, personSchema, phasePlanSchema, setExtraSchema, CONSENT_KINDS, dailySchema, habitGoalsSchema, checkAnswersSchema, checkQuestionsSchema, daySnapshotSchema, decimalSchema, exerciseSchema, goalViewSchema, maxInputSchema, measurementKindSchema, nutritionTargetSchema, programContentSchema } from '@buildup/shared'
import { z } from 'zod'

/** Ciò che il server manda al telefono. Una risposta malformata non entra nel database. */
const setSchema = z.object({
  id: z.uuid(), slotId: z.string(), exerciseId: z.string(), setIndex: z.int(), weightKg: decimalSchema.nullable(),
  amount: z.int(), performedAt: z.number(), rev: z.int(),
  rir: z.int().nullable().default(null).catch(null), extra: z.array(setExtraSchema).default([]).catch([]),
})
export const remoteCheckSchema = z.object({
  id: z.uuid(), name: z.string(), questions: checkQuestionsSchema, dueOn: z.string(), answers: checkAnswersSchema.nullable(),
  submittedAt: z.string().nullable(), reply: z.string().nullable(), repliedAt: z.string().nullable(),
})
export type RemoteCheck = z.infer<typeof remoteCheckSchema>
const versionSchema = z.object({ id: z.uuid(), programId: z.uuid(), number: z.int(), content: programContentSchema, publishedAt: z.number() })
export const remoteStateSchema = z.object({
  coach: z.string(),
  /** Marchio e contatti assenti nei server precedenti. */
  brand: appBrandSchema.shape.brand.default(null).catch(null),
  contact: appBrandSchema.shape.contact.nullable().default(null).catch(null),
  program: versionSchema.nullable(),
  sessions: z.array(z.object({
    id: z.uuid(), dayId: z.string(), programVersionId: z.uuid(), snapshot: daySnapshotSchema, startedAt: z.number(), endedAt: z.number().nullable(),
    status: z.enum(['active', 'completed']), slots: z.record(z.string(), z.object({ note: z.string().optional(), substituteId: z.string().optional() })), sets: z.array(setSchema),
  })),
  checks: z.array(remoteCheckSchema),
  measurements: z.array(z.object({ id: z.uuid(), kind: measurementKindSchema, value: decimalSchema, measuredOn: z.string() })),
  /** Assente nei server precedenti. */
  activities: z.array(activitySchema).default([]),
  nutrition: nutritionTargetSchema.extend({ since: z.number() }).nullable().default(null),
  /** Da qui in giù: assenti nei server precedenti. Un valore non valido non deve bloccare la sincronizzazione delle serie. */
  habits: habitGoalsSchema.nullable().default(null).catch(null),
  daily: z.array(dailySchema).default([]).catch([]),
  muscles: z.record(z.string(), z.string()).default({}).catch({}),
  pack: z.object({ title: z.string(), sessions: z.int().nullable(), uses: z.array(z.string()), endsOn: z.string().nullable() }).nullable().default(null).catch(null),
  notify: z.boolean().default(true),
  pushAvailable: z.boolean().default(false),
  noticesAvailable: z.boolean().default(false),
  person: personSchema.nullable().default(null).catch(null),
  phases: phasePlanSchema.nullable().default(null).catch(null),
  pains: z.array(z.object({ id: z.uuid(), exerciseName: z.string(), area: z.enum(AREAS).catch('other'), level: z.int(), note: z.string(), at: z.number(), handled: z.boolean() })).default([]).catch([]),
  folds: z.array(foldsSchema).default([]).catch([]),
  maxes: z.array(maxInputSchema.extend({ name: z.string(), previous: z.string().nullable() })).default([]).catch([]),
  /** Incontri dei gruppi di cui fa parte. */
  events: z.array(z.object({ id: z.uuid(), group: z.string(), title: z.string(), startsAt: z.number(), minutes: z.int(), place: z.string(), answer: z.enum(ANSWERS).nullable().catch(null) })).default([]).catch([]),
  goals: z.array(goalViewSchema).default([]).catch([]),
  path: z.object({ name: z.string(), startsOn: z.iso.date(), weeks: z.int() }).nullable().default(null).catch(null),
  consents: z.array(z.object({ kind: z.enum(CONSENT_KINDS), textVersion: z.string(), grantedAt: z.string() })),
  photosAvailable: z.boolean(),
  /** Chi si allena da solo scrive le proprie schede. */
  solo: z.boolean().default(false),
  programs: z.array(versionSchema).default([]).catch([]),
  /** Può andare fuori scheda: lo decide il coach. */
  freeWorkouts: z.boolean().default(true).catch(true),
  library: z.array(exerciseSchema).default([]).catch([]),
  /** Presente solo se il coach l'ha chiesta. */
  review: z.object({ text: z.string().nullable(), shownName: z.string().nullable(), sent: z.boolean(), published: z.boolean() }).nullable().default(null).catch(null),
})
export type RemoteState = z.infer<typeof remoteStateSchema>
/** Ciò che non ha una tabella sul telefono: si conserva insieme, così un campo nuovo non si può dimenticare. */
export type RemoteExtras = Omit<RemoteState, 'program' | 'programs' | 'sessions' | 'checks'>
export const extrasOf = ({ program: _, programs: __, sessions: ___, checks: ____, ...extras }: RemoteState): RemoteExtras => extras
