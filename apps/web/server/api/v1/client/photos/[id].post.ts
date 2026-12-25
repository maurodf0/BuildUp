import { and, eq } from 'drizzle-orm'
import { photo } from '../../../../db/schema.ts'

/** Conferma che il file è arrivato: solo da qui la foto diventa visibile. */
export default clientHandler({ params: idParams }, async ({ tx, organizationId, clientId }, { params }) => {
  const updated = await tx.update(photo).set({ uploadedAt: new Date() }).where(and(eq(photo.organizationId, organizationId), eq(photo.clientId, clientId), eq(photo.id, params.id))).returning({ id: photo.id })
  if (!updated.length) throw notFound()
  return updated[0]!
})
