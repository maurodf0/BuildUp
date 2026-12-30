import { and, desc, eq } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { clientPackage } from '../db/schema.ts'

const plain = (v: string) => String(Number(v))
export async function packagesOf(tx: Tx, organizationId: string, clientId?: string) {
  const rows = await tx.select().from(clientPackage).where(and(eq(clientPackage.organizationId, organizationId), clientId ? eq(clientPackage.clientId, clientId) : undefined)).orderBy(desc(clientPackage.startsOn), desc(clientPackage.createdAt)).limit(clientId ? 50 : 2000)
  return rows.map(({ organizationId: _, createdAt: __, ...p }) => ({ ...p, price: p.price === null ? null : plain(p.price), paid: plain(p.paid) }))
}
