import { and, asc, eq, isNull, or } from 'drizzle-orm'
import { exercise } from '../../../db/schema.ts'

export default coachHandler({}, async ({ tx, organizationId }) => (await tx.select().from(exercise)
  .where(and(isNull(exercise.archivedAt), or(isNull(exercise.organizationId), eq(exercise.organizationId, organizationId)))).orderBy(asc(exercise.name)))
  .map(({ organizationId: owner, archivedAt: _, createdAt: __, videoKey: ___, step, ...e }) => ({ ...e, step: String(Number(step)), own: owner !== null })))
