import { z } from 'zod'
import { photo } from '../../../../db/schema.ts'
import { useStorageBucket } from '../../../../services/storage.ts'

export default clientHandler({ body: z.object({ id: z.uuid(), pose: z.enum(['front', 'side', 'back']), takenOn: z.iso.date(), size: z.int().min(1).max(8_000_000) }) }, async (context, { body }) => {
  await requireConsent(context, 'photos')
  const { tx, organizationId, clientId } = context
  const storageKey = `${organizationId}/${clientId}/${body.id}.jpg`
  const created = await tx.insert(photo).values({ organizationId, clientId, id: body.id, pose: body.pose, takenOn: body.takenOn, storageKey }).onConflictDoNothing().returning({ id: photo.id })
  if (!created.length) throw conflict('photo_exists')
  return { uploadUrl: await useStorageBucket().uploadUrl(storageKey, 'image/jpeg', body.size) }
})
