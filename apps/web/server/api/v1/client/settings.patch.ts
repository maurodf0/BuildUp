import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { client } from '../../../db/schema.ts'

export default clientHandler({ body: z.object({ notify: z.boolean() }) }, async ({ tx, organizationId, clientId }, { body }) => {
  await tx.update(client).set(body).where(and(eq(client.organizationId, organizationId), eq(client.id, clientId)))
  return { ok: true }
})
