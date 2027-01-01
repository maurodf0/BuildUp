import { and, count, desc, eq, isNull } from 'drizzle-orm'
import { clientPath, pathTemplate } from '../../../db/schema.ts'

export default coachHandler({}, async ({ tx, organizationId }) => {
  const active = await tx.select({ id: clientPath.pathId, n: count() }).from(clientPath).where(and(eq(clientPath.organizationId, organizationId), isNull(clientPath.stoppedAt))).groupBy(clientPath.pathId)
  const rows = await tx.select().from(pathTemplate).where(eq(pathTemplate.organizationId, organizationId)).orderBy(desc(pathTemplate.updatedAt))
  return rows.map(({ organizationId: _, createdAt: __, ...p }) => ({ ...p, active: active.find(a => a.id === p.id)?.n ?? 0 }))
})
