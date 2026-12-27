import { sql } from 'drizzle-orm'
import { withOrganization } from '../../db/client.ts'
import { pageVisit } from '../../db/schema.ts'
import { NOT_FOUND, renderPage } from '../../services/coach-page.ts'

const BOTS = /bot|crawl|spider|preview|externalhit|whatsapp|telegram|slack|curl|monitor/i
export default defineEventHandler(async (event) => {
  limit(`page:${addressOf(event)}`, 60, 60_000)
  const found = await publicPage(event)
  if (!found) { setResponseStatus(event, 404); return NOT_FOUND }
  const { organizationId, preview, data } = found
  if (!preview && !BOTS.test(getRequestHeader(event, 'user-agent') ?? '')) {
    await withOrganization(useDatabase(), organizationId, tx => tx.insert(pageVisit).values({ organizationId, day: new Date().toISOString().slice(0, 10), source: data.source, count: 1 })
      .onConflictDoUpdate({ target: [pageVisit.organizationId, pageVisit.day, pageVisit.source], set: { count: sql`${pageVisit.count} + 1` } }))
  }
  return renderPage(data)
})
