import { randomUUID } from 'node:crypto'
import { exercise } from '../../../db/schema.ts'

export default coachHandler({ body: exerciseBody }, async ({ tx, organizationId }, { body }) => {
  await checkVideo(organizationId, body.videoKey)
  const [created] = await tx.insert(exercise).values({ id: randomUUID(), organizationId, ...body }).returning({ id: exercise.id })
  return created!
})
