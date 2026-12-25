import { and, eq } from 'drizzle-orm'
import { checkTemplate } from '../../../db/schema.ts'

export default coachHandler({ params: idParams, body: checkTemplateBody }, async ({ tx, organizationId }, { params, body }) => {
  const updated = await tx.update(checkTemplate).set(body).where(and(eq(checkTemplate.organizationId, organizationId), eq(checkTemplate.id, params.id))).returning({ id: checkTemplate.id })
  if (!updated.length) throw notFound()
  return updated[0]!
})
