import { eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { coachInvite, member, organization } from '../../../../db/schema.ts'

const MAX_TEAM = 20
export default coachHandler({ owner: true, body: z.object({ name: z.string().trim().min(1).max(80) }) }, async ({ tx, organizationId }, { body }) => {
  const [studio] = await tx.select().from(organization).where(eq(organization.id, organizationId)).for('update')
  if (!canUseStudio(studio!)) throw createError({ statusCode: 402, statusMessage: 'studio_required' })
  await tx.delete(coachInvite).where(sql`${coachInvite.organizationId} = ${organizationId} and ${coachInvite.expiresAt} < now()`)
  const taken = await tx.$count(member, eq(member.organizationId, organizationId)) + await tx.$count(coachInvite, eq(coachInvite.organizationId, organizationId))
  if (taken >= MAX_TEAM) throw conflict('team_full')
  const code = newInviteCode()
  const expiresAt = inviteExpiry()
  const [created] = await tx.insert(coachInvite).values({ organizationId, name: body.name, codeHash: hashCode(code), expiresAt }).returning({ id: coachInvite.id })
  return { id: created!.id, code, url: `${useRuntimeConfig().publicUrl}/squadra#${code}`, expiresAt }
})
