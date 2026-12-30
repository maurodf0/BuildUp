import { and, eq } from 'drizzle-orm'
import { skinfold } from '../../../../db/schema.ts'

export default coachHandler({ params: idParams }, async ({ tx, organizationId }, { params }) => {
  const deleted = await tx.delete(skinfold).where(and(eq(skinfold.organizationId, organizationId), eq(skinfold.id, params.id))).returning({ id: skinfold.id })
  if (!deleted.length) throw notFound()
  return { ok: true }
})
