import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { device } from '../../../db/schema.ts'

/** Un telefono appartiene a chi vi è entrato per ultimo: si toglie prima, anche se era di un altro account. */
export default clientHandler({ body: z.object({ token: z.string().min(20).max(4096), platform: z.enum(['android', 'ios']) }) }, async ({ tx, organizationId, clientId }, { body }) => {
  await useDatabase().delete(device).where(eq(device.token, body.token))
  await tx.insert(device).values({ organizationId, clientId, ...body }).onConflictDoNothing()
  return { ok: true }
})
