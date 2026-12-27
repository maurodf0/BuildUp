import { headline, nutritionTargetSchema } from '@buildup/shared'
import { and, eq, isNull } from 'drizzle-orm'
import { client, nutritionTarget } from '../../../../db/schema.ts'

export default coachHandler({ params: idParams, body: nutritionTargetSchema }, async (context, { params, body: sent }) => {
  // Il riassunto lo calcola il server: non può contraddire il piano.
  const body = sent.plan ? { ...sent, ...headline(sent.plan) } : sent
  const shape = (plan: typeof sent.plan) => JSON.stringify(plan && plan.mode !== 'same' ? [plan.mode, plan.week, plan.days.map(d => [d.id, d.name, d.kcal, d.protein, d.carbs, d.fat])] : null)
  const { tx, organizationId } = context
  await findClient(context, params.id, { active: true })
  // Due salvataggi insieme si mettono in fila sulla riga del cliente.
  await tx.select({ id: client.id }).from(client).where(and(eq(client.organizationId, organizationId), eq(client.id, params.id))).for('update')
  const open = and(eq(nutritionTarget.organizationId, organizationId), eq(nutritionTarget.clientId, params.id), isNull(nutritionTarget.endedAt))
  const [now] = await tx.select().from(nutritionTarget).where(open)
  if (now && now.kcal === body.kcal && now.protein === body.protein && now.carbs === body.carbs && now.fat === body.fat && shape(now.plan) === shape(body.plan)) {
    // Cambiano solo nota, integrazione, acqua o fibre: non è un nuovo obiettivo.
    await tx.update(nutritionTarget).set({ note: body.note, plan: body.plan }).where(open)
    return { ok: true }
  }
  await tx.update(nutritionTarget).set({ endedAt: new Date() }).where(open)
  await tx.insert(nutritionTarget).values({ organizationId, clientId: params.id, ...body })
  return { ok: true }
})
