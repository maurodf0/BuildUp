import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { consent } from '../../../db/schema.ts'

export default clientHandler({ body: z.object({ kind: z.enum(['health', 'photos', 'import']), granted: z.boolean(), textVersion: z.string().min(1).max(40) }) }, async ({ tx, organizationId, clientId }, { body }) => {
  if (body.granted) await tx.insert(consent).values({ organizationId, clientId, kind: body.kind, textVersion: body.textVersion }).onConflictDoNothing()
  else await tx.update(consent).set({ revokedAt: new Date() }).where(and(eq(consent.organizationId, organizationId), eq(consent.clientId, clientId), eq(consent.kind, body.kind), isNull(consent.revokedAt)))
  return { ok: true }
})
