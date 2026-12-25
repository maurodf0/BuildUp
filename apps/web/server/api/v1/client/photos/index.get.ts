import { and, desc, eq, isNotNull } from 'drizzle-orm'
import { photo } from '../../../../db/schema.ts'
import { useStorageBucket } from '../../../../services/storage.ts'

export default clientHandler({}, async ({ tx, organizationId, clientId }) => {
  const photos = await tx.select().from(photo).where(and(eq(photo.organizationId, organizationId), eq(photo.clientId, clientId), isNotNull(photo.uploadedAt))).orderBy(desc(photo.takenOn)).limit(60)
  if (!photos.length) return []
  const bucket = useStorageBucket()
  return Promise.all(photos.map(async p => ({ id: p.id, pose: p.pose, takenOn: p.takenOn, url: await bucket.downloadUrl(p.storageKey) })))
})
