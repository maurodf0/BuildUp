import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { exercise } from '../../../db/schema.ts'
import { deleteFiles } from '../../../services/jobs.ts'

export default coachHandler({ params: idParams, body: exerciseBody.partial().extend({ archived: z.literal(true).optional() }) }, async ({ tx, organizationId }, { params, body: { archived, ...changes } }) => {
  const mine = and(eq(exercise.organizationId, organizationId), eq(exercise.id, params.id))
  const [before] = await tx.select({ videoKey: exercise.videoKey }).from(exercise).where(mine).for('update')
  if (!before) throw notFound()
  if (changes.videoKey !== before.videoKey) await checkVideo(organizationId, changes.videoKey)
  const updated = await tx.update(exercise).set({ ...changes, id: params.id, ...(archived ? { archivedAt: new Date() } : {}) })
    .where(mine).returning({ id: exercise.id })
  if (before.videoKey && changes.videoKey !== undefined && changes.videoKey !== before.videoKey) await deleteFiles([before.videoKey])
  return updated[0]!
})
