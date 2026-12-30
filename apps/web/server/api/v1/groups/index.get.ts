import { groupsOf } from '../../../services/groups.ts'

export default coachHandler({}, ({ tx, organizationId }) => groupsOf(tx, organizationId))
