import { ANSWERS } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { groupAttendance, groupEvent, groupMember } from '../../../../db/schema.ts'

/** "Ci sono" o "Non ci sono". A incontro iniziato decide l'appello del coach. */
export default clientHandler({ params: idParams, body: z.object({ answer: z.enum(ANSWERS) }) }, async ({ tx, organizationId, clientId }, { params, body }) => {
  const [event] = await tx.select({ startsAt: groupEvent.startsAt }).from(groupEvent)
    .innerJoin(groupMember, and(eq(groupMember.groupId, groupEvent.groupId), eq(groupMember.clientId, clientId))).where(and(eq(groupEvent.organizationId, organizationId), eq(groupEvent.id, params.id)))
  if (!event) throw notFound()
  if (event.startsAt < new Date()) throw conflict('event_started')
  await tx.insert(groupAttendance).values({ organizationId, eventId: params.id, clientId, answer: body.answer })
    .onConflictDoUpdate({ target: [groupAttendance.eventId, groupAttendance.clientId], set: { answer: body.answer, updatedAt: new Date() } })
  return { ok: true }
})
