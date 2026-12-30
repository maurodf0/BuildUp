import { and, eq, gt } from 'drizzle-orm'
import { z } from 'zod'
import { coachInvite, organization } from '../../../db/schema.ts'

/** Mostra quale studio invita, prima dell'accesso. */
export default defineEventHandler(async (event) => {
  limit(`invite:${getRequestHeader(event, useRuntimeConfig().ipHeader) ?? getRequestIP(event) ?? ''}`, 20, 60_000)
  const { body } = await readInput(event, { body: z.object({ code: inviteCode }) })
  const [found] = await useDatabase().select({ studio: organization.name, name: coachInvite.name }).from(coachInvite)
    .innerJoin(organization, eq(organization.id, coachInvite.organizationId)).where(and(eq(coachInvite.codeHash, hashCode(body.code)), gt(coachInvite.expiresAt, new Date())))
  if (!found) throw createError({ statusCode: 404, statusMessage: 'invite_invalid' })
  return found
})
