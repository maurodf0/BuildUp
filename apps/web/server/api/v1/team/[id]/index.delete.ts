import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { member } from '../../../../db/schema.ts'
import { audit } from '../../../../services/account.ts'
import { handOver } from '../../../../services/team.ts'

/** Toglie l'accesso subito, a ogni richiesta successiva. Clienti e gruppi passano al titolare. */
export default coachHandler({ owner: true, params: z.object({ id: z.string().min(1).max(64) }), always: true }, async ({ tx, organizationId, userId }, { params }) => {
  const [found] = await tx.select().from(member).where(and(eq(member.organizationId, organizationId), eq(member.userId, params.id), eq(member.role, 'coach')))
  if (!found) throw notFound()
  await handOver(tx, organizationId, params.id)
  await tx.delete(member).where(and(eq(member.organizationId, organizationId), eq(member.userId, params.id)))
  await audit(tx, organizationId, userId, 'team.remove', params.id)
  return { ok: true }
})
