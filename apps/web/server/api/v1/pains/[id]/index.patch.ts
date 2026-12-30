import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { painReport } from '../../../../db/schema.ts'

export default coachHandler({ params: idParams, body: z.object({ handled: z.boolean() }) }, async ({ tx, organizationId }, { params, body }) => {
  const changed = await tx.update(painReport).set({ handledAt: body.handled ? new Date() : null }).where(and(eq(painReport.organizationId, organizationId), eq(painReport.id, params.id))).returning({ id: painReport.id })
  if (!changed.length) throw notFound()
  return { ok: true }
})
