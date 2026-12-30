import { CONSENT_KINDS } from '@buildup/shared'
import { and, eq, isNull, ne } from 'drizzle-orm'
import { z } from 'zod'
import { consent } from '../../../db/schema.ts'

export default clientHandler({ body: z.object({ kind: z.enum(CONSENT_KINDS), granted: z.boolean(), textVersion: z.string().min(1).max(40) }) }, async ({ tx, organizationId, clientId }, { body }) => {
  // Accettare un testo nuovo chiude quello vecchio: restano entrambi nel registro.
  await tx.update(consent).set({ revokedAt: new Date() }).where(and(eq(consent.organizationId, organizationId), eq(consent.clientId, clientId), eq(consent.kind, body.kind), isNull(consent.revokedAt),
    body.granted ? ne(consent.textVersion, body.textVersion) : undefined))
  if (body.granted) await tx.insert(consent).values({ organizationId, clientId, kind: body.kind, textVersion: body.textVersion }).onConflictDoNothing()
  return { ok: true }
})
