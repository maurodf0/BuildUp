import type { Folds } from '@buildup/shared'
import { and, asc, desc, eq } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { painReport, skinfold } from '../db/schema.ts'

export async function painsOf(tx: Tx, organizationId: string, clientId: string, limit = 60) {
  const rows = await tx.select().from(painReport).where(and(eq(painReport.organizationId, organizationId), eq(painReport.clientId, clientId))).orderBy(desc(painReport.at)).limit(limit)
  return rows.map(r => ({ id: r.id, sessionId: r.sessionId, exerciseId: r.exerciseId, exerciseName: r.exerciseName, area: r.area, level: r.level, note: r.note, at: r.at.getTime(), handled: r.handledAt !== null }))
}
export const foldsOf = (tx: Tx, organizationId: string, clientId: string): Promise<(Folds & { id: string })[]> =>
  tx.select({ id: skinfold.id, measuredOn: skinfold.measuredOn, values: skinfold.values }).from(skinfold)
    .where(and(eq(skinfold.organizationId, organizationId), eq(skinfold.clientId, clientId))).orderBy(asc(skinfold.measuredOn))
