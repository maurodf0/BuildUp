import { audit } from '../../../../services/account.ts'
import { formVideosOf } from '../../../../services/form-videos.ts'

export default coachHandler({ params: idParams }, async (context, { params }) => {
  const { tx, organizationId, userId } = context
  await findClient(context, params.id)
  const videos = await formVideosOf(tx, organizationId, params.id)
  if (videos.length) await audit(tx, organizationId, userId, 'form-videos.read', params.id)
  return videos
})
