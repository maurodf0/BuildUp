import { and, eq } from 'drizzle-orm'
import { review } from '../../../../db/schema.ts'

export default coachHandler({ params: idParams }, async (context, { params }) => {
  await findClient(context, params.id)
  await context.tx.delete(review).where(and(eq(review.organizationId, context.organizationId), eq(review.clientId, params.id)))
  return { ok: true }
})
