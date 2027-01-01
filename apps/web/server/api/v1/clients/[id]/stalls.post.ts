import { applyStall, daySlots, STALL_CHOICES, stallPatch } from '@buildup/shared'
import { and, eq, isNull, or } from 'drizzle-orm'
import { z } from 'zod'
import { client, exercise, progressionDecision } from '../../../../db/schema.ts'
import { increasesOf, publishDays } from '../../../../services/increases.ts'
import { notify } from '../../../../services/notify.ts'
import { stallKey, stallsOf } from '../../../../services/stalls.ts'

/** Il coach sceglie come sbloccare un carico, o lo lascia com'è. I numeri li ricalcola il server. */
export default coachHandler({ params: idParams, body: z.object({ exerciseId: z.string().min(1).max(100), choice: z.enum([...STALL_CHOICES, 'keep']), variantId: z.string().min(1).max(100).optional() }).refine(b => b.choice !== 'variant' || b.variantId, { path: ['variantId'] }) }, async (context, { params, body }) => {
  const { tx, organizationId } = context
  await findClient(context, params.id, { active: true })
  await tx.select({ id: client.id }).from(client).where(eq(client.id, params.id)).for('update')
  const found = (await stallsOf(tx, organizationId, await increasesOf(tx, organizationId, params.id), params.id)).find(s => s.exerciseId === body.exerciseId)
  if (!found) throw conflict('already_done')
  const { choice, variantId } = body
  const decide = () => tx.insert(progressionDecision).values({ organizationId, clientId: params.id, sessionId: found.sessionId, slotId: stallKey(found.exerciseId), accepted: choice !== 'keep' }).onConflictDoNothing()
  if (choice === 'keep') {
    await decide()
    return { ok: true }
  }
  let variant
  if (choice === 'variant') {
    const [other] = await tx.select().from(exercise).where(and(eq(exercise.id, variantId!), isNull(exercise.archivedAt), or(isNull(exercise.organizationId), eq(exercise.organizationId, organizationId))))
    if (!other || other.measure !== 'reps' || other.id === found.exerciseId) throw createError({ statusCode: 422, statusMessage: 'unknown_exercise' })
    variant = toExercise(other)
  }
  await publishDays(tx, organizationId, params.id, found.programId, (days) => {
    const patches = new Map(days.flatMap(daySlots).filter(s => found.slotIds.includes(s.id) && s.exerciseId === found.exerciseId).map(s => [s.id, { ...stallPatch(choice, s, found, found.step, variantId), ...(choice === 'variant' ? { alternatives: s.alternatives.filter(a => a !== variantId) } : {}) }]))
    return applyStall(days, patches)
  }, variant)
  await decide()
  await notify(organizationId, params.id, 'program')
  return { ok: true }
})
