import { adherence, addDays, isFree, weekStart } from '@buildup/shared'
import type { Adherence, AdherenceData, Day } from '@buildup/shared'
import { and, desc, eq, gte, inArray, isNotNull, isNull, min, or, sql } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { check, client, dailyLog, measurement, nutritionTarget, programVersion, setLog, workoutSession } from '../db/schema.ts'

export interface ClientAdherence extends Adherence { id: string, name: string, joined: boolean, perWeek: number | null, custom: boolean, /** Punti nel periodo precedente, se si potevano già contare. */ before?: number }

/** Quanti giorni ha una settimana della scheda. Una scheda di più settimane può averne di diverse: vale la più piena. */
const perWeek = (days: Day[]) => Math.min(7, Math.max(0, ...[...Map.groupBy(days, d => d.week).values()].map(w => w.length)))

/**
 * Aderenza di uno o più clienti attivi, calcolata ogni volta dai dati. Non si salva alcun punteggio.
 * Una lettura per tabella, qualunque sia il numero di clienti.
 */
export async function adherenceOf(tx: Tx, organizationId: string, weeks: number, only?: string, now = Date.now()): Promise<ClientAdherence[]> {
  const people = await tx.select({ id: client.id, name: client.name, joined: isNotNull(client.userId).mapWith(Boolean), habits: client.habits, habitsSince: client.habitsSince, weekly: client.weeklyWorkouts, person: client.person })
    .from(client).where(and(eq(client.organizationId, organizationId), only ? eq(client.id, only) : isNull(client.archivedAt))).orderBy(client.name)
  if (!people.length) return []
  const ids = people.map(p => p.id)
  const from = addDays(weekStart(now), -14 * weeks)
  const start = new Date(from)
  const day = utcDay(from - 86_400_000)

  const first = await tx.select({ clientId: workoutSession.clientId, at: min(workoutSession.startedAt) }).from(workoutSession)
    .where(and(eq(workoutSession.organizationId, organizationId), inArray(workoutSession.clientId, ids), eq(workoutSession.status, 'completed'))).groupBy(workoutSession.clientId)
  const published = await tx.select({ clientId: programVersion.clientId, at: min(programVersion.publishedAt) }).from(programVersion)
    .where(and(eq(programVersion.organizationId, organizationId), inArray(programVersion.clientId, ids))).groupBy(programVersion.clientId)
  const latest = await tx.selectDistinctOn([programVersion.clientId], { clientId: programVersion.clientId, content: programVersion.content }).from(programVersion)
    .where(and(eq(programVersion.organizationId, organizationId), inArray(programVersion.clientId, ids))).orderBy(programVersion.clientId, desc(programVersion.publishedAt))
  const sessions = await tx.select({ id: workoutSession.id, clientId: workoutSession.clientId, programVersionId: workoutSession.programVersionId, day: sql<Day>`${workoutSession.snapshot} -> 'day'`, startedAt: workoutSession.startedAt, status: workoutSession.status }).from(workoutSession)
    .where(and(eq(workoutSession.organizationId, organizationId), inArray(workoutSession.clientId, ids), eq(workoutSession.status, 'completed'), gte(workoutSession.startedAt, start)))
  const sets = Map.groupBy(sessions.length
    ? await tx.select({ sessionId: setLog.sessionId, slotId: setLog.slotId, setIndex: setLog.setIndex, rir: setLog.rir }).from(setLog)
        .where(and(eq(setLog.organizationId, organizationId), inArray(setLog.sessionId, sessions.map(s => s.id)), isNull(setLog.deletedAt)))
    : [], s => s.sessionId)
  const targets = await tx.select().from(nutritionTarget).where(and(eq(nutritionTarget.organizationId, organizationId), inArray(nutritionTarget.clientId, ids), or(isNull(nutritionTarget.endedAt), gte(nutritionTarget.endedAt, start)))).orderBy(desc(nutritionTarget.createdAt))
  const daily = await tx.select({ clientId: dailyLog.clientId, day: dailyLog.day, kind: dailyLog.kind, value: dailyLog.value }).from(dailyLog).where(and(eq(dailyLog.organizationId, organizationId), inArray(dailyLog.clientId, ids), gte(dailyLog.day, day)))
  const checks = await tx.select({ clientId: check.clientId, dueOn: check.dueOn, submittedAt: check.submittedAt }).from(check).where(and(eq(check.organizationId, organizationId), inArray(check.clientId, ids), gte(check.dueOn, day)))
  const weights = await tx.select({ clientId: measurement.clientId, day: measurement.measuredOn }).from(measurement).where(and(eq(measurement.organizationId, organizationId), inArray(measurement.clientId, ids), eq(measurement.kind, 'weight'), gte(measurement.measuredOn, day)))

  return people.map((p) => {
    const own = <T extends { clientId: string }>(list: T[]) => list.filter(x => x.clientId === p.id)
    const content = own(latest)[0]?.content
    const asked = p.weekly ?? (content ? perWeek(content.days) : 0)
    const data: AdherenceData = {
      perWeek: content && asked ? asked : null,
      // Finché non accetta l'invito non ha saltato nulla.
      since: p.joined ? (own(first)[0]?.at ?? own(published)[0]?.at)?.getTime() ?? null : null,
      sessions: own(sessions).map(s => ({ free: isFree(s), day: s.day, startedAt: s.startedAt.getTime(), status: s.status, sets: sets.get(s.id) ?? [] })),
      targets: own(targets).map(x => ({ kcal: x.kcal, protein: x.protein, carbs: x.carbs, fat: x.fat, note: '', plan: x.plan, since: x.createdAt.getTime(), until: x.endedAt?.getTime() ?? null })),
      daily: own(daily), habits: p.habits, habitsSince: p.habitsSince?.getTime() ?? null,
      checks: own(checks).map(c => ({ dueOn: c.dueOn, submittedAt: c.submittedAt?.getTime() ?? null })), weightDays: own(weights).map(w => w.day), hasPerson: p.person !== null,
    }
    const result = adherence(data, weeks, now)
    return { id: p.id, name: p.name, joined: p.joined, perWeek: data.perWeek, custom: p.weekly !== null, ...result, before: adherence(data, weeks, result.from).score }
  })
}
