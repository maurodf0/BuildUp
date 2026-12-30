import { and, eq } from 'drizzle-orm'
import { coachInvite } from '../../../../db/schema.ts'

export default coachHandler({ owner: true, params: idParams, always: true }, async ({ tx, organizationId }, { params }) => {
  const gone = await tx.delete(coachInvite).where(and(eq(coachInvite.organizationId, organizationId), eq(coachInvite.id, params.id))).returning({ id: coachInvite.id })
  if (!gone.length) throw notFound()
  return { ok: true }
})
