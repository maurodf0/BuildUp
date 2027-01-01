import { z } from 'zod'
import { assignPath } from '../../../../services/paths.ts'

const DAY = 86_400_000
/** Un passato recente serve a chi ha già cominciato fuori da BUILDUP. */
const startsOn = z.iso.date().refine(d => d >= utcDay(Date.now() - 84 * DAY) && d <= utcDay(Date.now() + 366 * DAY))
export default coachHandler({ params: idParams, body: z.object({ clientIds: z.array(z.uuid()).min(1).max(50), startsOn, renew: z.boolean().default(false) }) }, async ({ tx, organizationId }, { params, body }) => {
  const ids = [...new Set(body.clientIds)]
  await assignPath(tx, organizationId, params.id, ids, body.startsOn, body.renew)
  return { assigned: ids.length }
})
