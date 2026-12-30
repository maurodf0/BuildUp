import { randomUUID } from 'node:crypto'
import { checkAnswersSchema, invalidAnswers } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { check, measurement } from '../../../../db/schema.ts'
import { notifyCheck } from '../../../../services/notify.ts'

export default clientHandler({ params: idParams, body: z.object({ answers: checkAnswersSchema, day: localDay }) }, async (context, { params, body }) => {
  await requireConsent(context, 'health')
  const { tx, organizationId, clientId } = context
  const own = and(eq(check.organizationId, organizationId), eq(check.clientId, clientId), eq(check.id, params.id))
  const [found] = await tx.select().from(check).where(own).for('update')
  if (!found) throw notFound()
  // Un secondo invio dopo una risposta persa non crea nulla di nuovo.
  if (found.submittedAt) return { ok: true }
  const wrong = invalidAnswers(found.questions, body.answers)
  if (wrong.length) throw createError({ statusCode: 422, statusMessage: 'answers_incomplete', data: { fields: wrong } })
  const today = body.day ?? utcDay()
  await tx.update(check).set({ answers: body.answers, submittedAt: new Date() }).where(own)
  const weight = Object.values(body.answers).find(a => a.kind === 'weight')
  if (weight) {
    await tx.insert(measurement).values({ id: randomUUID(), organizationId, clientId, kind: 'weight', value: weight.value, measuredOn: today })
      .onConflictDoUpdate({ target: [measurement.clientId, measurement.kind, measurement.measuredOn], set: { value: weight.value, source: null } })
  }
  if (found.everyDays) {
    const dueOn = new Date(Date.now() + found.everyDays * 86_400_000).toISOString().slice(0, 10)
    const [next] = await tx.insert(check).values({ organizationId, clientId, name: found.name, questions: found.questions, dueOn, everyDays: found.everyDays }).returning({ id: check.id })
    await notifyCheck(organizationId, clientId, next!.id, dueOn)
  }
  return { ok: true }
})
