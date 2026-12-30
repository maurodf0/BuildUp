import { and, desc, eq, gte } from 'drizzle-orm'
import { lead, pageVisit } from '../../../db/schema.ts'

export default coachHandler({ owner: true }, async ({ tx, organizationId }) => ({
  leads: await tx.select().from(lead).where(eq(lead.organizationId, organizationId)).orderBy(desc(lead.createdAt)).limit(1000),
  visits: await tx.select({ day: pageVisit.day, source: pageVisit.source, count: pageVisit.count }).from(pageVisit)
    .where(and(eq(pageVisit.organizationId, organizationId), gte(pageVisit.day, new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10)))),
}))
