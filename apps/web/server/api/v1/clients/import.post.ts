import { MAX_IMPORT, importClientSchema } from '@buildup/shared'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { client } from '../../../db/schema.ts'

const same = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()
/** Crea più clienti insieme. Chi ha già lo stesso nome si salta: ripetere l'importazione non crea doppioni. */
export default coachHandler({ body: z.object({ clients: z.array(importClientSchema).min(1).max(MAX_IMPORT) }) }, async ({ tx, organizationId, userId }, { body }) => {
  const taken = new Set((await tx.select({ name: client.name }).from(client).where(eq(client.organizationId, organizationId)).for('update')).map(c => same(c.name)))
  const fresh = body.clients.filter(c => !taken.has(same(c.name)) && taken.add(same(c.name)))
  if (fresh.length) await tx.insert(client).values(fresh.map(c => ({ organizationId, coachId: userId, ...c })))
  return { created: fresh.length, skipped: body.clients.length - fresh.length }
})
