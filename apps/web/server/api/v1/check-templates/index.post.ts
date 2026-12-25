import { checkTemplate } from '../../../db/schema.ts'

export default coachHandler({ body: checkTemplateBody }, async ({ tx, organizationId }, { body }) =>
  (await tx.insert(checkTemplate).values({ organizationId, ...body }).returning({ id: checkTemplate.id }))[0]!)
