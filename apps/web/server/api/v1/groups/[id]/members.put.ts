import { and, eq, inArray, notInArray } from 'drizzle-orm'
import { z } from 'zod'
import { client, groupMember } from '../../../../db/schema.ts'
import { findGroup } from '../../../../services/groups.ts'

/** L'elenco completo di chi fa parte del gruppo: chi manca esce, le presenze passate restano. */
export default coachHandler({ params: idParams, body: z.object({ clientIds: z.array(z.uuid()).max(100) }) }, async (context, { params, body }) => {
  const { tx, organizationId } = context
  await findGroup(context, params.id)
  const ids = [...new Set(body.clientIds)]
  const known = ids.length ? await tx.select({ id: client.id }).from(client).where(and(eq(client.organizationId, organizationId), inArray(client.id, ids))) : []
  if (known.length !== ids.length) throw notFound()
  await tx.delete(groupMember).where(and(eq(groupMember.organizationId, organizationId), eq(groupMember.groupId, params.id), ids.length ? notInArray(groupMember.clientId, ids) : undefined))
  if (ids.length) await tx.insert(groupMember).values(ids.map(clientId => ({ organizationId, groupId: params.id, clientId }))).onConflictDoNothing()
  return { ok: true }
})
