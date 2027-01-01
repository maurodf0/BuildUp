import { goalInputSchema } from '@buildup/shared'
import { addGoal } from '../../../../../services/goals.ts'

export default coachHandler({ params: idParams, body: goalInputSchema }, async (context, { params, body }) => {
  await findClient(context, params.id, { active: true })
  if (body.exerciseId) await findExercise(context.tx, context.organizationId, body.exerciseId)
  return addGoal(context.tx, context.organizationId, params.id, body)
})
