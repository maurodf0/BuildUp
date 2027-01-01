import { removeGoal } from '../../../../services/goals.ts'

export default clientHandler({ params: idParams }, async (context, { params }) => {
  // Prima si cerca: un obiettivo altrui non esiste. Con un coach l'eliminazione si annulla insieme alla transazione.
  const done = await removeGoal(context.tx, context.organizationId, context.clientId, params.id)
  await requireSolo(context)
  return done
})
