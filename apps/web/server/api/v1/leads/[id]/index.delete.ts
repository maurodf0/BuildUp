import { and, eq } from 'drizzle-orm'
import { lead } from '../../../../db/schema.ts'

/** Sempre permessa, anche ad abbonamento scaduto: una persona può chiedere di essere cancellata. */
export default coachHandler({ owner: true, params: idParams, always: true }, async ({ tx, organizationId }, { params }) => {
  const removed = await tx.delete(lead).where(and(eq(lead.organizationId, organizationId), eq(lead.id, params.id))).returning({ id: lead.id })
  if (!removed.length) throw notFound()
  return { ok: true }
})
