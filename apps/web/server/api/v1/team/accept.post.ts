import { and, eq, gt } from 'drizzle-orm'
import { z } from 'zod'
import { client, coachInvite, member, organization } from '../../../db/schema.ts'

/** L'invito si consuma: vale per una persona sola. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  limit(`accept:${user.id}`, 10, 60_000)
  const { body } = await readInput(event, { body: z.object({ code: inviteCode }) })
  return useDatabase().transaction(async (tx) => {
    const [coach] = await tx.select().from(member).where(eq(member.userId, user.id))
    if (coach) throw conflict('already_coach')
    const [trainee] = await tx.select({ id: client.id }).from(client).where(eq(client.userId, user.id))
    if (trainee) throw conflict('already_client')
    const [used] = await tx.delete(coachInvite).where(and(eq(coachInvite.codeHash, hashCode(body.code)), gt(coachInvite.expiresAt, new Date()))).returning()
    if (!used) throw createError({ statusCode: 404, statusMessage: 'invite_invalid' })
    const [studio] = await tx.select().from(organization).where(eq(organization.id, used.organizationId))
    if (!canUseStudio(studio!)) throw createError({ statusCode: 402, statusMessage: 'studio_required' })
    await tx.insert(member).values({ organizationId: used.organizationId, userId: user.id, role: 'coach' })
    return { ok: true }
  })
})
