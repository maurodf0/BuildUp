import { CONSENT_VERSIONS } from '@buildup/shared'
import type { ConsentKind } from '@buildup/shared'
import { and, eq, isNull } from 'drizzle-orm'
import { consent } from '../db/schema.ts'
import type { ClientContext } from './handlers.ts'

/** Senza consenso esplicito e non revocato i dati non si raccolgono. `current`: vale solo il testo più recente. */
export async function requireConsent({ tx, organizationId, clientId }: ClientContext, kind: ConsentKind, current = false): Promise<void> {
  const [open] = await tx.select({ version: consent.textVersion }).from(consent)
    .where(and(eq(consent.organizationId, organizationId), eq(consent.clientId, clientId), eq(consent.kind, kind), isNull(consent.revokedAt)))
  if (!open || (current && open.version < CONSENT_VERSIONS[kind])) throw createError({ statusCode: 403, statusMessage: 'consent_required' })
}
