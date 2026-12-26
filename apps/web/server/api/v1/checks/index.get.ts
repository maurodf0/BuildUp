import { and, asc, desc, eq, isNotNull, isNull, lte } from 'drizzle-orm'
import { z } from 'zod'
import { check, client } from '../../../db/schema.ts'

/** Check di tutti i clienti attivi: quelli da leggere, quelli in ritardo o di oggi, gli ultimi già letti. */
export default coachHandler({ query: z.object({ day: localDay }) }, async ({ tx, organizationId }, { query }) => {
  const list = () => tx.select({ id: check.id, clientId: client.id, client: client.name, name: check.name, dueOn: check.dueOn, submittedAt: check.submittedAt, repliedAt: check.repliedAt, questions: check.questions, answers: check.answers })
    .from(check).innerJoin(client, and(eq(client.organizationId, organizationId), eq(client.id, check.clientId)))
  const active = and(eq(check.organizationId, organizationId), isNull(client.archivedAt))
  return {
    unread: await list().where(and(active, isNotNull(check.submittedAt), isNull(check.repliedAt))).orderBy(asc(check.submittedAt)).limit(50),
    waiting: await list().where(and(active, isNull(check.submittedAt), lte(check.dueOn, query.day ?? utcDay()))).orderBy(asc(check.dueOn)).limit(50),
    read: await list().where(and(active, isNotNull(check.repliedAt))).orderBy(desc(check.submittedAt)).limit(5),
  }
})
