import { syncRequestSchema } from '@buildup/shared'
import { withOrganization } from '../../../db/client.ts'
import { applyOnce } from '../../../services/sync.ts'

/**
 * Ogni operazione ha la sua transazione: una rifiutata non annulla le altre. L'abbonamento del coach non conta.
 * Non usa clientHandler, che terrebbe occupata una seconda connessione per tutta la durata del lotto.
 */
export default defineEventHandler(async (event) => {
  const { organizationId, clientId } = await requireClient(event)
  const { body } = await readInput(event, { body: syncRequestSchema })
  const results = []
  for (const operation of body.operations) results.push(await withOrganization(useDatabase(), organizationId, tx => applyOnce({ tx, organizationId, clientId }, operation)))
  return { results }
})
