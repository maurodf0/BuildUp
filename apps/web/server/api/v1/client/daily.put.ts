import { dailySchema, EATEN_CONSENT, HABITS } from '@buildup/shared'
import { z } from 'zod'
import { saveDaily } from '../../../services/daily.ts'

/** Passi, sonno, acqua e calorie mangiate, scritti a mano. Il valore è il totale del giorno: un secondo invio non somma nulla. */
export default clientHandler({ body: z.object({ items: z.array(dailySchema.refine(d => d.kind === 'eaten' || (HABITS as readonly string[]).includes(d.kind))).min(1).max(200) }) }, async (context, { body }) => {
  await requireConsent(context, 'health', body.items.some(d => d.kind === 'eaten') ? EATEN_CONSENT : '')
  await saveDaily(context.tx, context.organizationId, context.clientId, body.items, null)
  return { ok: true }
})
