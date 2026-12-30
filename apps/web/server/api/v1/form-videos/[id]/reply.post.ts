import { and, eq, isNotNull } from 'drizzle-orm'
import { z } from 'zod'
import { formVideo } from '../../../../db/schema.ts'
import { notify } from '../../../../services/notify.ts'

export default coachHandler({ params: idParams, body: z.object({ reply: z.string().trim().min(1).max(2000) }) }, async ({ tx, organizationId }, { params, body }) => {
  const [updated] = await tx.update(formVideo).set({ reply: body.reply, repliedAt: new Date() })
    .where(and(eq(formVideo.organizationId, organizationId), eq(formVideo.id, params.id), isNotNull(formVideo.uploadedAt))).returning({ clientId: formVideo.clientId })
  if (!updated) throw notFound()
  await notify(organizationId, updated.clientId, 'video')
  return { ok: true }
})
