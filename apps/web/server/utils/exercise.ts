import { decimalSchema, measureSchema } from '@buildup/shared'
import { z } from 'zod'
import { useStorageBucket } from '../services/storage.ts'

export const exerciseBody = z.object({
  name: z.string().trim().min(1).max(120),
  muscle: z.string().trim().min(1).max(40),
  equipment: z.string().trim().min(1).max(40),
  measure: measureSchema,
  loaded: z.boolean(),
  step: decimalSchema.refine(v => Number(v) > 0 && Number(v) <= 50),
  loadNote: z.enum(['each']).nullable(),
  /** Restituito dal caricamento. null toglie il video, assente lo lascia com'è. */
  videoKey: z.string().max(200).nullable().optional(),
  videoUrl: z.url({ protocol: /^https$/ }).max(500).nullable(),
})

export const VIDEO_TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' } as const
export const VIDEO_MAX = 100_000_000
export const videoPrefix = (organizationId: string) => `${organizationId}/video/`

/** Si accetta solo un file caricato da questa organizzazione e davvero arrivato. */
export async function checkVideo(organizationId: string, key: string | null | undefined): Promise<void> {
  if (!key) return
  if (!key.startsWith(videoPrefix(organizationId)) || key.includes('..')) throw notFound()
  if (!await useStorageBucket().size(key)) throw createError({ statusCode: 422, statusMessage: 'upload_missing' })
}
/** Indirizzo stabile: porta sempre al video attuale, anche dalle schede già pubblicate. */
export const videoLink = (e: { id: string, videoKey: string | null, videoUrl: string | null }): string | null =>
  e.videoKey ? `${useRuntimeConfig().publicUrl}/api/v1/videos/${e.id}` : e.videoUrl
