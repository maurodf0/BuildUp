import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { dropIfUnused } from '../../../services/jobs.ts'
import { useStorageBucket } from '../../../services/storage.ts'

/** Il file va dal browser direttamente all'archivio. Diventa di un esercizio solo quando l'esercizio viene salvato. */
export default coachHandler({ body: z.object({ type: z.enum(['video/mp4', 'video/webm', 'video/quicktime']), size: z.int().min(1).max(VIDEO_MAX) }) }, async ({ organizationId }, { body }) => {
  limit(`video-upload:${organizationId}`, 60, 3_600_000)
  const key = `${videoPrefix(organizationId)}${randomUUID()}.${VIDEO_TYPES[body.type]}`
  const uploadUrl = await useStorageBucket().uploadUrl(key, body.type, body.size)
  await dropIfUnused(key)
  return { key, uploadUrl }
})
