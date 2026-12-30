import { publishProgram } from '../../../../services/programs.ts'

export default coachHandler({ params: idParams }, ({ tx, organizationId }, { params }) => publishProgram(tx, organizationId, params.id))
