import { z } from 'zod'
import { painSchema } from './person.ts'
import { blockSchema, daySnapshotSchema, decimalSchema, exerciseSchema, programContentSchema } from './program.ts'

const uuid = z.uuid()
const instant = z.int().positive()

export const setExtraSchema = z.object({ weightKg: decimalSchema.nullable(), amount: z.int().min(1).max(9999) })

/** Operazioni accodate sul telefono. `opId` è la chiave di idempotenza dell'invio (fase 5). */
export const syncOperationSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('session.start'), opId: uuid, entityId: uuid, createdAt: instant,
    /** Allenamento libero: `programVersionId` è uguale a `entityId`. */
    payload: z.object({ programVersionId: z.string(), startedAt: instant, snapshot: daySnapshotSchema }),
  }),
  z.object({
    kind: z.literal('session.finish'), opId: uuid, entityId: uuid, createdAt: instant,
    payload: z.object({ endedAt: instant, status: z.enum(['completed', 'discarded']) }),
  }),
  z.object({
    kind: z.literal('session.note'), opId: uuid, entityId: uuid, createdAt: instant,
    payload: z.object({ slotId: z.string(), text: z.string().max(2000) }),
  }),
  z.object({
    kind: z.literal('session.substitute'), opId: uuid, entityId: uuid, createdAt: instant,
    payload: z.object({ slotId: z.string(), exerciseId: z.string() }),
  }),
  z.object({
    kind: z.literal('set.put'), opId: uuid, entityId: uuid, createdAt: instant,
    /** Revisione su cui si basa la modifica: 0 per una serie nuova. Serve a rilevare i conflitti. */
    baseRev: z.int().min(0),
    payload: z.object({
      sessionId: uuid, slotId: z.string(), exerciseId: z.string(), setIndex: z.int().min(0),
      weightKg: decimalSchema.nullable(), amount: z.int().min(0).max(9999), performedAt: instant,
    }),
  }),
  z.object({
    kind: z.literal('set.delete'), opId: uuid, entityId: uuid, createdAt: instant,
    baseRev: z.int().min(1), payload: z.object({ sessionId: uuid }),
  }),
  /** Sforzo e mini-serie. Non toccano peso e ripetizioni, quindi non possono creare un conflitto: vale l'ultimo invio. */
  z.object({
    kind: z.literal('set.detail'), opId: uuid, entityId: uuid, createdAt: instant,
    payload: z.object({ sessionId: uuid, rir: z.int().min(0).max(10).nullable(), extra: z.array(setExtraSchema).max(6) }),
  }),
  /** Fuori scheda: cambiano solo la copia del giorno di questo allenamento, mai la scheda. */
  z.object({ kind: z.literal('session.add'), opId: uuid, entityId: uuid, createdAt: instant, payload: z.object({ block: blockSchema, exercise: exerciseSchema }) }),
  z.object({ kind: z.literal('session.sets'), opId: uuid, entityId: uuid, createdAt: instant, payload: z.object({ slotId: z.string(), sets: z.int().min(1).max(20) }) }),
  z.object({ kind: z.literal('session.remove'), opId: uuid, entityId: uuid, createdAt: instant, payload: z.object({ slotId: z.string() }) }),
  /** Schede scritte da chi si allena da solo. Ogni salvataggio è una versione nuova: `entityId` è il suo id. */
  z.object({ kind: z.literal('program.put'), opId: uuid, entityId: uuid, createdAt: instant, payload: z.object({ programId: uuid, content: programContentSchema }) }),
  z.object({ kind: z.literal('program.remove'), opId: uuid, entityId: uuid, createdAt: instant, payload: z.object({}) }),
  z.object({ kind: z.literal('pain.put'), opId: uuid, entityId: uuid, createdAt: instant, payload: painSchema }),
])
export type SyncOperation = z.infer<typeof syncOperationSchema>

export const syncOutcomeSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('applied'), rev: z.int().optional() }),
  /** Il valore corrente non è cambiato: quello ricevuto è conservato e il cliente sceglie. */
  z.object({
    status: z.literal('conflict'),
    current: z.object({ weightKg: decimalSchema.nullable(), amount: z.int(), rev: z.int(), deleted: z.boolean() }),
  }),
  z.object({ status: z.literal('rejected'), reason: z.enum(['unknown_session', 'unknown_set', 'unknown_program', 'invalid']) }),
])
export type SyncOutcome = z.infer<typeof syncOutcomeSchema>

export const syncRequestSchema = z.object({ operations: z.array(z.unknown()).min(1).max(100) })
export const syncResponseSchema = z.object({
  results: z.array(z.object({ opId: z.string(), outcome: syncOutcomeSchema })),
})
