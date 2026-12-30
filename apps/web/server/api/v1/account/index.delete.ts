import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { client, exercise, formVideo, member, organization, photo, user as userTable } from '../../../db/schema.ts'
import { deleteFiles } from '../../../services/jobs.ts'
import { handOver } from '../../../services/team.ts'

/** Eliminazione definitiva. La password si richiede di nuovo: un telefono sbloccato non basta. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  limit(`delete:${user.id}`, 5, 3_600_000)
  const { body } = await readInput(event, { body: z.object({ password: z.string().min(1).max(128) }) })
  const { status } = await useAuth().api.verifyPassword({ body, headers: event.headers }).catch(() => ({ status: false }))
  if (!status) throw createError({ statusCode: 403, statusMessage: 'wrong_password' })
  const keys = await useDatabase().transaction(async (tx) => {
    const [trainee] = await tx.select().from(client).where(eq(client.userId, user.id))
    const [belongs] = await tx.select().from(member).where(eq(member.userId, user.id))
    // Un collaboratore se ne va da solo: i clienti restano allo studio e passano al titolare.
    if (belongs?.role === 'coach') await handOver(tx, belongs.organizationId, user.id)
    const coach = belongs?.role === 'owner' ? belongs : undefined
    const photos = trainee
      ? await tx.select({ key: photo.storageKey }).from(photo).where(eq(photo.clientId, trainee.id))
      : coach ? await tx.select({ key: photo.storageKey }).from(photo).where(eq(photo.organizationId, coach.organizationId)) : []
    const technique = trainee
      ? await tx.select({ key: formVideo.storageKey }).from(formVideo).where(eq(formVideo.clientId, trainee.id))
      : coach ? await tx.select({ key: formVideo.storageKey }).from(formVideo).where(eq(formVideo.organizationId, coach.organizationId)) : []
    const videos = coach ? await tx.select({ key: exercise.videoKey }).from(exercise).where(eq(exercise.organizationId, coach.organizationId)) : []
    if (trainee) await tx.delete(client).where(eq(client.id, trainee.id))
    // Chi si allena da solo ha uno spazio tutto suo: sparisce con lui.
    if (trainee) await tx.delete(organization).where(and(eq(organization.id, trainee.organizationId), eq(organization.kind, 'solo')))
    if (coach) await tx.delete(organization).where(eq(organization.id, coach.organizationId))
    await tx.delete(userTable).where(eq(userTable.id, user.id))
    return [...photos, ...technique, ...videos].flatMap(f => f.key ?? [])
  })
  await deleteFiles(keys)
  return { ok: true }
})
