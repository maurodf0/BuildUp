import { createHash, randomInt } from 'node:crypto'
import { and, eq, isNull } from 'drizzle-orm'
import { invite } from '../../../../db/schema.ts'

// Senza caratteri che si confondono (0/O, 1/I/L): il codice si può anche dettare.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export default coachHandler({ params: idParams }, async (context, { params }) => {
  const { tx, organizationId } = context
  const found = await findClient(context, params.id, { active: true })
  if (found.userId) throw conflict('already_joined')
  const code = Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  const expiresAt = new Date(Date.now() + 7 * 86_400_000)
  // Vale solo l'ultimo invito. Nel database resta l'impronta, non il codice.
  await tx.delete(invite).where(and(eq(invite.organizationId, organizationId), eq(invite.clientId, params.id), isNull(invite.usedAt)))
  await tx.insert(invite).values({ organizationId, clientId: params.id, codeHash: createHash('sha256').update(code).digest('hex'), expiresAt })
  return { code, url: `${useRuntimeConfig().publicUrl}/invito#${code}`, expiresAt }
})
