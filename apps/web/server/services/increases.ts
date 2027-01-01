import { applyLoads, daySlots, proposeLoads } from '@buildup/shared'
import type { Day, Exercise, LoadProposal, ProgramContent } from '@buildup/shared'
import { and, desc, eq, gte, inArray, isNull } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { client, program, programVersion, progressionDecision, setLog, workoutSession } from '../db/schema.ts'

export interface Increase extends LoadProposal { clientId: string, client: string, programId: string, exercise: string, day: string, at: number }

export const lastVersions = (tx: Tx, organizationId: string, clientId?: string) =>
  tx.selectDistinctOn([programVersion.clientId], { clientId: programVersion.clientId, programId: programVersion.programId, content: programVersion.content }).from(programVersion)
    .where(and(eq(programVersion.organizationId, organizationId), clientId ? eq(programVersion.clientId, clientId) : undefined)).orderBy(programVersion.clientId, desc(programVersion.publishedAt))

/** Aumenti da confermare, calcolati ogni volta dai risultati: per ogni giorno conta solo l'ultimo allenamento concluso. */
export async function increasesOf(tx: Tx, organizationId: string, clientId?: string): Promise<Increase[]> {
  const versions = (await lastVersions(tx, organizationId, clientId)).filter(v => v.content.days.some(d => daySlots(d).some(s => s.progression)))
  if (!versions.length) return []
  const sessions = await tx.select({ id: workoutSession.id, clientId: workoutSession.clientId, client: client.name, dayId: workoutSession.dayId, snapshot: workoutSession.snapshot, startedAt: workoutSession.startedAt, status: workoutSession.status, programId: programVersion.programId })
    .from(workoutSession)
    .innerJoin(programVersion, and(eq(programVersion.organizationId, organizationId), eq(programVersion.id, workoutSession.programVersionId)))
    .innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, workoutSession.clientId), isNull(client.archivedAt)))
    .where(and(eq(workoutSession.organizationId, organizationId), inArray(workoutSession.programVersionId, tx.select({ id: programVersion.id }).from(programVersion).where(and(eq(programVersion.organizationId, organizationId), inArray(programVersion.programId, versions.map(v => v.programId))))),
      eq(workoutSession.status, 'completed'), gte(workoutSession.startedAt, new Date(Date.now() - 28 * 86_400_000))))
    .orderBy(desc(workoutSession.startedAt))
  const latest = [...new Map(sessions.toReversed().map(s => [`${s.clientId} ${s.dayId}`, s])).values()]
  if (!latest.length) return []
  const ids = latest.map(s => s.id)
  const sets = Map.groupBy(await tx.select().from(setLog).where(and(eq(setLog.organizationId, organizationId), inArray(setLog.sessionId, ids), isNull(setLog.deletedAt))), s => s.sessionId)
  const decided = new Set((await tx.select().from(progressionDecision).where(and(eq(progressionDecision.organizationId, organizationId), inArray(progressionDecision.sessionId, ids)))).map(d => `${d.sessionId} ${d.slotId}`))
  return latest.flatMap((s) => {
    const version = versions.find(v => v.clientId === s.clientId && v.programId === s.programId)
    if (!version) return []
    // Vale la regola attuale del coach, anche se l'ha scritta dopo l'allenamento.
    const rules = new Map(version.content.days.flatMap(daySlots).map(x => [x.id, x.progression]))
    const day = { ...s.snapshot.day, blocks: s.snapshot.day.blocks.map(b => ({ ...b, slots: b.slots.map(x => ({ ...x, progression: rules.get(x.id) })) })) }
    const done = (sets.get(s.id) ?? []).map(l => ({ ...l, weightKg: l.weightKg === null ? null : String(Number(l.weightKg)), performedAt: l.performedAt.getTime() }))
    return proposeLoads({ id: s.id, startedAt: s.startedAt.getTime(), status: s.status, snapshot: { ...s.snapshot, day }, sets: done }, version.content.days)
      .filter(p => !decided.has(`${p.sessionId} ${p.slotId}`))
      .map(p => ({ ...p, clientId: s.clientId, client: s.client, programId: version.programId, day: s.snapshot.day.name, at: s.startedAt.getTime(), exercise: version.content.exercises.find(e => e.id === p.exerciseId)?.name ?? '' }))
  })
}

export const publishLoads = (tx: Tx, organizationId: string, clientId: string, changes: Increase[]): Promise<void> =>
  publishDays(tx, organizationId, clientId, changes[0]!.programId, days => applyLoads(days, changes))

/** Pubblica una modifica partendo da ciò che il cliente ha già. Ciò che il coach non ha ancora pubblicato resta in bozza, con la stessa modifica. */
export async function publishDays(tx: Tx, organizationId: string, clientId: string, programId: string, edit: (days: Day[]) => Day[], added?: Exercise): Promise<void> {
  const own = and(eq(program.organizationId, organizationId), eq(program.id, programId), eq(program.clientId, clientId))
  const [found] = await tx.select().from(program).where(own).for('update')
  const [version] = await tx.select().from(programVersion).where(and(eq(programVersion.organizationId, organizationId), eq(programVersion.programId, programId))).orderBy(desc(programVersion.number)).limit(1)
  if (!found || !version) throw notFound()
  const { exercises } = version.content
  const content: ProgramContent = { ...version.content, exercises: added && !exercises.some(e => e.id === added.id) ? [...exercises, added] : exercises, days: edit(version.content.days) }
  const rev = found.draftRev + 1
  await tx.insert(programVersion).values({ organizationId, clientId, programId, number: version.number + 1, content })
  await tx.update(program).set({ draft: { ...found.draft, days: edit(found.draft.days) }, draftRev: rev, ...(found.publishedRev === found.draftRev ? { publishedRev: rev } : {}), updatedAt: new Date() }).where(own)
}
