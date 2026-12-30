import { and, asc, eq, isNull, notInArray, sql } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { client, clientGroup, groupMember, member, user } from '../db/schema.ts'

/** Chi lavora nello studio, il titolare per primo. */
export const teamOf = (tx: Tx, organizationId: string) =>
  tx.select({
    id: member.userId, role: member.role, name: user.name, email: user.email,
    clients: sql<number>`(select count(*)::int from ${client} where ${client.organizationId} = ${member.organizationId} and ${client.coachId} = ${member.userId} and ${isNull(client.archivedAt)})`,
  }).from(member).innerJoin(user, eq(user.id, member.userId)).where(eq(member.organizationId, organizationId)).orderBy(sql`${member.role} <> 'owner'`, asc(user.name))

/** Affida un cliente a un altro coach dello studio. Lascia i gruppi di chi lo seguiva: il nuovo coach non li vedrebbe. */
export async function giveClient({ tx, organizationId, isOwner }: { tx: Tx, organizationId: string, isOwner: boolean }, clientId: string, coachId: string): Promise<void> {
  if (!isOwner) throw createError({ statusCode: 403, statusMessage: 'owner_only' })
  const team = await tx.select().from(member).where(eq(member.organizationId, organizationId))
  if (!team.some(m => m.userId === coachId)) throw createError({ statusCode: 404, statusMessage: 'not_found' })
  await tx.update(client).set({ coachId }).where(and(eq(client.organizationId, organizationId), eq(client.id, clientId)))
  const keep = [coachId, ...team.filter(m => m.role === 'owner').map(m => m.userId)]
  const left = tx.select({ id: clientGroup.id }).from(clientGroup).where(and(eq(clientGroup.organizationId, organizationId), notInArray(clientGroup.coachId, keep)))
  await tx.delete(groupMember).where(and(eq(groupMember.organizationId, organizationId), eq(groupMember.clientId, clientId), sql`${groupMember.groupId} in ${left}`))
}

/** Clienti e gruppi di un collaboratore passano al titolare. */
export async function handOver(tx: Tx, organizationId: string, from: string): Promise<void> {
  const [owner] = await tx.select({ id: member.userId }).from(member).where(and(eq(member.organizationId, organizationId), eq(member.role, 'owner')))
  if (!owner) throw new Error('Studio senza titolare')
  await tx.update(client).set({ coachId: owner.id }).where(and(eq(client.organizationId, organizationId), eq(client.coachId, from)))
  await tx.update(clientGroup).set({ coachId: owner.id }).where(and(eq(clientGroup.organizationId, organizationId), eq(clientGroup.coachId, from)))
}
