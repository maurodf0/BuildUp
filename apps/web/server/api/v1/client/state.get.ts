import { and, desc, eq, isNull } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { check, consent, measurement, organization, programVersion } from '../../../db/schema.ts'
import { activitiesOf, sessionsOf } from '../../../services/history.ts'
import { nutritionOf } from '../../../services/nutrition.ts'
import { appBrandOf } from '../../../services/profile.ts'
import { hasStorage } from '../../../services/storage.ts'

/** Tutto ciò che serve al telefono per lavorare offline. Le note private del coach non ci sono. */
export default clientHandler({}, async ({ tx, organizationId, clientId }) => {
  const mine = <T extends { organizationId: AnyPgColumn, clientId: AnyPgColumn }>(t: T) => and(eq(t.organizationId, organizationId), eq(t.clientId, clientId))
  const [coach] = await tx.select({ name: organization.name }).from(organization).where(eq(organization.id, organizationId))
  const [version] = await tx.select().from(programVersion).where(mine(programVersion)).orderBy(desc(programVersion.publishedAt)).limit(1)
  const [target] = await nutritionOf(tx, organizationId, clientId)
  return {
    coach: coach!.name,
    ...await appBrandOf(tx, organizationId),
    program: version ? { id: version.id, programId: version.programId, number: version.number, content: version.content, publishedAt: version.publishedAt.getTime() } : null,
    sessions: await sessionsOf(tx, organizationId, clientId, 90),
    checks: await tx.select({ id: check.id, name: check.name, questions: check.questions, dueOn: check.dueOn, answers: check.answers, submittedAt: check.submittedAt, reply: check.reply, repliedAt: check.repliedAt })
      .from(check).where(mine(check)).orderBy(desc(check.dueOn)).limit(30),
    measurements: (await tx.select({ id: measurement.id, kind: measurement.kind, value: measurement.value, measuredOn: measurement.measuredOn }).from(measurement).where(mine(measurement)).orderBy(measurement.measuredOn))
      .map(m => ({ ...m, value: String(Number(m.value)) })),
    activities: await activitiesOf(tx, organizationId, clientId),
    nutrition: target && target.until === null ? { kcal: target.kcal, protein: target.protein, carbs: target.carbs, fat: target.fat, note: target.note, plan: target.plan, since: target.since } : null,
    consents: await tx.select({ kind: consent.kind, textVersion: consent.textVersion, grantedAt: consent.grantedAt }).from(consent).where(and(mine(consent), isNull(consent.revokedAt))),
    photosAvailable: hasStorage(),
  }
})
