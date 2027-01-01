import { findPath } from '../../../../services/paths.ts'

export default coachHandler({ params: idParams }, async ({ tx, organizationId }, { params }) => {
  const { organizationId: _, createdAt: __, ...path } = await findPath(tx, organizationId, params.id)
  return path
})
