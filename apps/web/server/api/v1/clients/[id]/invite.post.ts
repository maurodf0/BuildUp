import { and, eq, isNull } from 'drizzle-orm'
import { invite } from '../../../../db/schema.ts'

export default coachHandler({ params: idParams }, async (context, { params }) => {
  const { tx, organizationId } = context
  const found = await findClient(context, params.id, { active: true })
  if (found.userId) throw conflict('already_joined')
  const code = newInviteCode()
  const expiresAt = inviteExpiry()
  // Vale solo l'ultimo invito.
  await tx.delete(invite).where(and(eq(invite.organizationId, organizationId), eq(invite.clientId, params.id), isNull(invite.usedAt)))
  await tx.insert(invite).values({ organizationId, clientId: params.id, codeHash: hashCode(code), expiresAt })
  return { code, url: `${useRuntimeConfig().publicUrl}/invito#${code}`, expiresAt }
})
