import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { program } from '../../../db/schema.ts'

/** Modelli riutilizzabili. Le schede dei clienti si leggono dal cliente. */
export default coachHandler({}, ({ tx, organizationId }) => tx.select({
  id: program.id, name: program.name, updatedAt: program.updatedAt, days: sql<number>`jsonb_array_length(${program.draft} -> 'days')`,
}).from(program).where(and(eq(program.organizationId, organizationId), isNull(program.clientId))).orderBy(desc(program.updatedAt), program.name))
