import { and, eq } from 'drizzle-orm'
import { review } from '../../../db/schema.ts'

/** Il cliente ritira la recensione: sparisce subito anche dalla pagina pubblica. */
export default clientHandler({}, async ({ tx, organizationId, clientId }) => {
  await tx.delete(review).where(and(eq(review.organizationId, organizationId), eq(review.clientId, clientId)))
  return { ok: true }
})
