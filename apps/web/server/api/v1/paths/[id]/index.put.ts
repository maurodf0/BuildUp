import { pathInputSchema } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { pathTemplate } from '../../../../db/schema.ts'
import { checkPath, findPath } from '../../../../services/paths.ts'

/** Vale per chi lo riceverà: chi lo sta già seguendo ha la sua copia. */
export default coachHandler({ params: idParams, body: pathInputSchema }, async ({ tx, organizationId }, { params, body }) => {
  await findPath(tx, organizationId, params.id)
  await checkPath(tx, organizationId, body)
  await tx.update(pathTemplate).set({ ...body, updatedAt: new Date() }).where(and(eq(pathTemplate.organizationId, organizationId), eq(pathTemplate.id, params.id)))
  return { ok: true }
})
