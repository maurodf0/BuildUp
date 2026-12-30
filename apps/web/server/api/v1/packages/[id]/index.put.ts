import { packageSchema } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { clientPackage } from '../../../../db/schema.ts'

/** Le sedute già segnate non passano di qui: si aggiungono e si tolgono una alla volta. */
export default coachHandler({ params: idParams, body: packageSchema }, async ({ tx, organizationId }, { params, body }) => {
  const updated = await tx.update(clientPackage).set(body).where(and(eq(clientPackage.organizationId, organizationId), eq(clientPackage.id, params.id))).returning({ id: clientPackage.id })
  if (!updated.length) throw notFound()
  return updated[0]!
})
