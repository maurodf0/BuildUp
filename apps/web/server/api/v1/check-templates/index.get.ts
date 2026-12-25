import { asc, eq } from 'drizzle-orm'
import { checkTemplate } from '../../../db/schema.ts'

export default coachHandler({}, ({ tx, organizationId }) => tx.select({ id: checkTemplate.id, name: checkTemplate.name, questions: checkTemplate.questions })
  .from(checkTemplate).where(eq(checkTemplate.organizationId, organizationId)).orderBy(asc(checkTemplate.name)))
