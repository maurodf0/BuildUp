import { and, eq, isNotNull } from 'drizzle-orm'
import { z } from 'zod'
import { exercise } from '../../../db/schema.ts'
import { useStorageBucket } from '../../../services/storage.ts'

/**
 * Il video si apre fuori dall'app, dove non c'è una sessione: chi ha il link lo vede.
 * L'id è casuale e sono dimostrazioni di esercizi, non foto dei clienti.
 */
export default defineEventHandler(async (event) => {
  limit(`video:${getRequestHeader(event, useRuntimeConfig().ipHeader) ?? 'unknown'}`, 120, 60_000)
  const { params } = await readInput(event, { params: z.object({ id: z.uuid() }) })
  const [found] = await useDatabase().select({ key: exercise.videoKey }).from(exercise).where(and(eq(exercise.id, params.id), isNotNull(exercise.videoKey)))
  if (!found) throw notFound()
  return sendRedirect(event, await useStorageBucket().downloadUrl(found.key!), 302)
})
