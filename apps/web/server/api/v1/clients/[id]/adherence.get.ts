import { z } from 'zod'
import { audit } from '../../../../services/account.ts'
import { adherenceOf } from '../../../../services/adherence.ts'

export default coachHandler({ params: idParams, query: z.object({ weeks: z.coerce.number().int().min(4).max(26).default(4) }) }, async (context, { params, query }) => {
  const { tx, organizationId, userId } = context
  await findClient(context, params.id)
  await audit(tx, organizationId, userId, 'client.read', params.id)
  return (await adherenceOf(tx, organizationId, query.weeks, params.id))[0]!
})
