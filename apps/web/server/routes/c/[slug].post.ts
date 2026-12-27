import { requestSchema } from '@buildup/shared'
import { withOrganization } from '../../db/client.ts'
import { lead } from '../../db/schema.ts'
import { NOT_FOUND, renderPage } from '../../services/coach-page.ts'

/** Richiesta dal modulo pubblico. Chi scrive non riceve altro che una conferma. */
export default defineEventHandler(async (event) => {
  const found = await publicPage(event)
  if (!found) { setResponseStatus(event, 404); return NOT_FOUND }
  const { organizationId, data } = found
  const raw = await readBody<Record<string, unknown>>(event).catch(() => undefined) ?? {}
  const values = Object.fromEntries(['name', 'phone', 'email', 'goal', 'message'].map(k => [k, typeof raw[k] === 'string' ? raw[k].slice(0, 1000) : '']))
  const failed = (status: number, error: string) => { setResponseStatus(event, status); return renderPage(data, { error, values }) }
  // Il campo nascosto lo compilano solo i programmi automatici: ricevono la stessa conferma, ma non si salva nulla.
  if (raw.website) return renderPage(data, { sent: true })
  const parsed = requestSchema.safeParse(values)
  if (!parsed.success) return failed(422, parsed.error.issues.some(i => i.path[0] === 'name') ? 'Scrivi il tuo nome.' : 'Controlla telefono ed email: ne serve almeno uno valido.')
  try {
    limit(`request:${addressOf(event)}`, 5, 600_000)
    limit(`request-org:${organizationId}`, 60, 3_600_000)
  }
  catch { return failed(429, 'Troppe richieste in poco tempo. Riprova tra qualche minuto.') }
  await withOrganization(useDatabase(), organizationId, tx => tx.insert(lead).values({ organizationId, ...parsed.data, source: data.source }))
  return renderPage(data, { sent: true })
})
