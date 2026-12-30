import { and, eq, gte } from 'drizzle-orm'
import { z } from 'zod'
import { groupEvent } from '../../../../db/schema.ts'
import { findEvent } from '../../../../services/groups.ts'

/** Toglie un incontro, oppure anche i successivi creati insieme. */
export default coachHandler({ params: idParams, query: z.object({ next: z.literal('1').optional() }) }, async (context, { params, query }) => {
  const { tx, organizationId } = context
  const found = await findEvent(context, params.id)
  await tx.delete(groupEvent).where(and(eq(groupEvent.organizationId, organizationId), query.next ? and(eq(groupEvent.seriesId, found.seriesId), gte(groupEvent.startsAt, found.startsAt)) : eq(groupEvent.id, params.id)))
  return { ok: true }
})
