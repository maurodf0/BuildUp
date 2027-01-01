import { and, eq } from 'drizzle-orm'
import { pathTemplate } from '../../../../db/schema.ts'

export default coachHandler({ params: idParams }, async ({ tx, organizationId }, { params }) => {
  const gone = await tx.delete(pathTemplate).where(and(eq(pathTemplate.organizationId, organizationId), eq(pathTemplate.id, params.id))).returning({ id: pathTemplate.id })
  if (!gone.length) throw notFound()
  return { ok: true }
})
