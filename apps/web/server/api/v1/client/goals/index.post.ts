import { goalInputSchema } from '@buildup/shared'
import { addGoal } from '../../../../services/goals.ts'

/** Solo chi si allena da solo scrive i propri obiettivi: con un coach li decidono insieme, e li scrive il coach. */
export default clientHandler({ body: goalInputSchema }, async (context, { body }) => {
  await requireSolo(context)
  if (body.kind === 'weight') await requireConsent(context, 'health')
  if (body.exerciseId) await findExercise(context.tx, context.organizationId, body.exerciseId)
  return addGoal(context.tx, context.organizationId, context.clientId, body)
})
