import { and, eq, isNotNull } from 'drizzle-orm'
import { z } from 'zod'
import { check } from '../../../../db/schema.ts'
import { notify } from '../../../../services/notify.ts'

export default coachHandler({ params: idParams, body: z.object({ reply: z.string().trim().min(1).max(4000) }) }, async ({ tx, organizationId }, { params, body }) => {
  const updated = await tx.update(check).set({ reply: body.reply, repliedAt: new Date() })
    .where(and(eq(check.organizationId, organizationId), eq(check.id, params.id), isNotNull(check.submittedAt))).returning({ id: check.id, clientId: check.clientId })
  if (!updated.length) throw notFound()
  await notify(organizationId, updated[0]!.clientId, 'reply')
  return { id: updated[0]!.id }
})
