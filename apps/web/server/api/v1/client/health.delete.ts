import { and, eq, isNull } from 'drizzle-orm'
import { activity, consent, dailyLog, measurement } from '../../../db/schema.ts'

/** Ritira il consenso e toglie tutto ciò che era importato, insieme. Quello che è stato scritto a mano resta. */
export default clientHandler({}, async ({ tx, organizationId, clientId }) => {
  await tx.update(consent).set({ revokedAt: new Date() }).where(and(eq(consent.organizationId, organizationId), eq(consent.clientId, clientId), eq(consent.kind, 'import'), isNull(consent.revokedAt)))
  await tx.delete(activity).where(and(eq(activity.organizationId, organizationId), eq(activity.clientId, clientId)))
  await tx.delete(measurement).where(and(eq(measurement.organizationId, organizationId), eq(measurement.clientId, clientId), eq(measurement.source, 'health_connect')))
  await tx.delete(dailyLog).where(and(eq(dailyLog.organizationId, organizationId), eq(dailyLog.clientId, clientId), eq(dailyLog.source, 'health_connect')))
  return { ok: true }
})
