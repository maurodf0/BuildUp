import { foldsSchema } from '@buildup/shared'
import { skinfold } from '../../../../db/schema.ts'

/** Una rilevazione al giorno: rifarla lo stesso giorno la corregge. */
export default coachHandler({ params: idParams, body: foldsSchema }, async (context, { params, body }) => {
  await findClient(context, params.id, { active: true })
  await context.tx.insert(skinfold).values({ organizationId: context.organizationId, clientId: params.id, ...body })
    .onConflictDoUpdate({ target: [skinfold.clientId, skinfold.measuredOn], set: { values: body.values } })
  return { ok: true }
})
