import { and, desc, eq } from 'drizzle-orm'
import { check, measurement, program, review } from '../../../../db/schema.ts'
import { audit } from '../../../../services/account.ts'
import { activitiesOf, sessionsOf } from '../../../../services/history.ts'
import { dailyOf } from '../../../../services/daily.ts'
import { goalsOf } from '../../../../services/goals.ts'
import { increasesOf } from '../../../../services/increases.ts'
import { advancePaths, pathOf } from '../../../../services/paths.ts'
import { stallsOf } from '../../../../services/stalls.ts'
import { maxesOf, testsOf } from '../../../../services/maxes.ts'
import { packagesOf } from '../../../../services/packages.ts'
import { foldsOf, painsOf } from '../../../../services/person.ts'
import { nutritionOf } from '../../../../services/nutrition.ts'

export default coachHandler({ params: idParams }, async (context, { params }) => {
  const { tx, organizationId, userId } = context
  const { userId: account, organizationId: _, ...found } = await findClient(context, params.id)
  await audit(tx, organizationId, userId, 'client.read', params.id)
  await advancePaths(tx, organizationId, params.id)
  const increases = await increasesOf(tx, organizationId, params.id)
  const [asked] = await tx.select({ askedAt: review.askedAt, text: review.text, shownName: review.shownName, sentAt: review.sentAt, publishedAt: review.publishedAt }).from(review).where(and(eq(review.organizationId, organizationId), eq(review.clientId, params.id)))
  return {
    ...found,
    review: asked ?? null,
    joined: account !== null,
    programs: await tx.select({ id: program.id, name: program.name, draftRev: program.draftRev, publishedRev: program.publishedRev, endsOn: program.endsOn, updatedAt: program.updatedAt })
      .from(program).where(and(eq(program.organizationId, organizationId), eq(program.clientId, params.id))).orderBy(desc(program.updatedAt)),
    sessions: await sessionsOf(tx, organizationId, params.id, 60),
    activities: await activitiesOf(tx, organizationId, params.id),
    daily: await dailyOf(tx, organizationId, params.id),
    packages: await packagesOf(tx, organizationId, params.id),
    pains: await painsOf(tx, organizationId, params.id),
    folds: await foldsOf(tx, organizationId, params.id),
    increases,
    stalls: await stallsOf(tx, organizationId, increases, params.id),
    goals: await goalsOf(tx, organizationId, params.id),
    path: await pathOf(tx, organizationId, params.id),
    maxes: await maxesOf(tx, organizationId, params.id),
    tests: await testsOf(tx, organizationId, params.id),
    nutrition: await nutritionOf(tx, organizationId, params.id),
    checks: await tx.select().from(check).where(and(eq(check.organizationId, organizationId), eq(check.clientId, params.id))).orderBy(desc(check.dueOn)).limit(50),
    measurements: await tx.select({ id: measurement.id, kind: measurement.kind, value: measurement.value, measuredOn: measurement.measuredOn })
      .from(measurement).where(and(eq(measurement.organizationId, organizationId), eq(measurement.clientId, params.id))).orderBy(measurement.measuredOn),
  }
})
