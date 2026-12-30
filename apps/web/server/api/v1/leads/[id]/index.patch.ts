import { LEAD_STATES } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { lead } from '../../../../db/schema.ts'

const body = z.object({ state: z.enum(LEAD_STATES), note: z.string().max(5000), nextOn: z.iso.date().nullable() }).partial()
export default coachHandler({ owner: true, params: idParams, body }, async ({ tx, organizationId }, { params, body }) => {
  const updated = await tx.update(lead).set({ ...body, updatedAt: new Date() }).where(and(eq(lead.organizationId, organizationId), eq(lead.id, params.id))).returning({ id: lead.id })
  if (!updated.length) throw notFound()
  return { ok: true }
})
