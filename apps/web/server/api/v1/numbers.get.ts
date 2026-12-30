import { and, eq, gte, sql } from 'drizzle-orm'
import { check, client, lead, organization, workoutSession } from '../../db/schema.ts'

const DAY = 86_400_000
/** L'attività del coach nel complesso. I conti si fanno nel pannello, nel fuso di chi guarda. */
export default coachHandler({ owner: true }, async ({ tx, organizationId }) => {
  const since = new Date(Date.now() - 366 * DAY)
  const [org] = await tx.select({ createdAt: organization.createdAt }).from(organization).where(eq(organization.id, organizationId))
  const [checks] = await tx.select({
    asked: sql<number>`count(*)::int`, answered: sql<number>`count(${check.submittedAt})::int`, replied: sql<number>`count(${check.repliedAt})::int`,
    replyHours: sql<number | null>`(percentile_cont(0.5) within group (order by extract(epoch from ${check.repliedAt} - ${check.submittedAt}) / 3600))::float`,
  }).from(check).where(and(eq(check.organizationId, organizationId), gte(check.dueOn, new Date(Date.now() - 90 * DAY).toISOString().slice(0, 10)), sql`${check.dueOn} <= current_date`))
  return {
    since: org!.createdAt,
    clients: await tx.select({ id: client.id, name: client.name, createdAt: client.createdAt, archivedAt: client.archivedAt, joined: sql<boolean>`${client.userId} is not null`, renewsOn: client.renewsOn })
      .from(client).where(eq(client.organizationId, organizationId)),
    workouts: (await tx.select({ clientId: workoutSession.clientId, at: workoutSession.startedAt }).from(workoutSession)
      .where(and(eq(workoutSession.organizationId, organizationId), eq(workoutSession.status, 'completed'), gte(workoutSession.startedAt, new Date(Date.now() - 92 * DAY))))).map(w => ({ clientId: w.clientId, at: w.at.getTime() })),
    checks: checks!,
    leads: await tx.select({ createdAt: lead.createdAt, state: lead.state, source: lead.source }).from(lead).where(and(eq(lead.organizationId, organizationId), gte(lead.createdAt, since))),
  }
})
