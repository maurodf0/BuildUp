import { and, eq } from 'drizzle-orm'
import { client, lead } from '../../../../db/schema.ts'

/** Da richiesta a cliente, senza riscrivere nulla. Ripetuta, restituisce lo stesso cliente. */
export default coachHandler({ owner: true, params: idParams }, async ({ tx, organizationId, userId }, { params }) => {
  const [found] = await tx.select().from(lead).where(and(eq(lead.organizationId, organizationId), eq(lead.id, params.id))).for('update')
  if (!found) throw notFound()
  if (found.clientId) return { id: found.clientId }
  const [created] = await tx.insert(client).values({ organizationId, coachId: userId, name: found.name, goal: found.goal, phone: found.phone, privateNote: found.note }).returning({ id: client.id })
  await tx.update(lead).set({ state: 'won', nextOn: null, clientId: created!.id, updatedAt: new Date() }).where(eq(lead.id, found.id))
  return created!
})
