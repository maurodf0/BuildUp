import { createHash } from 'node:crypto'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { client, invite, organization } from '../../../db/schema.ts'

/** Mostra chi invita, prima di creare l'account. */
export default defineEventHandler(async (event) => {
  limit(`invite:${getRequestHeader(event, useRuntimeConfig().ipHeader) ?? getRequestIP(event) ?? ''}`, 20, 60_000)
  const { body } = await readInput(event, { body: z.object({ code: inviteCode }) })
  const [found] = await useDatabase().select({ coach: organization.name, client: client.name }).from(invite)
    .innerJoin(organization, eq(organization.id, invite.organizationId)).innerJoin(client, eq(client.id, invite.clientId))
    .where(and(eq(invite.codeHash, createHash('sha256').update(body.code).digest('hex')), isNull(invite.usedAt), gt(invite.expiresAt, new Date()), isNull(client.archivedAt)))
  if (!found) throw createError({ statusCode: 404, statusMessage: 'invite_invalid' })
  return found
})
