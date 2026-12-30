import { formVideosOf } from '../../../../services/form-videos.ts'

export default clientHandler({}, ({ tx, organizationId, clientId }) => formVideosOf(tx, organizationId, clientId))
