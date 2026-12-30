import { and, eq } from 'drizzle-orm'
import { savedBlock } from '../../../db/schema.ts'

/** Le schede che lo contengono già non cambiano: ne hanno una copia. */
export default coachHandler({ params: idParams }, async ({ tx, organizationId }, { params }) => {
  const gone = await tx.delete(savedBlock).where(and(eq(savedBlock.organizationId, organizationId), eq(savedBlock.id, params.id))).returning({ id: savedBlock.id })
  if (!gone.length) throw notFound()
  return { ok: true }
})
