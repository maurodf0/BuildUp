import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { client, clientMax, progressionDecision } from '../../../../db/schema.ts'
import { recalculate, testsOf } from '../../../../services/maxes.ts'
import { notify } from '../../../../services/notify.ts'

/** Il coach conferma il risultato di un test, o lo scarta. Il valore lo ricalcola il server dalle serie. */
export default coachHandler({ params: idParams, body: z.object({ sessionId: z.uuid(), slotId: z.string().max(100), accept: z.boolean() }) }, async (context, { params, body }) => {
  const { tx, organizationId } = context
  await findClient(context, params.id, { active: true })
  await tx.select({ id: client.id }).from(client).where(eq(client.id, params.id)).for('update')
  const found = (await testsOf(tx, organizationId, params.id)).find(t => t.sessionId === body.sessionId && t.slotId === body.slotId)
  // Già deciso da un'altra finestra: ripetere non cambia nulla.
  if (!found) return { changed: 0 }
  await tx.insert(progressionDecision).values({ organizationId, clientId: params.id, sessionId: found.sessionId, slotId: found.slotId, accepted: body.accept }).onConflictDoNothing()
  if (!body.accept) return { changed: 0 }
  await tx.insert(clientMax).values({ organizationId, clientId: params.id, exerciseId: found.exerciseId, weightKg: found.to, measuredOn: new Date(found.at).toISOString().slice(0, 10), source: 'test' })
  const done = await recalculate(tx, organizationId, params.id)
  if (done.changed) await notify(organizationId, params.id, 'program')
  return done
})
