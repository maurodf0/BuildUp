import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { clientPackage } from '../../../../db/schema.ts'

/** Segna o toglie una seduta. La riga è bloccata: due tocchi insieme contano due, non uno. */
export default coachHandler({ params: idParams, body: z.object({ day: z.iso.date(), remove: z.boolean().default(false) }) }, async ({ tx, organizationId }, { params, body }) => {
  const own = and(eq(clientPackage.organizationId, organizationId), eq(clientPackage.id, params.id))
  const [found] = await tx.select().from(clientPackage).where(own).for('update')
  if (!found) throw notFound()
  const uses = [...found.uses]
  if (body.remove) {
    const at = uses.lastIndexOf(body.day)
    if (at >= 0) uses.splice(at, 1)
  }
  else {
    if (uses.length >= (found.sessions ?? 1000)) throw conflict('package_finished')
    uses.push(body.day)
    uses.sort()
  }
  await tx.update(clientPackage).set({ uses }).where(own)
  return { uses }
})
