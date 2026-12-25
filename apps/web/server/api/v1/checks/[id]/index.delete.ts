import { and, eq, isNull } from 'drizzle-orm'
import { check } from '../../../../db/schema.ts'

/** Si può ritirare solo un check non ancora compilato. */
export default coachHandler({ params: idParams }, async ({ tx, organizationId }, { params }) => {
  const deleted = await tx.delete(check).where(and(eq(check.organizationId, organizationId), eq(check.id, params.id), isNull(check.submittedAt))).returning({ id: check.id })
  if (!deleted.length) throw notFound()
  return { ok: true }
})
