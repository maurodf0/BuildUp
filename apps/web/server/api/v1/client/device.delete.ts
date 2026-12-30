import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { device } from '../../../db/schema.ts'

export default clientHandler({ body: z.object({ token: z.string().min(20).max(4096) }) }, async ({ tx, organizationId, clientId }, { body }) => {
  await tx.delete(device).where(and(eq(device.organizationId, organizationId), eq(device.clientId, clientId), eq(device.token, body.token)))
  return { ok: true }
})
