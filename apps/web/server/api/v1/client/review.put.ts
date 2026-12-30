import { REVIEW_CONSENT, reviewInputSchema } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { review } from '../../../db/schema.ts'

/** Solo su richiesta del coach e con il consenso esplicito. Un testo cambiato torna in attesa di approvazione. */
export default clientHandler({ body: reviewInputSchema.extend({ consent: z.literal(true) }) }, async ({ tx, organizationId, clientId }, { body }) => {
  const sent = await tx.update(review).set({ text: body.text, shownName: body.shownName, consentVersion: REVIEW_CONSENT, sentAt: new Date(), publishedAt: null })
    .where(and(eq(review.organizationId, organizationId), eq(review.clientId, clientId))).returning({ id: review.id })
  if (!sent.length) throw notFound()
  return { ok: true }
})
