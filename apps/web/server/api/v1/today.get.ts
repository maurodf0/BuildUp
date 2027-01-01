import { addDays, attendance, datedPhases, loadJump, packageState, pathEnd, weekStart } from '@buildup/shared'
import type { Day } from '@buildup/shared'
import { and, asc, count, desc, eq, gte, isNotNull, isNull, lte, max, sql } from 'drizzle-orm'
import { check, client, clientPath, exercise, formVideo, invite, lead, painReport, program, programVersion, review, setLog, workoutSession } from '../../db/schema.ts'
import { eventsOf } from '../../services/groups.ts'
import { increasesOf } from '../../services/increases.ts'
import { advancePaths } from '../../services/paths.ts'
import { stallsOf } from '../../services/stalls.ts'
import { testsOf } from '../../services/maxes.ts'
import { packagesOf } from '../../services/packages.ts'

const DAY = 86_400_000
export default coachHandler({}, async ({ tx, organizationId }) => {
  await advancePaths(tx, organizationId)
  const people = await tx.select({
    id: client.id, name: client.name, joined: isNotNull(client.userId), person: client.person, phases: client.phases, createdAt: client.createdAt,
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
    .where(and(eq(workoutSession.organizationId, organizationId), eq(workoutSession.status, 'completed'), gte(workoutSession.startedAt, new Date(Date.now() - 43 * DAY))))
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

  const raises = await increasesOf(tx, organizationId)
  const increases = Map.groupBy(raises, i => i.clientId)
  const stalls = Map.groupBy(await stallsOf(tx, organizationId, raises), s => s.clientId)
  const videos = await tx.select({ id: formVideo.id, clientId: client.id, name: client.name, exercise: formVideo.exerciseName, createdAt: formVideo.createdAt }).from(formVideo)
    .innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, formVideo.clientId), isNull(client.archivedAt)))
    .where(and(eq(formVideo.organizationId, organizationId), isNotNull(formVideo.uploadedAt), isNull(formVideo.repliedAt))).orderBy(asc(formVideo.createdAt)).limit(50)
  const names = new Map(people.map(p => [p.id, p.name]))
  // Per ogni cliente conta il pacchetto più recente: uno vecchio e finito non è una scadenza.
  const packages = [...new Map((await packagesOf(tx, organizationId)).toReversed().map(p => [p.clientId, p])).values()]
    .flatMap(p => names.has(p.clientId) ? [{ id: p.id, clientId: p.clientId, name: names.get(p.clientId)!, title: p.title, endsOn: p.endsOn, ...packageState(p, utcDay()) }] : []).filter(p => p.state !== 'open')

  const pains = await tx.select({ id: painReport.id, clientId: client.id, name: client.name, exercise: painReport.exerciseName, area: painReport.area, level: painReport.level, at: painReport.at }).from(painReport)
    .innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, painReport.clientId), isNull(client.archivedAt)))
    .where(and(eq(painReport.organizationId, organizationId), isNull(painReport.handledAt))).orderBy(desc(painReport.level), desc(painReport.at)).limit(50)
  const days = await tx.selectDistinctOn([programVersion.clientId], { clientId: programVersion.clientId, n: sql<number>`(select count(*)::int from jsonb_array_elements(${programVersion.content} -> 'days') d where coalesce(d ->> 'week', '1') = '1')` })
    .from(programVersion).where(eq(programVersion.organizationId, organizationId)).orderBy(programVersion.clientId, desc(programVersion.publishedAt))
  const today = utcDay()
  const reviews = await tx.select({ id: client.id, name: client.name, sentAt: review.sentAt }).from(review)
    .innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, review.clientId), isNull(client.archivedAt)))
    .where(and(eq(review.organizationId, organizationId), isNotNull(review.sentAt), isNull(review.publishedAt))).orderBy(asc(review.sentAt)).limit(50)
  /** Primi passi: si ricavano da ciò che esiste, non da un segno messo a mano. */
  const [made] = await tx.select({ id: program.id, clientId: program.clientId }).from(program).where(and(eq(program.organizationId, organizationId), isNotNull(program.clientId))).orderBy(desc(program.updatedAt)).limit(1)
  const [sent] = await tx.select({ id: invite.id }).from(invite).where(eq(invite.organizationId, organizationId)).limit(1)
  const steps = { client: people[0]?.id ?? null, program: made?.id ?? null, published: days.length > 0, invited: !!sent || people.some(p => p.joined) }
  const certificates = people.flatMap(p => p.person?.certificateOn && p.person.certificateOn <= new Date(Date.now() + 30 * DAY).toISOString().slice(0, 10) ? [{ id: p.id, name: p.name, on: p.person.certificateOn, expired: p.person.certificateOn < today }] : [])
  /** Una fase che comincia nei prossimi sette giorni: è il momento di preparare la scheda. */
  const phases = people.flatMap((p) => {
    const next = p.phases && datedPhases(p.phases).find(x => x.startsOn > today && x.startsOn <= soon)
    return next ? [{ id: p.id, name: p.name, kind: next.kind, startsOn: next.startsOn }] : []
  })

  const idle = people.filter(p => p.joined && Date.now() - (p.lastWorkoutAt ?? p.createdAt).getTime() > 7 * DAY)
    .map(p => ({ id: p.id, name: p.name, lastWorkoutAt: p.lastWorkoutAt }))
  const still = new Set(idle.map(p => p.id))
  // Chi è fermo del tutto è già nell'altro elenco.
  const slowing = people.filter(p => p.joined && !still.has(p.id)).flatMap((p) => {
    const a = attendance((byClient.get(p.id) ?? []).map(r => r.startedAt.getTime()), p.person?.days ?? days.find(d => d.clientId === p.id)?.n ?? null)
    return a.slowing ? [{ id: p.id, name: p.name, recent: a.recent, before: a.before }] : []
  })
  /** Serie e kg di ogni allenamento delle ultime sei settimane, per riconoscere chi ha aumentato di colpo. */
  const loads = await tx.select({
    clientId: workoutSession.clientId, at: workoutSession.startedAt, sets: count(setLog.id),
    volume: sql<number>`coalesce(sum(case when ${exercise.measure} = 'seconds' then 0 else ${setLog.weightKg} * ${setLog.amount} + (select coalesce(sum((x ->> 'weightKg')::numeric * (x ->> 'amount')::numeric), 0) from jsonb_array_elements(${setLog.extra}) x) end), 0)::float`,
  }).from(workoutSession).innerJoin(setLog, and(eq(setLog.organizationId, organizationId), eq(setLog.sessionId, workoutSession.id), isNull(setLog.deletedAt))).leftJoin(exercise, eq(exercise.id, setLog.exerciseId))
    .where(and(eq(workoutSession.organizationId, organizationId), eq(workoutSession.status, 'completed'), gte(workoutSession.startedAt, new Date(addDays(weekStart(Date.now()), -35))))).groupBy(workoutSession.id)
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(weekStart(Date.now()), (i - 5) * 7))
  const jumps = [...Map.groupBy(loads, l => l.clientId)].flatMap(([id, list]) => {
    const jump = names.has(id) && loadJump(weeks.map((at) => {
      const own = list.filter(l => weekStart(l.at.getTime()) === at)
      return { at, sets: own.reduce((n, l) => n + l.sets, 0), volume: own.reduce((n, l) => n + l.volume, 0) }
    }))
    return jump ? [{ id, name: names.get(id)!, ...jump }] : []
  })
  interface PathNote { id: string, name: string, title: string, programId: string | null, on: string, state: 'late' | 'ending' }
  const paths = (await tx.select({ clientId: clientPath.clientId, title: clientPath.name, startsOn: clientPath.startsOn, weeks: clientPath.weeks, steps: clientPath.steps }).from(clientPath).where(and(eq(clientPath.organizationId, organizationId), isNull(clientPath.stoppedAt)))).flatMap((p): PathNote[] => {
    const person = names.get(p.clientId)
    if (!person) return []
    const end = pathEnd(p.startsOn, p.weeks)
    const late = p.steps.find(s => s.kind === 'program' && s.state === 'waiting' && s.on <= today)
    if (late) return [{ id: p.clientId, name: person, title: late.name, programId: late.programId!, on: late.on, state: 'late' }]
    return end >= today && end <= soon ? [{ id: p.clientId, name: person, title: p.title, programId: null, on: end, state: 'ending' }] : []
  })
  // Da quattro ore fa: chi ha appena finito deve ancora fare l'appello.
  const events = await eventsOf(tx, organizationId, { from: new Date(Date.now() - DAY / 6), to: new Date(Date.now() + DAY) })
  return { events, steps, jumps, paths, stalls: [...stalls].map(([id, list]) => ({ id, name: list[0]!.client, exercises: list.map(s => s.exercise) })), tests: await testsOf(tx, organizationId), reviews, pains, certificates, phases, slowing, clients: people.length, waiting: people.filter(p => !p.joined).map(p => ({ id: p.id, name: p.name })), trained, idle, checks, expiring, renewals, requests, videos, packages,
    increases: [...increases].map(([id, list]) => ({ id, name: list[0]!.client, count: list.length })),
    rhythm: people.filter(p => p.joined).map(p => ({ id: p.id, name: p.name, times: (byClient.get(p.id) ?? []).map(r => r.startedAt.getTime()) })) }
})
