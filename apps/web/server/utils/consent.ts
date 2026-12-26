import { and, eq, isNull } from 'drizzle-orm'
import { consent } from '../db/schema.ts'
import type { ClientContext } from './handlers.ts'

/** Senza consenso esplicito e non revocato i dati non si raccolgono. */
export async function requireConsent({ tx, organizationId, clientId }: ClientContext, kind: 'health' | 'photos' | 'import'): Promise<void> {
  const [open] = await tx.select({ id: consent.id }).from(consent)
    .where(and(eq(consent.organizationId, organizationId), eq(consent.clientId, clientId), eq(consent.kind, kind), isNull(consent.revokedAt)))
  if (!open) throw createError({ statusCode: 403, statusMessage: 'consent_required' })
}
