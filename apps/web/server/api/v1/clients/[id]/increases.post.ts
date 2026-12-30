import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { client, progressionDecision } from '../../../../db/schema.ts'
import { increasesOf, publishLoads } from '../../../../services/increases.ts'
import { notify } from '../../../../services/notify.ts'

const pick = z.array(z.object({ sessionId: z.uuid(), slotId: z.string().max(100) })).max(200)
/** Il coach conferma o scarta. I carichi li ricalcola il server: dal pannello arriva solo la scelta. */
export default coachHandler({ params: idParams, body: z.object({ accept: pick, dismiss: pick }) }, async (context, { params, body }) => {
  const { tx, organizationId } = context
  await findClient(context, params.id, { active: true })
  await tx.select({ id: client.id }).from(client).where(eq(client.id, params.id)).for('update')
  const open = await increasesOf(tx, organizationId, params.id)
  const among = (list: z.infer<typeof pick>) => open.filter(p => list.some(x => x.sessionId === p.sessionId && x.slotId === p.slotId))
  const accepted = among(body.accept)
  const dismissed = among(body.dismiss).filter(p => !accepted.includes(p))
  const decisions = [...accepted, ...dismissed].map(p => ({ organizationId, clientId: params.id, sessionId: p.sessionId, slotId: p.slotId, accepted: accepted.includes(p) }))
  if (decisions.length) await tx.insert(progressionDecision).values(decisions).onConflictDoNothing()
  if (accepted.length) {
    await publishLoads(tx, organizationId, params.id, accepted)
    await notify(organizationId, params.id, 'program')
  }
  return { accepted: accepted.length }
})
