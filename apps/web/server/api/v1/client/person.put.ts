import { PAIN_CONSENT, personSchema } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { client } from '../../../db/schema.ts'

/** La scheda iniziale compilata dal cliente. Può contenere infortuni: serve il consenso al testo che li nomina. */
export default clientHandler({ body: personSchema }, async (context, { body }) => {
  await requireConsent(context, 'health', PAIN_CONSENT)
  await context.tx.update(client).set({ person: body }).where(and(eq(client.organizationId, context.organizationId), eq(client.id, context.clientId)))
  return { ok: true }
})
