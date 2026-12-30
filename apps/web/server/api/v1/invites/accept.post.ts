import { createHash } from 'node:crypto'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { client, invite, member, organization } from '../../../db/schema.ts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  limit(`accept:${user.id}`, 10, 60_000)
  const { body } = await readInput(event, { body: z.object({ code: inviteCode }) })
  return useDatabase().transaction(async (tx) => {
    const [coach] = await tx.select().from(member).where(eq(member.userId, user.id))
    if (coach) throw conflict('already_coach')
    const [mine] = await tx.select({ kind: organization.kind }).from(client).innerJoin(organization, eq(organization.id, client.organizationId)).where(eq(client.userId, user.id))
    if (mine) throw conflict(mine.kind === 'solo' ? 'solo_account' : 'already_client')
    const [used] = await tx.update(invite).set({ usedAt: new Date() })
      .where(and(eq(invite.codeHash, createHash('sha256').update(body.code).digest('hex')), isNull(invite.usedAt), gt(invite.expiresAt, new Date())))
      .returning({ clientId: invite.clientId })
    if (!used) throw createError({ statusCode: 404, statusMessage: 'invite_invalid' })
    const linked = await tx.update(client).set({ userId: user.id }).where(and(eq(client.id, used.clientId), isNull(client.userId), isNull(client.archivedAt))).returning({ id: client.id })
    if (!linked.length) throw createError({ statusCode: 404, statusMessage: 'invite_invalid' })
    return linked[0]!
  })
})
