import { and, desc, eq, isNotNull } from 'drizzle-orm'
import { client, review } from '../../../db/schema.ts'

export default coachHandler({ owner: true }, ({ tx, organizationId }) => tx.select({ clientId: client.id, name: client.name, text: review.text, shownName: review.shownName, sentAt: review.sentAt, publishedAt: review.publishedAt })
  .from(review).innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, review.clientId)))
  .where(and(eq(review.organizationId, organizationId), isNotNull(review.sentAt))).orderBy(desc(review.sentAt)).limit(200))
