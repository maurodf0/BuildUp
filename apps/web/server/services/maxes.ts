import { resolveLoads, testResults } from '@buildup/shared'
import type { ClientMax, MaxOf, ProgramContent } from '@buildup/shared'
import { and, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { client, clientMax, exercise, programVersion, progressionDecision, setLog, workoutSession } from '../db/schema.ts'

export interface NamedMax extends ClientMax { name: string }
/** Il massimale più recente di ogni esercizio, con quello di prima. */
export async function maxesOf(tx: Tx, organizationId: string, clientId: string): Promise<NamedMax[]> {
  const rows = await tx.select({ exerciseId: clientMax.exerciseId, weightKg: clientMax.weightKg, measuredOn: clientMax.measuredOn, source: clientMax.source, name: exercise.name }).from(clientMax)
    .innerJoin(exercise, eq(exercise.id, clientMax.exerciseId))
    .where(and(eq(clientMax.organizationId, organizationId), eq(clientMax.clientId, clientId))).orderBy(desc(clientMax.createdAt))
  return [...Map.groupBy(rows, r => r.exerciseId).values()]
    .map(([now, before]) => ({ ...now!, weightKg: String(Number(now!.weightKg)), previous: before ? String(Number(before.weightKg)) : null }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
export async function maxLookup(tx: Tx, organizationId: string, clientId: string): Promise<MaxOf> {
  const known = new Map((await maxesOf(tx, organizationId, clientId)).map(m => [m.exerciseId, m.weightKg]))
  return id => known.get(id)
}

/**
 * Riscrive i chili delle percentuali nella scheda che il cliente sta usando. Si parte da ciò che ha già:
 * le modifiche del coach non ancora pubblicate restano in bozza.
 */
export async function recalculate(tx: Tx, organizationId: string, clientId: string): Promise<{ changed: number }> {
  const [version] = await tx.select().from(programVersion).where(and(eq(programVersion.organizationId, organizationId), eq(programVersion.clientId, clientId))).orderBy(desc(programVersion.publishedAt)).limit(1)
  if (!version) return { changed: 0 }
  const steps = new Map(version.content.exercises.map(e => [e.id, e.step]))
  const days = resolveLoads(version.content.days, await maxLookup(tx, organizationId, clientId), id => steps.get(id))
  const loads = (content: Pick<ProgramContent, 'days'>) => content.days.flatMap(d => d.blocks).flatMap(b => b.slots).map(s => s.load)
  const before = loads(version.content)
  const changed = loads({ days }).filter((l, i) => l !== before[i]).length
  if (changed) await tx.insert(programVersion).values({ organizationId, clientId, programId: version.programId, number: version.number + 1, content: { ...version.content, days } })
  return { changed }
}

export interface MaxTest { clientId: string, client: string, sessionId: string, slotId: string, exerciseId: string, exercise: string, from: string | null, to: string, at: number }
/** Test conclusi che il coach deve ancora confermare. */
export async function testsOf(tx: Tx, organizationId: string, clientId?: string): Promise<MaxTest[]> {
  const sessions = await tx.select({ id: workoutSession.id, clientId: workoutSession.clientId, client: client.name, snapshot: workoutSession.snapshot, status: workoutSession.status, startedAt: workoutSession.startedAt }).from(workoutSession)
    .innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, workoutSession.clientId), isNull(client.archivedAt)))
    .where(and(eq(workoutSession.organizationId, organizationId), clientId ? eq(workoutSession.clientId, clientId) : undefined, eq(workoutSession.status, 'completed'),
      gte(workoutSession.startedAt, new Date(Date.now() - 60 * 86_400_000)), sql`jsonb_path_exists(${workoutSession.snapshot}, '$.day.blocks[*].slots[*].test')`))
    .orderBy(desc(workoutSession.startedAt)).limit(100)
  if (!sessions.length) return []
  const ids = sessions.map(s => s.id)
  const sets = Map.groupBy(await tx.select().from(setLog).where(and(eq(setLog.organizationId, organizationId), inArray(setLog.sessionId, ids), isNull(setLog.deletedAt))), s => s.sessionId)
  const decided = new Set((await tx.select().from(progressionDecision).where(and(eq(progressionDecision.organizationId, organizationId), inArray(progressionDecision.sessionId, ids)))).map(d => `${d.sessionId} ${d.slotId}`))
  const known = new Map<string, MaxOf>()
  for (const id of new Set(sessions.map(s => s.clientId))) known.set(id, await maxLookup(tx, organizationId, id))
  return sessions.flatMap(s => testResults({ status: s.status, snapshot: s.snapshot, sets: (sets.get(s.id) ?? []).map(l => ({ ...l, performedAt: l.performedAt.getTime() })) })
    .filter(r => !decided.has(`${s.id} ${r.slotId}`))
    .map(r => ({
      clientId: s.clientId, client: s.client, sessionId: s.id, at: s.startedAt.getTime(), ...r,
      exercise: s.snapshot.exercises.find(e => e.id === r.exerciseId)?.name ?? '', from: known.get(s.clientId)!(r.exerciseId) ?? null,
    })))
}
