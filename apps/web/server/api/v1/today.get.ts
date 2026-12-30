import { packageState } from '@buildup/shared'
import type { Day } from '@buildup/shared'
import { and, asc, desc, eq, gte, isNotNull, isNull, lte, max, sql } from 'drizzle-orm'
import { check, client, formVideo, lead, program, workoutSession } from '../../db/schema.ts'
import { increasesOf } from '../../services/increases.ts'
import { packagesOf } from '../../services/packages.ts'

const DAY = 86_400_000
export default coachHandler({}, async ({ tx, organizationId }) => {
  const people = await tx.select({
    id: client.id, name: client.name, joined: isNotNull(client.userId), createdAt: client.createdAt,
    lastWorkoutAt: max(workoutSession.startedAt),
  }).from(client)
    .leftJoin(workoutSession, and(eq(workoutSession.organizationId, organizationId), eq(workoutSession.clientId, client.id), eq(workoutSession.status, 'completed')))
    .where(and(eq(client.organizationId, organizationId), isNull(client.archivedAt))).groupBy(client.id).orderBy(asc(client.name))

  const trained = await tx.select({
    id: workoutSession.id, clientId: client.id, name: client.name, day: sql<Day>`${workoutSession.snapshot} -> 'day'`,
    startedAt: workoutSession.startedAt, status: workoutSession.status,
    done: sql<Record<string, number>>`coalesce((select jsonb_object_agg(d.slot_id, d.n) from (select slot_id, count(*)::int as n from set_log where session_id = ${workoutSession.id} and deleted_at is null group by slot_id) d), '{}'::jsonb)`,
  }).from(workoutSession).innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, workoutSession.clientId)))
    .where(and(eq(workoutSession.organizationId, organizationId), gte(workoutSession.startedAt, new Date(Date.now() - 2 * DAY)), sql`${workoutSession.status} <> 'discarded'`))
    .orderBy(desc(workoutSession.startedAt)).limit(50)

  const recent = await tx.select({ clientId: workoutSession.clientId, startedAt: workoutSession.startedAt }).from(workoutSession)
    .where(and(eq(workoutSession.organizationId, organizationId), eq(workoutSession.status, 'completed'), gte(workoutSession.startedAt, new Date(Date.now() - 29 * DAY))))
  const byClient = Map.groupBy(recent, r => r.clientId)

  const checks = await tx.select({ id: check.id, clientId: client.id, name: client.name, title: check.name, submittedAt: check.submittedAt })
    .from(check).innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, check.clientId)))
    .where(and(eq(check.organizationId, organizationId), isNotNull(check.submittedAt), isNull(check.repliedAt), isNull(client.archivedAt)))
    .orderBy(asc(check.submittedAt)).limit(50)

  const expiring = await tx.select({ id: program.id, clientId: client.id, name: client.name, title: program.name, endsOn: program.endsOn })
    .from(program).innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, program.clientId)))
    .where(and(eq(program.organizationId, organizationId), isNull(client.archivedAt), lte(program.endsOn, new Date(Date.now() + 7 * DAY).toISOString().slice(0, 10))))
    .orderBy(asc(program.endsOn)).limit(50)

  const soon = new Date(Date.now() + 7 * DAY).toISOString().slice(0, 10)
  const renewals = await tx.select({ id: client.id, name: client.name, renewsOn: client.renewsOn, phone: client.phone }).from(client)
    .where(and(eq(client.organizationId, organizationId), isNull(client.archivedAt), lte(client.renewsOn, soon))).orderBy(asc(client.renewsOn)).limit(50)
  const requests = await tx.select({ id: lead.id, name: lead.name, state: lead.state, nextOn: lead.nextOn, createdAt: lead.createdAt }).from(lead)
    .where(and(eq(lead.organizationId, organizationId), sql`(${lead.state} = 'new' or (${lead.state} in ('contacted', 'trial') and ${lead.nextOn} <= current_date + 1))`)).orderBy(asc(lead.createdAt)).limit(50)

  const increases = Map.groupBy(await increasesOf(tx, organizationId), i => i.clientId)
  const videos = await tx.select({ id: formVideo.id, clientId: client.id, name: client.name, exercise: formVideo.exerciseName, createdAt: formVideo.createdAt }).from(formVideo)
    .innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, formVideo.clientId), isNull(client.archivedAt)))
    .where(and(eq(formVideo.organizationId, organizationId), isNotNull(formVideo.uploadedAt), isNull(formVideo.repliedAt))).orderBy(asc(formVideo.createdAt)).limit(50)
  const names = new Map(people.map(p => [p.id, p.name]))
  // Per ogni cliente conta il pacchetto più recente: uno vecchio e finito non è una scadenza.
  const packages = [...new Map((await packagesOf(tx, organizationId)).toReversed().map(p => [p.clientId, p])).values()]
    .flatMap(p => names.has(p.clientId) ? [{ id: p.id, clientId: p.clientId, name: names.get(p.clientId)!, title: p.title, endsOn: p.endsOn, ...packageState(p, utcDay()) }] : []).filter(p => p.state !== 'open')

  const idle = people.filter(p => p.joined && Date.now() - (p.lastWorkoutAt ?? p.createdAt).getTime() > 7 * DAY)
    .map(p => ({ id: p.id, name: p.name, lastWorkoutAt: p.lastWorkoutAt }))
  return { clients: people.length, waiting: people.filter(p => !p.joined).map(p => ({ id: p.id, name: p.name })), trained, idle, checks, expiring, renewals, requests, videos, packages,
    increases: [...increases].map(([id, list]) => ({ id, name: list[0]!.client, count: list.length })),
    rhythm: people.filter(p => p.joined).map(p => ({ id: p.id, name: p.name, times: (byClient.get(p.id) ?? []).map(r => r.startedAt.getTime()) })) }
})
