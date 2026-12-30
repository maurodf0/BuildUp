import type { Activity, LoggedSet } from '@buildup/shared'
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { activity, setLog, workoutSession } from '../db/schema.ts'

export interface SessionWithSets {
  id: string
  dayId: string
  programVersionId: string
  snapshot: typeof workoutSession.$inferSelect['snapshot']
  slots: typeof workoutSession.$inferSelect['slots']
  startedAt: number
  endedAt: number | null
  status: string
  sets: LoggedSet[]
}

export async function sessionsOf(tx: Tx, organizationId: string, clientId: string, limit: number): Promise<SessionWithSets[]> {
  const sessions = await tx.select().from(workoutSession)
    .where(and(eq(workoutSession.organizationId, organizationId), eq(workoutSession.clientId, clientId), inArray(workoutSession.status, ['active', 'completed'])))
    .orderBy(desc(workoutSession.startedAt)).limit(limit)
  if (!sessions.length) return []
  const sets = await tx.select().from(setLog)
    .where(and(eq(setLog.organizationId, organizationId), eq(setLog.clientId, clientId), inArray(setLog.sessionId, sessions.map(s => s.id)), isNull(setLog.deletedAt)))
    .orderBy(asc(setLog.performedAt))
  const bySession = Map.groupBy(sets, s => s.sessionId)
  return sessions.map(s => ({
    id: s.id, dayId: s.dayId, programVersionId: s.programVersionId, snapshot: s.snapshot, slots: s.slots, status: s.status,
    startedAt: s.startedAt.getTime(), endedAt: s.endedAt?.getTime() ?? null,
    sets: (bySession.get(s.id) ?? []).map(l => ({
      id: l.id, slotId: l.slotId, exerciseId: l.exerciseId, setIndex: l.setIndex, weightKg: l.weightKg === null ? null : String(Number(l.weightKg)),
      amount: l.amount, performedAt: l.performedAt.getTime(), rev: l.rev, rir: l.rir, extra: l.extra,
    })),
  }))
}

/** Attività di altre app, dalla più recente. */
export async function activitiesOf(tx: Tx, organizationId: string, clientId: string, limit = 200): Promise<Activity[]> {
  const rows = await tx.select().from(activity).where(and(eq(activity.organizationId, organizationId), eq(activity.clientId, clientId))).orderBy(desc(activity.startedAt)).limit(limit)
  return rows.map(a => ({ externalId: a.externalId, kind: a.kind, startedAt: a.startedAt.getTime(), endedAt: a.endedAt.getTime(), source: a.source }))
}
