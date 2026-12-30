import { CONSENT_VERSIONS, syncOperationSchema } from '@buildup/shared'
import type { SyncOperation, SyncOutcome } from '@buildup/shared'
import { and, eq, gte, isNull, sql } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { consent, painReport, programVersion, setLog, setLogRevision, syncOp, workoutSession } from '../db/schema.ts'

export interface SyncScope { tx: Tx, organizationId: string, clientId: string }
const reject = (reason: Extract<SyncOutcome, { status: 'rejected' }>['reason']): SyncOutcome => ({ status: 'rejected', reason })
const canonical = (value: string | null) => value === null ? null : String(Number(value))

/**
 * Applica un'operazione al massimo una volta. `sync_op` viene scritta per prima, nella stessa transazione:
 * un secondo invio contemporaneo aspetta il primo e poi ne restituisce l'esito.
 */
export async function applyOnce(scope: SyncScope, raw: unknown): Promise<{ opId: string, outcome: SyncOutcome }> {
  const parsed = syncOperationSchema.safeParse(raw)
  if (!parsed.success) {
    const opId = typeof raw === 'object' && raw !== null && 'opId' in raw ? String(raw.opId).slice(0, 64) : ''
    return { opId, outcome: reject('invalid') }
  }
  const op = parsed.data
  const { tx, organizationId, clientId } = scope
  const key = and(eq(syncOp.clientId, clientId), eq(syncOp.opId, op.opId))
  const inserted = await tx.insert(syncOp).values({ organizationId, clientId, opId: op.opId, kind: op.kind }).onConflictDoNothing().returning({ opId: syncOp.opId })
  if (!inserted.length) {
    const [stored] = await tx.select({ outcome: syncOp.outcome }).from(syncOp).where(key)
    return { opId: op.opId, outcome: stored!.outcome! }
  }
  const outcome = await apply(scope, op)
  await tx.update(syncOp).set({ outcome }).where(key)
  return { opId: op.opId, outcome }
}

