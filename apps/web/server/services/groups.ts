import { participation } from '@buildup/shared'
import type { EventMark } from '@buildup/shared'
import { and, asc, count, eq, gte, inArray, isNull, max, sql } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { client, clientGroup, groupAttendance, groupEvent, groupMember, program, workoutSession } from '../db/schema.ts'

const DAY = 86_400_000
export async function findGroup({ tx, organizationId }: { tx: Tx, organizationId: string }, id: string) {
  const [found] = await tx.select().from(clientGroup).where(and(eq(clientGroup.organizationId, organizationId), eq(clientGroup.id, id)))
  if (!found) throw createError({ statusCode: 404, statusMessage: 'not_found' })
  return found
}
export async function findEvent({ tx, organizationId }: { tx: Tx, organizationId: string }, id: string) {
  const [found] = await tx.select().from(groupEvent).where(and(eq(groupEvent.organizationId, organizationId), eq(groupEvent.id, id)))
  if (!found) throw createError({ statusCode: 404, statusMessage: 'not_found' })
  return found
}

/** Gli incontri di un periodo con le risposte e le presenze. Senza gruppo, quelli di tutti. */
export async function eventsOf(tx: Tx, organizationId: string, { groupId, from, to }: { groupId?: string, from: Date, to?: Date }) {
  const events = await tx.select({ id: groupEvent.id, groupId: groupEvent.groupId, seriesId: groupEvent.seriesId, group: clientGroup.name, title: groupEvent.title, startsAt: groupEvent.startsAt, minutes: groupEvent.minutes, place: groupEvent.place })
    .from(groupEvent).innerJoin(clientGroup, eq(clientGroup.id, groupEvent.groupId))
    .where(and(eq(groupEvent.organizationId, organizationId), groupId ? eq(groupEvent.groupId, groupId) : undefined, gte(groupEvent.startsAt, from), to ? sql`${groupEvent.startsAt} < ${to}` : undefined))
    .orderBy(asc(groupEvent.startsAt)).limit(300)
  const ids = events.map(e => e.id)
  const marks: EventMark[] = ids.length
    ? await tx.select({ eventId: groupAttendance.eventId, clientId: groupAttendance.clientId, answer: groupAttendance.answer, present: groupAttendance.present }).from(groupAttendance)
        .where(and(eq(groupAttendance.organizationId, organizationId), inArray(groupAttendance.eventId, ids)))
    : []
  const byEvent = Map.groupBy(marks, m => m.eventId)
  return events.map(e => ({ ...e, startsAt: e.startsAt.getTime(), marks: byEvent.get(e.id) ?? [] }))
}

const membersOf = (tx: Tx, organizationId: string, groupId?: string) =>
  tx.select({ groupId: groupMember.groupId, id: client.id, name: client.name, joined: sql<boolean>`${client.userId} is not null` }).from(groupMember)
    .innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, groupMember.clientId), isNull(client.archivedAt)))
    .where(and(eq(groupMember.organizationId, organizationId), groupId ? eq(groupMember.groupId, groupId) : undefined)).orderBy(asc(client.name))

export async function groupsOf(tx: Tx, organizationId: string) {
  const groups = await tx.select().from(clientGroup).where(eq(clientGroup.organizationId, organizationId)).orderBy(asc(clientGroup.name))
  const members = Map.groupBy(await membersOf(tx, organizationId), m => m.groupId)
  const events = Map.groupBy(await eventsOf(tx, organizationId, { from: new Date(Date.now() - 56 * DAY) }), e => e.groupId)
  return groups.map((g) => {
    const mine = events.get(g.id) ?? []
    const marked = [...participation(mine.flatMap(e => e.marks)).values()]
    return {
      id: g.id, name: g.name, members: (members.get(g.id) ?? []).map(m => ({ id: m.id, name: m.name })),
      next: mine.find(e => e.startsAt + e.minutes * 60_000 > Date.now()) ?? null,
      present: marked.reduce((n, p) => n + p.present, 0), marked: marked.reduce((n, p) => n + p.marked, 0),
    }
  })
}

/** Un gruppo per intero: persone, calendario e chi partecipa davvero. */
export async function groupOf(tx: Tx, organizationId: string, id: string) {
  const { coachId, createdAt: _, organizationId: __, ...group } = await findGroup({ tx, organizationId }, id)
  const people = await membersOf(tx, organizationId, id)
  const ids = people.map(p => p.id)
  const trained = ids.length
    ? await tx.select({ id: workoutSession.clientId, n: count(sql`case when ${workoutSession.startedAt} >= ${new Date(Date.now() - 28 * DAY)} then 1 end`), last: max(workoutSession.startedAt) }).from(workoutSession)
        .where(and(eq(workoutSession.organizationId, organizationId), inArray(workoutSession.clientId, ids), eq(workoutSession.status, 'completed'))).groupBy(workoutSession.clientId)
    : []
  const [template] = group.templateId ? await tx.select({ id: program.id, name: program.name }).from(program).where(and(eq(program.organizationId, organizationId), eq(program.id, group.templateId), isNull(program.clientId))) : []
  const given = template && ids.length
    ? await tx.select({ clientId: program.clientId }).from(program).where(and(eq(program.organizationId, organizationId), eq(program.templateId, template.id), inArray(program.clientId, ids)))
    : []
  const events = await eventsOf(tx, organizationId, { groupId: id, from: new Date(Date.now() - 56 * DAY) })
  const shares = participation(events.flatMap(e => e.marks))
  return {
    ...group, coachId, template: template ?? null, events,
    members: people.map((p) => {
      const t = trained.find(x => x.id === p.id)
      return { id: p.id, name: p.name, joined: p.joined, workouts: t?.n ?? 0, lastWorkoutAt: t?.last ?? null, hasProgram: given.some(g => g.clientId === p.id), ...shares.get(p.id) ?? { present: 0, marked: 0 } }
    }),
  }
}

/** Il calendario di un cliente: nessun altro nome, solo i suoi incontri. */
export async function calendarOf(tx: Tx, organizationId: string, clientId: string, from = new Date(Date.now() - DAY)) {
  const rows = await tx.select({
    id: groupEvent.id, group: clientGroup.name, title: groupEvent.title, startsAt: groupEvent.startsAt, minutes: groupEvent.minutes, place: groupEvent.place,
    answer: groupAttendance.answer, present: groupAttendance.present,
  }).from(groupMember)
    .innerJoin(clientGroup, eq(clientGroup.id, groupMember.groupId)).innerJoin(groupEvent, eq(groupEvent.groupId, groupMember.groupId))
    .leftJoin(groupAttendance, and(eq(groupAttendance.eventId, groupEvent.id), eq(groupAttendance.clientId, clientId)))
    .where(and(eq(groupMember.organizationId, organizationId), eq(groupMember.clientId, clientId), gte(groupEvent.startsAt, from))).orderBy(asc(groupEvent.startsAt)).limit(100)
  return rows.map(r => ({ ...r, startsAt: r.startsAt.getTime() }))
}

export async function exportGroups(tx: Tx, organizationId: string) {
  const events = Map.groupBy(await eventsOf(tx, organizationId, { from: new Date(0) }), e => e.groupId)
  const members = Map.groupBy(await membersOf(tx, organizationId), m => m.groupId)
  return (await tx.select().from(clientGroup).where(eq(clientGroup.organizationId, organizationId)))
    .map(g => ({ name: g.name, note: g.note, members: (members.get(g.id) ?? []).map(m => m.name), events: events.get(g.id) ?? [] }))
}
