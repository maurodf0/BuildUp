import { and, eq, isNull } from 'drizzle-orm'
import { nutritionTarget } from '../../../../db/schema.ts'

/** Toglie l'obiettivo dall'app del cliente. Lo storico resta. */
export default coachHandler({ params: idParams }, async (context, { params }) => {
  const { tx, organizationId } = context
  await findClient(context, params.id)
  await tx.update(nutritionTarget).set({ endedAt: new Date() }).where(and(eq(nutritionTarget.organizationId, organizationId), eq(nutritionTarget.clientId, params.id), isNull(nutritionTarget.endedAt)))
  return { ok: true }
})
