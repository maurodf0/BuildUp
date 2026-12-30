import { packageSchema } from '@buildup/shared'
import { clientPackage } from '../../../../db/schema.ts'

export default coachHandler({ params: idParams, body: packageSchema }, async (context, { params, body }) => {
  await findClient(context, params.id, { active: true })
  const [created] = await context.tx.insert(clientPackage).values({ organizationId: context.organizationId, clientId: params.id, ...body }).returning({ id: clientPackage.id })
  return created!
})
