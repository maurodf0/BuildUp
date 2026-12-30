import { and, asc, eq, isNotNull, max, sql } from 'drizzle-orm'
import { client, program, workoutSession } from '../../../db/schema.ts'

export default coachHandler({}, ({ tx, organizationId }) => tx.select({
  id: client.id, name: client.name, goal: client.goal, tags: client.tags, renewsOn: client.renewsOn, createdAt: client.createdAt, archived: sql<boolean>`${client.archivedAt} is not null`,
  coachId: client.coachId, coach: sql<string | null>`(select u.name from "user" u where u.id = ${client.coachId})`,
  joined: sql<boolean>`${client.userId} is not null`, lastWorkoutAt: max(workoutSession.startedAt),
  program: sql<string | null>`(select ${program.name} from ${program} where ${program.organizationId} = ${client.organizationId} and ${program.clientId} = ${client.id} and ${isNotNull(program.publishedRev)} order by ${program.updatedAt} desc limit 1)`,
}).from(client)
  .leftJoin(workoutSession, and(eq(workoutSession.organizationId, organizationId), eq(workoutSession.clientId, client.id), eq(workoutSession.status, 'completed')))
  .where(eq(client.organizationId, organizationId)).groupBy(client.id).orderBy(asc(client.name)))
