import { eventSchema } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { groupEvent } from '../../../../db/schema.ts'
import { findEvent } from '../../../../services/groups.ts'

export default coachHandler({ params: idParams, body: eventSchema }, async (context, { params, body: { startsAt, ...event } }) => {
  await findEvent(context, params.id)
  await context.tx.update(groupEvent).set({ ...event, startsAt: new Date(startsAt) }).where(and(eq(groupEvent.organizationId, context.organizationId), eq(groupEvent.id, params.id)))
  return { ok: true }
})
