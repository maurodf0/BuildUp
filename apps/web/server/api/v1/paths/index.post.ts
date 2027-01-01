import { pathInputSchema } from '@buildup/shared'
import { pathTemplate } from '../../../db/schema.ts'
import { checkPath } from '../../../services/paths.ts'

export default coachHandler({ body: pathInputSchema }, async ({ tx, organizationId }, { body }) => {
  await checkPath(tx, organizationId, body)
  const [created] = await tx.insert(pathTemplate).values({ ...body, organizationId }).returning({ id: pathTemplate.id })
  return created!
})
