import { MAX_EVENTS, eventSchema } from '@buildup/shared'
import { and, eq, gte } from 'drizzle-orm'
import { z } from 'zod'
import { groupEvent } from '../../../../db/schema.ts'
import { findGroup } from '../../../../services/groups.ts'

const body = eventSchema.omit({ startsAt: true }).extend({ dates: z.array(z.number().int().positive()).min(1).max(MAX_EVENTS) })
/** Uno o più incontri uguali. Le date le calcola il pannello, nel fuso di chi le scrive. Due incontri non partono alla stessa ora. */
export default coachHandler({ params: idParams, body }, async (context, { params, body: { dates, ...event } }) => {
  const { tx, organizationId } = context
  await findGroup(context, params.id)
  const busy = new Set((await tx.select({ at: groupEvent.startsAt }).from(groupEvent).where(and(eq(groupEvent.organizationId, organizationId), eq(groupEvent.groupId, params.id), gte(groupEvent.startsAt, new Date(Math.min(...dates)))))).map(e => e.at.getTime()))
  const fresh = [...new Set(dates)].filter(d => !busy.has(d))
  const seriesId = crypto.randomUUID()
  if (fresh.length) await tx.insert(groupEvent).values(fresh.map(d => ({ ...event, organizationId, groupId: params.id, seriesId, startsAt: new Date(d) })))
  return { created: fresh.length }
})
