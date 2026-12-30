import { and, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { groupAttendance, groupMember } from '../../../../db/schema.ts'
import { findEvent } from '../../../../services/groups.ts'

/** L'appello. Si segna una persona alla volta o tutte insieme; `null` toglie il segno. */
export default coachHandler({ params: idParams, body: z.object({ present: z.record(z.uuid(), z.boolean().nullable()) }) }, async (context, { params, body }) => {
  const { tx, organizationId } = context
  const event = await findEvent(context, params.id)
  const ids = Object.keys(body.present)
  if (!ids.length) return { ok: true }
  const members = await tx.select({ id: groupMember.clientId }).from(groupMember).where(and(eq(groupMember.organizationId, organizationId), eq(groupMember.groupId, event.groupId), inArray(groupMember.clientId, ids)))
  if (members.length !== ids.length) throw notFound()
  await tx.insert(groupAttendance).values(ids.map(clientId => ({ organizationId, eventId: params.id, clientId, present: body.present[clientId]! })))
    .onConflictDoUpdate({ target: [groupAttendance.eventId, groupAttendance.clientId], set: { present: sql`excluded.present`, updatedAt: new Date() } })
  return { ok: true }
})