async function apply(scope: SyncScope, op: SyncOperation): Promise<SyncOutcome> {
  const { tx, organizationId, clientId } = scope
  const own = { organizationId, clientId }
  const findSession = async (id: string) => (await tx.select({ id: workoutSession.id, status: workoutSession.status }).from(workoutSession)
    .where(and(eq(workoutSession.organizationId, organizationId), eq(workoutSession.clientId, clientId), eq(workoutSession.id, id))).for('update'))[0]

  if (op.kind === 'session.start') {
    const [version] = await tx.select({ id: programVersion.id }).from(programVersion).where(and(
      eq(programVersion.organizationId, organizationId), eq(programVersion.clientId, clientId), eq(programVersion.id, op.payload.programVersionId)))
    if (!version) return reject('unknown_program')
    await tx.insert(workoutSession).values({
      ...own, id: op.entityId, programVersionId: op.payload.programVersionId, dayId: op.payload.snapshot.day.id,
      snapshot: op.payload.snapshot, startedAt: new Date(op.payload.startedAt),
    }).onConflictDoNothing()
    return await findSession(op.entityId) ? { status: 'applied' } : reject('invalid')
  }

  if (op.kind === 'pain.put') {
    const [allowed] = await tx.select({ id: consent.id }).from(consent).where(and(eq(consent.organizationId, organizationId), eq(consent.clientId, clientId), eq(consent.kind, 'health'), gte(consent.textVersion, CONSENT_VERSIONS.health), isNull(consent.revokedAt)))
    if (!allowed) return reject('invalid')
    const { at, sessionId, ...pain } = op.payload
    const created = await tx.insert(painReport).values({ ...own, ...pain, id: op.entityId, at: new Date(at), sessionId: sessionId && await findSession(sessionId) ? sessionId : null }).onConflictDoNothing().returning({ id: painReport.id })
    return created.length ? { status: 'applied' } : reject('invalid')
  }

  if (op.kind === 'set.detail') {
    if (!await findSession(op.payload.sessionId)) return reject('unknown_session')
    const [current] = await tx.select().from(setLog).where(and(
      eq(setLog.organizationId, organizationId), eq(setLog.clientId, clientId), eq(setLog.sessionId, op.payload.sessionId), eq(setLog.id, op.entityId))).for('update')
    if (!current) return reject('unknown_set')
    const { rir, extra } = op.payload
    await tx.insert(setLogRevision).values({ ...own, opId: op.opId, setId: current.id, baseRev: current.rev, outcome: 'applied', weightKg: current.weightKg, amount: current.amount, deleted: current.deletedAt !== null, detail: { rir, extra } })
    await tx.update(setLog).set({ rir, extra }).where(eq(setLog.id, current.id))
    return { status: 'applied' }
  }

  if (op.kind === 'set.put' || op.kind === 'set.delete') {
    if (!await findSession(op.payload.sessionId)) return reject('unknown_session')
    const [current] = await tx.select().from(setLog).where(and(
      eq(setLog.organizationId, organizationId), eq(setLog.clientId, clientId), eq(setLog.sessionId, op.payload.sessionId), eq(setLog.id, op.entityId))).for('update')
    const values = op.kind === 'set.put' ? { weightKg: op.payload.weightKg, amount: op.payload.amount } : { weightKg: null, amount: null }
    const revision = { ...own, opId: op.opId, setId: op.entityId, baseRev: op.baseRev, ...values, deleted: op.kind === 'set.delete' }

    if (!current) {
      if (op.kind === 'set.delete') return reject('unknown_set')
      const { slotId, exerciseId, setIndex, weightKg, amount, performedAt, sessionId } = op.payload
      const created = await tx.insert(setLog).values({ ...own, id: op.entityId, sessionId, slotId, exerciseId, setIndex, weightKg, amount, performedAt: new Date(performedAt) })
        .onConflictDoNothing().returning({ id: setLog.id })
      if (!created.length) return reject('invalid')
      await tx.insert(setLogRevision).values({ ...revision, outcome: 'applied' })
      return { status: 'applied', rev: 1 }
    }
    if (current.rev !== op.baseRev) {
      // Qualcun altro è arrivato prima: si conserva il valore ricevuto e si lascia scegliere il cliente.
      await tx.insert(setLogRevision).values({ ...revision, outcome: 'conflict' })
      return { status: 'conflict', current: { weightKg: canonical(current.weightKg), amount: current.amount, rev: current.rev, deleted: current.deletedAt !== null } }
    }
    await tx.update(setLog).set({
      rev: current.rev + 1,
      ...(op.kind === 'set.put' ? { weightKg: op.payload.weightKg, amount: op.payload.amount, deletedAt: null } : { deletedAt: new Date(op.createdAt) }),
    }).where(eq(setLog.id, current.id))
    await tx.insert(setLogRevision).values({ ...revision, outcome: 'applied' })
    return { status: 'applied', rev: current.rev + 1 }
  }

  if (!await findSession(op.entityId)) return reject('unknown_session')
  const where = and(eq(workoutSession.clientId, clientId), eq(workoutSession.id, op.entityId))
  if (op.kind === 'session.finish') {
    await tx.update(workoutSession).set({ status: op.payload.status, endedAt: new Date(op.payload.endedAt) }).where(where)
    return { status: 'applied' }
  }
  const change = op.kind === 'session.note' ? { note: op.payload.text } : { substituteId: op.payload.exerciseId }
  const { slotId } = op.payload
  await tx.update(workoutSession).set({
    slots: sql`${workoutSession.slots} || jsonb_build_object(${slotId}::text, coalesce(${workoutSession.slots} -> ${slotId}::text, '{}'::jsonb) || ${JSON.stringify(change)}::jsonb)`,
  }).where(where)
  return { status: 'applied' }
}
