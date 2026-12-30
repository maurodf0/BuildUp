import { and, eq, isNotNull } from 'drizzle-orm'
import { z } from 'zod'
import { review } from '../../../../db/schema.ts'

/** Il coach decide se pubblicare. Il testo è del cliente: qui non si può cambiare. */
export default coachHandler({ params: idParams, body: z.object({ published: z.boolean() }) }, async ({ tx, organizationId }, { params, body }) => {
  const changed = await tx.update(review).set({ publishedAt: body.published ? new Date() : null })
    .where(and(eq(review.organizationId, organizationId), eq(review.clientId, params.id), isNotNull(review.sentAt))).returning({ id: review.id })
  if (!changed.length) throw notFound()
  return { ok: true }
})
