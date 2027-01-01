import { stopPath } from '../../../../../services/paths.ts'

export default coachHandler({ params: idParams }, async (context, { params }) => {
  await findClient(context, params.id)
  if (!await stopPath(context.tx, context.organizationId, params.id)) throw notFound()
  return { ok: true }
})
