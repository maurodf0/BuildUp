import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { exercise } from '../../../db/schema.ts'

export default coachHandler({ params: idParams, body: exerciseBody.partial().extend({ archived: z.literal(true).optional() }) }, async ({ tx, organizationId }, { params, body: { archived, ...changes } }) => {
  const updated = await tx.update(exercise).set({ ...changes, id: params.id, ...(archived ? { archivedAt: new Date() } : {}) })
    .where(and(eq(exercise.organizationId, organizationId), eq(exercise.id, params.id))).returning({ id: exercise.id })
  if (!updated.length) throw notFound()
  return updated[0]!
})
