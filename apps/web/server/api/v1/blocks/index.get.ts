import { asc, eq } from 'drizzle-orm'
import { savedBlock } from '../../../db/schema.ts'

export default coachHandler({}, ({ tx, organizationId }) => tx.select({ id: savedBlock.id, name: savedBlock.name, blocks: savedBlock.blocks }).from(savedBlock)
  .where(eq(savedBlock.organizationId, organizationId)).orderBy(asc(savedBlock.name)).limit(200))
