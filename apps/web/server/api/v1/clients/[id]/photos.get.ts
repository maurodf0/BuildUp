import { and, desc, eq, isNotNull } from 'drizzle-orm'
import { photo } from '../../../../db/schema.ts'
import { audit } from '../../../../services/account.ts'
import { useStorageBucket } from '../../../../services/storage.ts'

export default coachHandler({ params: idParams }, async (context, { params }) => {
  const { tx, organizationId, userId } = context
  await findClient(context, params.id)
  const photos = await tx.select().from(photo).where(and(eq(photo.organizationId, organizationId), eq(photo.clientId, params.id), isNotNull(photo.uploadedAt))).orderBy(desc(photo.takenOn)).limit(60)
  if (!photos.length) return []
  await audit(tx, organizationId, userId, 'photos.read', params.id)
  const bucket = useStorageBucket()
  return Promise.all(photos.map(async p => ({ id: p.id, pose: p.pose, takenOn: p.takenOn, url: await bucket.downloadUrl(p.storageKey) })))
})
