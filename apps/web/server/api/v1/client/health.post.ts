import { healthImportSchema } from '@buildup/shared'
import { sql } from 'drizzle-orm'
import { activity, measurement } from '../../../db/schema.ts'

/** Ripetibile: la stessa attività o lo stesso giorno non creano doppioni. */
export default clientHandler({ body: healthImportSchema }, async (context, { body }) => {
  await requireConsent(context, 'import')
  const { tx, organizationId, clientId } = context
  const unique = <T>(list: T[], key: (item: T) => string) => [...new Map(list.map(item => [key(item), item])).values()]
  const weights = unique(body.weights, w => w.measuredOn)
  const activities = unique(body.activities, a => a.externalId)
  if (weights.length) {
    await tx.insert(measurement).values(weights.map(w => ({ id: crypto.randomUUID(), organizationId, clientId, kind: 'weight' as const, source: 'health_connect' as const, ...w })))
      .onConflictDoUpdate({ target: [measurement.clientId, measurement.kind, measurement.measuredOn], set: { value: sql`excluded.value` }, setWhere: sql`${measurement.source} = 'health_connect'` })
  }
  if (activities.length) {
    await tx.insert(activity).values(activities.map(a => ({ organizationId, clientId, ...a, startedAt: new Date(a.startedAt), endedAt: new Date(a.endedAt) })))
      .onConflictDoUpdate({ target: [activity.clientId, activity.externalId], set: { kind: sql`excluded.kind`, startedAt: sql`excluded.started_at`, endedAt: sql`excluded.ended_at` } })
  }
  return { ok: true }
})
