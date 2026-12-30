import type { ConsentKind } from '@buildup/shared'
import { and, eq, isNull } from 'drizzle-orm'
import { consent } from '../db/schema.ts'
import type { ClientContext } from './handlers.ts'

/** Senza consenso esplicito e non revocato i dati non si raccolgono. `since`: vale solo un testo da quella versione in poi, il primo che nomina quei dati. */
export async function requireConsent({ tx, organizationId, clientId }: ClientContext, kind: ConsentKind, since = ''): Promise<void> {
  const [open] = await tx.select({ version: consent.textVersion }).from(consent)
    .where(and(eq(consent.organizationId, organizationId), eq(consent.clientId, clientId), eq(consent.kind, kind), isNull(consent.revokedAt)))
  if (!open || open.version < since) throw createError({ statusCode: 403, statusMessage: 'consent_required' })
}
