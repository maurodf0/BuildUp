import { and, eq } from 'drizzle-orm'
import { checkTemplate } from '../../../db/schema.ts'

export default coachHandler({ params: idParams }, async ({ tx, organizationId }, { params }) => {
  const deleted = await tx.delete(checkTemplate).where(and(eq(checkTemplate.organizationId, organizationId), eq(checkTemplate.id, params.id))).returning({ id: checkTemplate.id })
  if (!deleted.length) throw notFound()
  return { ok: true }
})
