import { z } from 'zod'
import { removeGoal } from '../../../../../services/goals.ts'

export default coachHandler({ params: z.object({ id: z.uuid(), goalId: z.uuid() }) }, async (context, { params }) => {
  await findClient(context, params.id)
  return removeGoal(context.tx, context.organizationId, params.id, params.goalId)
})
