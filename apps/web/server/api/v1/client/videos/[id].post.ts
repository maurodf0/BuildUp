import { and, eq } from 'drizzle-orm'
import { formVideo } from '../../../../db/schema.ts'
import { useStorageBucket } from '../../../../services/storage.ts'

/** Conferma dal telefono. Il coach vede il video solo se il file è davvero arrivato. */
export default clientHandler({ params: idParams }, async ({ tx, organizationId, clientId }, { params }) => {
  const own = and(eq(formVideo.organizationId, organizationId), eq(formVideo.clientId, clientId), eq(formVideo.id, params.id))
  const [found] = await tx.select().from(formVideo).where(own)
  if (!found) throw notFound()
  if (found.uploadedAt) return { ok: true }
  if (!await useStorageBucket().size(found.storageKey)) throw createError({ statusCode: 422, statusMessage: 'upload_missing' })
  await tx.update(formVideo).set({ uploadedAt: new Date() }).where(own)
  return { ok: true }
})
