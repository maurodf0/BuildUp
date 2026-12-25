import { and, eq, isNotNull } from 'drizzle-orm'
import { z } from 'zod'
import { check } from '../../../../db/schema.ts'

export default coachHandler({ params: idParams, body: z.object({ reply: z.string().trim().min(1).max(4000) }) }, async ({ tx, organizationId }, { params, body }) => {
  const updated = await tx.update(check).set({ reply: body.reply, repliedAt: new Date() })
    .where(and(eq(check.organizationId, organizationId), eq(check.id, params.id), isNotNull(check.submittedAt))).returning({ id: check.id })
  if (!updated.length) throw notFound()
  return updated[0]!
})
