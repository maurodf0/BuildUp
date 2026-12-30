import { z } from 'zod'
import { formVideo } from '../../../../db/schema.ts'
import { dropIfUnused } from '../../../../services/jobs.ts'
import { useStorageBucket } from '../../../../services/storage.ts'

const body = z.object({ id: z.uuid(), exerciseId: z.string().min(1).max(100), exerciseName: z.string().trim().min(1).max(120), note: z.string().trim().max(500).default(''), type: z.enum(['video/mp4', 'video/webm', 'video/quicktime']), size: z.int().min(1).max(VIDEO_MAX) })
export default clientHandler({ body }, async (context, { body: { type, size, ...video } }) => {
  await requireConsent(context, 'videos')
  const { tx, organizationId, clientId } = context
  limit(`form-video:${clientId}`, 20, 86_400_000)
  const bucket = useStorageBucket()
  const storageKey = `${organizationId}/${clientId}/tecnica/${video.id}.${VIDEO_TYPES[type]}`
  const created = await tx.insert(formVideo).values({ organizationId, clientId, ...video, storageKey }).onConflictDoNothing().returning({ id: formVideo.id })
  if (!created.length) throw conflict('video_exists')
  await dropIfUnused(storageKey)
  return { uploadUrl: await bucket.uploadUrl(storageKey, type, size) }
})
