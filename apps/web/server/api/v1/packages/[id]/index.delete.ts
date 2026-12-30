import { and, eq } from 'drizzle-orm'
import { clientPackage } from '../../../../db/schema.ts'

export default coachHandler({ params: idParams }, async ({ tx, organizationId }, { params }) => {
  const deleted = await tx.delete(clientPackage).where(and(eq(clientPackage.organizationId, organizationId), eq(clientPackage.id, params.id))).returning({ id: clientPackage.id })
  if (!deleted.length) throw notFound()
  return { ok: true }
})
