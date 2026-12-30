import { review } from '../../../../db/schema.ts'
import { notify } from '../../../../services/notify.ts'

/** Il coach chiede una recensione. Chiederla due volte non cancella ciò che il cliente ha già scritto. */
export default coachHandler({ params: idParams }, async (context, { params }) => {
  const found = await findClient(context, params.id, { active: true })
  if (!found.userId) throw conflict('not_joined')
  const made = await context.tx.insert(review).values({ organizationId: context.organizationId, clientId: params.id }).onConflictDoNothing().returning({ id: review.id })
  if (made.length) await notify(context.organizationId, params.id, 'review')
  return { ok: true }
})
