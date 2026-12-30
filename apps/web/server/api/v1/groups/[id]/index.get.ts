import { groupOf } from '../../../../services/groups.ts'

export default coachHandler({ params: idParams }, ({ tx, organizationId }, { params }) => groupOf(tx, organizationId, params.id))
