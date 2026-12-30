import type { Daily } from '@buildup/shared'
import { and, eq, gte, sql } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { dailyLog } from '../db/schema.ts'

export async function dailyOf(tx: Tx, organizationId: string, clientId: string, days = 90): Promise<Daily[]> {
  return tx.select({ day: dailyLog.day, kind: dailyLog.kind, value: dailyLog.value }).from(dailyLog)
    .where(and(eq(dailyLog.organizationId, organizationId), eq(dailyLog.clientId, clientId), gte(dailyLog.day, utcDay(Date.now() - days * 86_400_000)))).orderBy(dailyLog.day)
}
/** Un totale per giorno e voce. Un valore importato non sostituisce mai uno scritto a mano. */
export async function saveDaily(tx: Tx, organizationId: string, clientId: string, list: Daily[], source: 'health_connect' | null): Promise<void> {
  const unique = [...new Map(list.map(d => [`${d.kind} ${d.day}`, d])).values()]
  if (!unique.length) return
  await tx.insert(dailyLog).values(unique.map(d => ({ organizationId, clientId, ...d, source })))
    .onConflictDoUpdate({ target: [dailyLog.clientId, dailyLog.kind, dailyLog.day], set: { value: sql`excluded.value`, source }, setWhere: source ? sql`${dailyLog.source} = 'health_connect'` : undefined })
}
